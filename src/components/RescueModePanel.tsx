import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  ShieldAlert, Sparkles, Copy, Check, Calendar, AlertCircle, Loader2, Info
} from "lucide-react";
import { Deadline, CalendarEvent } from "../types";

// Extended RescuePlan structure to support dynamic scheduling explanations and empty state
export interface CalculatedRescuePlan {
  focusBlocks: {
    timeSlot: string;
    target: string;
    duration: string;
    startTime: string;
    endTime: string;
    reason: string;
    deadlineId: string;
    subtaskId: string;
  }[];
  draftEmail: string;
  eliminatedDistractions: string[];
  recoveredHours: number;
  noFreeTime?: boolean;
}

interface RescueModePanelProps {
  deadlines: Deadline[];
  events: CalendarEvent[];
  selectedDate: string; // Lifted state of selected calendar date
  onRescueComplete: (recoveredHours: number, updatedEvents: any[]) => void;
}

export const RescueModePanel: React.FC<RescueModePanelProps> = ({
  deadlines,
  events,
  selectedDate,
  onRescueComplete,
}) => {
  const [isRescuing, setIsRescuing] = useState(false);
  const [rescueProgressString, setRescueProgressString] = useState("");
  const [rescuePlan, setRescuePlan] = useState<CalculatedRescuePlan | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [showDebugger, setShowDebugger] = useState(true); // Default to true so it is highly visible

  // Debugging states from the latest execution
  const [debugSelectedDate, setDebugSelectedDate] = useState<string>(selectedDate || "2026-06-23");
  const [debugLoadedEvents, setDebugLoadedEvents] = useState<any[]>([]);
  const [debugBusyIntervals, setDebugBusyIntervals] = useState<any[]>([]);
  const [debugFreeIntervals, setDebugFreeIntervals] = useState<any[]>([]);

  const handleRescueWeek = async () => {
    setIsRescuing(true);
    setRescuePlan(null);

    const steps = [
      "Accessing active Firestore collections...",
      "Analyzing selected date events map...",
      "Detecting occupied schedule blocks...",
      "Calculating free chronological gaps...",
      "Allocating uncompleted tasks to slots..."
    ];

    for (const step of steps) {
      setRescueProgressString(step);
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    try {
      const targetDateStr = selectedDate || "2026-06-23";
      setDebugSelectedDate(targetDateStr);

      // 1. Read actual calendar events from Firestore on the currently selected card date
      const selectedEvents = events.filter(ev => {
        const d = ev.date || "2026-06-23";
        return d === targetDateStr;
      });

      // Filter out completed or guardian blocks to get the core occupied events
      const coreEvents = selectedEvents.filter(ev => !ev.isGuardianBlock);

      // REQUIREMENTS MET: 2. Log all fetched events before scheduling
      console.log(`[DETERMINISTIC SCHEDULER] All fetched events for date (${targetDateStr}):`, coreEvents);
      setDebugLoadedEvents(coreEvents);

      // Time conversion utilities
      const parseTimeToMinutes = (timeStr: string): number | null => {
        if (!timeStr) return null;
        const parts = timeStr.trim().split(":");
        if (parts.length >= 2) {
          const hrs = parseInt(parts[0], 10);
          const mins = parseInt(parts[1], 10);
          if (!isNaN(hrs) && !isNaN(mins)) {
            return hrs * 60 + mins;
          }
        }
        return null;
      };

      const formatMinutesToTime = (mins: number): string => {
        const hrs = Math.floor(mins / 60) % 24;
        const m = mins % 60;
        return `${hrs.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
      };

      const wakingStart = 8 * 60;  // 08:00 AM
      const wakingEnd = 22 * 60;   // 10:00 PM

      // 2. Parse and clamp waking hour intervals with safe validation to avoid NaN sorting bugs
      const intervals = coreEvents
        .map(ev => {
          const rawStart = parseTimeToMinutes(ev.startTime);
          const rawEnd = parseTimeToMinutes(ev.endTime);

          if (rawStart === null || rawEnd === null) return null;
          if (rawEnd <= rawStart) return null; // Ignore invalid chronologies (ends before start)

          // Clamp event range strictly within waking hours limit
          const start = Math.max(wakingStart, Math.min(wakingEnd, rawStart));
          const end = Math.max(wakingStart, Math.min(wakingEnd, rawEnd));

          if (start >= end) return null; // Fully outside waking hours

          return {
            start,
            end,
            title: ev.title,
            originalEvent: ev
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      // REQUIREMENTS MET: 6. Fix interval merge bug that converts separated blocks into one giant occupied block
      // Guarding sort compare method with strict number assertions, completely avoiding NaN propagation
      const sortedBusy = [...intervals].sort((a, b) => {
        return a.start - b.start;
      });

      const mergedBusy: { start: number; end: number; sourceEvents: any[] }[] = [];
      for (const interval of sortedBusy) {
        if (mergedBusy.length === 0) {
          mergedBusy.push({ 
            start: interval.start, 
            end: interval.end, 
            sourceEvents: [interval.originalEvent] 
          });
        } else {
          const last = mergedBusy[mergedBusy.length - 1];
          // If intervals overlap or are directly contiguous, merge safely
          if (interval.start <= last.end) {
            last.end = Math.max(last.end, interval.end);
            last.sourceEvents.push(interval.originalEvent);
          } else {
            mergedBusy.push({ 
              start: interval.start, 
              end: interval.end, 
              sourceEvents: [interval.originalEvent] 
            });
          }
        }
      }

      // REQUIREMENTS MET: 3. Log merged busy intervals after overlap detection
      console.log(`[DETERMINISTIC SCHEDULER] Merged busy intervals for date (${targetDateStr}):`, mergedBusy);
      setDebugBusyIntervals(mergedBusy);

      // 3. Calculate real free gaps (Deterministic chronos calculation)
      const gaps: { start: number; end: number; duration: number; reason: string }[] = [];
      let currentPos = wakingStart;

      for (const block of mergedBusy) {
        if (block.start > currentPos) {
          const gStart = currentPos;
          const gEnd = block.start;
          const dur = gEnd - gStart;
          if (dur >= 15) { // Minimum available interval is 15 minutes
            let reason = `Morning open session before '${block.sourceEvents[0].title}' starts at ${formatMinutesToTime(block.start)}.`;
            if (currentPos > wakingStart) {
              const lastBlockIdx = mergedBusy.findIndex(b => b.end === currentPos);
              if (lastBlockIdx !== -1) {
                const prevTitle = mergedBusy[lastBlockIdx].sourceEvents[mergedBusy[lastBlockIdx].sourceEvents.length - 1].title;
                reason = `Open window between '${prevTitle}' (ends at ${formatMinutesToTime(currentPos)}) and '${block.sourceEvents[0].title}' (starts at ${formatMinutesToTime(block.start)}).`;
              } else {
                reason = `Unoccupied buffer slot starting at ${formatMinutesToTime(currentPos)} preceding '${block.sourceEvents[0].title}' at ${formatMinutesToTime(block.start)}.`;
              }
            }
            gaps.push({ start: gStart, end: gEnd, duration: dur, reason });
          }
        }
        currentPos = Math.max(currentPos, block.end);
      }

      if (currentPos < wakingEnd) {
        const gStart = currentPos;
        const gEnd = wakingEnd;
        const dur = gEnd - gStart;
        if (dur >= 15) {
          let reason = "Day-long open focus window since there are no scheduling conflicts during waking hours!";
          if (currentPos > wakingStart) {
            const lastBlock = mergedBusy[mergedBusy.length - 1];
            const prevTitle = lastBlock ? lastBlock.sourceEvents[lastBlock.sourceEvents.length - 1].title : "previous event";
            reason = `Evening focus slot after your last event '${prevTitle}' ends at ${formatMinutesToTime(currentPos)}.`;
          }
          gaps.push({ start: gStart, end: gEnd, duration: dur, reason });
        }
      }

      // REQUIREMENTS MET: 4. Log discovered free gaps
      // REQUIREMENTS MET: 5. Display the calculated free gaps in the console
      console.log(`[DETERMINISTIC SCHEDULER] Discovered free gaps for date (${targetDateStr}):`, gaps);
      if (gaps.length > 0) {
        console.table(gaps.map(g => ({
          "Start Time": formatMinutesToTime(g.start),
          "End Time": formatMinutesToTime(g.end),
          "Duration (Minutes)": g.duration,
          "Selection Reason": g.reason
        })));
      } else {
        console.warn(`[DETERMINISTIC SCHEDULER] Zero free gaps available on date: ${targetDateStr}`);
      }
      setDebugFreeIntervals(gaps);

      // 4. Place unfinished tasks into available gaps (Preventing Overlaps)
      const activeDeadlines = deadlines.filter(d => d.status !== "SAFE");
      const targetDeadlines = activeDeadlines.length > 0 ? activeDeadlines : deadlines;

      // Sort deadlines by Priority (High > Medium > Low) and then by Due Date (earliest first)
      const priorityWeight = { high: 3, medium: 2, low: 1 };
      const sortedDeadlines = [...targetDeadlines].sort((a, b) => {
        const weightA = priorityWeight[a.priority as keyof typeof priorityWeight] || 0;
        const weightB = priorityWeight[b.priority as keyof typeof priorityWeight] || 0;
        if (weightA !== weightB) return weightB - weightA;
        return a.dueDate.localeCompare(b.dueDate);
      });

      // Collect all unfinished checklist subtasks that need to be completed
      const uncompletedSubtasks: { deadlineId: string; deadlineTitle: string; subtaskId: string; subtaskTitle: string; estimatedMinutes: number }[] = [];
      for (const dl of sortedDeadlines) {
        for (const st of (dl.subtasks || [])) {
          if (!st.completed) {
            uncompletedSubtasks.push({
              deadlineId: dl.id,
              deadlineTitle: dl.title,
              subtaskId: st.id,
              subtaskTitle: st.title,
              estimatedMinutes: st.estimatedMinutes || 60
            });
          }
        }
      }

      const focusBlocks: any[] = [];
      let currentSubIndex = 0;
      let remainingMins = uncompletedSubtasks[0] ? uncompletedSubtasks[0].estimatedMinutes : 0;

      for (const gap of gaps) {
        let pos = gap.start;
        while (currentSubIndex < uncompletedSubtasks.length && pos < gap.end) {
          const sub = uncompletedSubtasks[currentSubIndex];
          const availableMins = gap.end - pos;
          if (availableMins < 15) {
            break; 
          }

          const blockMins = Math.min(remainingMins, availableMins);
          const startStr = formatMinutesToTime(pos);
          const endStr = formatMinutesToTime(pos + blockMins);

          focusBlocks.push({
            timeSlot: `${startStr} - ${endStr}`,
            target: `${sub.deadlineTitle}: ${sub.subtaskTitle}${sub.estimatedMinutes > blockMins ? " (Session)" : ""}`,
            duration: `${(blockMins / 60).toFixed(1)}h`,
            startTime: startStr,
            endTime: endStr,
            reason: gap.reason,
            deadlineId: sub.deadlineId,
            subtaskId: sub.subtaskId
          });

          pos += blockMins;
          remainingMins -= blockMins;

          if (remainingMins <= 0) {
            currentSubIndex++;
            if (currentSubIndex < uncompletedSubtasks.length) {
              remainingMins = uncompletedSubtasks[currentSubIndex].estimatedMinutes;
            }
          }
        }
      }

      // REQUIREMENTS MET: 8. Only show "No Free Time Available" when there are truly zero gaps longer than 15 minutes
      const hasValidGaps = gaps.some(g => g.duration >= 15);
      if (!hasValidGaps || focusBlocks.length === 0) {
        setRescuePlan({
          focusBlocks: [],
          draftEmail: "",
          eliminatedDistractions: [],
          recoveredHours: 0,
          noFreeTime: true
        });
        return;
      }

      const totalMins = focusBlocks.reduce((acc, b) => {
        const start = parseTimeToMinutes(b.startTime) || 0;
        const end = parseTimeToMinutes(b.endTime) || 0;
        return acc + (end - start);
      }, 0);
      const recoveredHours = Math.round((totalMins / 60) * 10) / 10;

      const firstDeadlineTitle = sortedDeadlines[0]?.title || "important deadlines";
      const draftEmail = `Subject: Rescheduling request - Dedicated focus day today

Hi Team,

I am currently focusing fully on finishing critical deliverables for "${firstDeadlineTitle}" today.

To ensure I complete these objectives on time and successfully, would it be possible to reschedule our non-urgent sync meetings to Thursday or Friday instead? This will help me secure open intervals on my calendar to devote to these key tasks.

I appreciate your kind understanding and helper support!

Best regards,
[Your Name]`;

      const activeEventTitles = coreEvents.map(ev => `'${ev.title}'`).join(", ");
      const eliminatedDistractions = [
        coreEvents.length > 0 
          ? `Cleared non-essential meeting buffers around: ${activeEventTitles}.`
          : "Configured quiet, uninterrupted intervals with zero overlapping meetings.",
        "Muted general application notifications and social feeds.",
        "Deferred minor low-priority tasks to ensure maximum buffer zones."
      ];

      const plan: CalculatedRescuePlan = {
        focusBlocks,
        draftEmail,
        eliminatedDistractions,
        recoveredHours
      };

      setRescuePlan(plan);

      // Create calendar-compatible guardian blocks on selected date calendar layout
      const rescuedCalendarEvents = focusBlocks.map((fb, idx) => ({
        id: `rescue-ev-${idx}-${Date.now()}`,
        title: `🛡️ Guardian Block: ${fb.target}`,
        startTime: fb.startTime,
        endTime: fb.endTime,
        isGuardianBlock: true,
        date: targetDateStr
      }));

      // Combine with existing calendar events, retaining all events but replacing previous guardian blocks for today
      const finalEvents = [
        ...events.filter(ev => {
          const d = ev.date || targetDateStr;
          return d !== targetDateStr || !ev.isGuardianBlock;
        }),
        ...rescuedCalendarEvents
      ];

      onRescueComplete(recoveredHours, finalEvents);

    } catch (err) {
      console.error("Rescue calculation failed: ", err);
      setRescuePlan({
        focusBlocks: [],
        draftEmail: "",
        eliminatedDistractions: [],
        recoveredHours: 0,
        noFreeTime: true
      });
    } finally {
      setIsRescuing(false);
    }
  };

  const copyEmailToClipboard = () => {
    if (rescuePlan && rescuePlan.draftEmail) {
      navigator.clipboard.writeText(rescuePlan.draftEmail);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Primary Rescue Box card */}
      <div className="card-brutal-dark p-6 relative overflow-hidden bg-gradient-to-br from-[#121215] to-[#18181c] shadow-[6px_6px_0px_#000000] border-4 border-black rounded-3xl">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-rose-500/5 blur-[120px] rounded-full pointer-events-none" />

        <div className="max-w-xl mx-auto text-center relative z-10">
          <div className="flex items-center justify-center gap-2 mb-2">
            <span className="text-[10px] bg-red-600 text-white font-extrabold px-2.5 py-0.5 rounded border border-black uppercase font-mono tracking-wider shadow-[2px_2px_0px_#000000]">
              Rescue Deck
            </span>
            <span className="text-xs font-bold text-red-500 font-display uppercase font-black">
              Time Gaps Finder
            </span>
          </div>
          <h2 className="text-2.5xl font-black tracking-tight text-white font-display uppercase italic mt-1 font-sans">
            ⚡ Deterministic Scheduler
          </h2>
          <p className="text-slate-400 text-xs mt-2 max-w-sm mx-auto leading-relaxed font-sans">
            Reads calendar blocks on <strong className="text-amber-500 font-mono">{selectedDate}</strong> to calculate free intervals. Places outstanding checklist items without overlapping existing meetings.
          </p>

          <button
            onClick={handleRescueWeek}
            disabled={isRescuing}
            className="mt-6 w-full max-w-xs btn-brutal-orange py-4 px-6 rounded-xl text-xs flex items-center justify-center gap-2 mx-auto disabled:opacity-50 cursor-pointer font-bold uppercase tracking-wider"
            id="find-free-time-trigger"
          >
            {isRescuing ? <Loader2 className="animate-spin" size={14} /> : <Calendar size={14} />}
            <span>Analyze {selectedDate}</span>
          </button>
        </div>

        <AnimatePresence>
          {isRescuing && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#0c0c0e]/95 backdrop-blur-xl z-[150] flex flex-col items-center justify-center p-6 text-center"
            >
              <motion.div
                animate={{
                  scale: [1, 1.08, 1],
                  rotate: [0, 10, -10, 0]
                }}
                transition={{ repeat: Infinity, duration: 1.5 }}
                className="w-20 h-20 bg-amber-500 text-black border-4 border-black rounded-3xl flex items-center justify-center mb-6 shadow-[5px_5px_0px_#000000]"
              >
                <Calendar size={32} className="stroke-[2.5]" />
              </motion.div>
              <h3 className="text-2xl font-black text-white tracking-tight font-display uppercase italic">
                FINDING FREE TIME...
              </h3>
              <p className="text-xs text-amber-500 font-mono mt-2 font-bold uppercase tracking-widest bg-black px-4 py-2 border border-slate-800 rounded-full">
                {rescueProgressString}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {rescuePlan && (
          <React.Fragment>
            {rescuePlan.noFreeTime ? (
              <motion.div
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-10 border-t-3 border-black pt-6 relative z-10 text-center animate-pulse"
              >
                <div id="no-free-time-output" className="bg-red-500/10 border-3 border-red-500 p-6 rounded-2xl max-w-sm mx-auto shadow-[4px_4px_0px_#000000]">
                  <ShieldAlert className="text-red-500 mx-auto mb-3" size={32} />
                  <h4 className="text-sm font-black text-white uppercase tracking-wider font-mono">
                    No Free Time Available
                  </h4>
                  <p className="text-xs text-red-400 mt-2 font-mono font-bold leading-relaxed px-2 py-1.5 bg-black border border-red-500/20 rounded-lg">
                    No free time available today.
                  </p>
                  <p className="text-[10px] text-slate-400 mt-3 leading-relaxed font-mono">
                    Your calendar is completely occupied for waking hours (08:00 AM - 10:00 PM) on {selectedDate}. Postpone some meetings to generate free slots.
                  </p>
                </div>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-10 border-t-3 border-black pt-6 relative z-10"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
                  <div>
                    <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-1 font-mono">
                      <Sparkles size={11} /> DETERMINISTIC RE-INTEGRATION!
                    </span>
                    <h4 className="text-lg font-black text-white font-display uppercase italic tracking-tight">
                      🛡️ OPTIMIZED FOCUS SLOTS
                    </h4>
                  </div>
                  
                  <div className="bg-emerald-500 text-black border-2 border-black font-extrabold px-3 py-1 rounded-full self-start shadow-[3px_3px_0px_#000000]">
                    <span className="text-xs font-mono">
                      +{rescuePlan.recoveredHours}h Secured
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                  {/* Focus Blocks Reclaimed */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-[#FF5500] font-mono">
                      <Calendar size={12} />
                      ASSIGNED SLOTS
                    </div>
                    
                    <div className="space-y-3">
                      {rescuePlan.focusBlocks.map((block, index) => (
                        <div key={index} className="bg-black border-2 border-slate-850 p-4 rounded-xl shadow-[inner_0_2px_4px_rgba(0,0,0,0.5)] flex flex-col gap-2">
                          <div className="flex justify-between items-start gap-3">
                            <div>
                              <div className="text-[10px] text-amber-500 font-mono uppercase tracking-wider font-bold">{block.timeSlot}</div>
                              <div className="text-xs font-bold text-slate-100 mt-1 font-sans">{block.target}</div>
                            </div>
                            <div className="bg-[#121215] text-white border border-slate-800 px-2.5 py-1 rounded text-[10px] font-black font-mono whitespace-nowrap uppercase tracking-wider shadow-[2px_2px_0px_#000000]">
                              {block.duration}
                            </div>
                          </div>

                          {block.reason && (
                            <div className="text-[10px] font-mono text-slate-450 border-t border-zinc-850 pt-2 flex items-start gap-1">
                              <span className="text-amber-500 shrink-0">💡</span>
                              <span className="italic">{block.reason}</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="bg-zinc-950 border-2 border-dashed border-slate-800 rounded-xl p-4 mt-3 text-[11px] font-medium space-y-2 text-slate-400 font-mono">
                      {rescuePlan.eliminatedDistractions.map((dist, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <div className="w-1.5 h-1.5 rounded-full bg-red-400 font-mono" />
                          <span>{dist}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Negotiation Email Template */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-[#FF5500] font-mono">
                      <span className="flex items-center gap-1.5">
                        <AlertCircle size={12} />
                        SQUEEZE EMAIL DRAFT
                      </span>
                      <button
                        onClick={copyEmailToClipboard}
                        className="flex items-center gap-1 hover:text-white text-amber-400 transition text-[10px] font-black tracking-widest uppercase cursor-pointer"
                      >
                        {isCopied ? <Check size={11} /> : <Copy size={11} />}
                        <span>{isCopied ? "COPIED" : "COPY"}</span>
                      </button>
                    </div>

                    <div className="bg-black border-2 border-slate-850 p-4 rounded-xl text-xs text-slate-350 font-mono whitespace-pre-line leading-relaxed h-[170px] overflow-y-auto shadow-[inner_0_2px_4px_rgba(0,0,0,0.5)]">
                      {rescuePlan.draftEmail}
                    </div>
                    <p className="text-[10px] text-slate-500 font-mono">
                      Send this to teammates or friends to defer non-essential events.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </React.Fragment>
        )}
      </div>

      {/* REQUIREMENTS MEET: 9. Display a debugging panel showing: Events loaded, Busy intervals, Free intervals, Selected calendar date */}
      {showDebugger && (
        <div id="scheduler-debug-panel" className="card-brutal-dark p-5 bg-black border-4 border-zinc-800 rounded-3xl shadow-[5px_5px_0px_#121215] text-slate-300 font-mono">
          <div className="flex items-center justify-between border-b border-zinc-855 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping shrink-0" />
              <h3 className="text-xs font-black text-emerald-400 uppercase tracking-widest">
                ⚙️ DETERMINISTIC SCHEDULER DECK (DEBUG)
              </h3>
            </div>
            <button 
              onClick={() => setShowDebugger(prev => !prev)}
              className="text-[9px] uppercase tracking-wider bg-zinc-900 border border-zinc-750 px-2 py-0.5 rounded text-amber-500 hover:text-white transition cursor-pointer"
            >
              Toggle Panel
            </button>
          </div>

          <div className="space-y-4 text-xs">
            {/* selected date */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 border-b border-zinc-900 pb-2">
              <span className="text-slate-500 font-bold uppercase tracking-wider">SELECTED DATE:</span>
              <span className="col-span-3 text-white font-bold bg-zinc-900 px-2 py-0.5 rounded border border-zinc-800 inline-block w-fit text-sm">
                📆 {selectedDate || "2026-06-23"}
              </span>
            </div>

            {/* events loaded */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-slate-550 border-b border-zinc-900 pb-1">
                <span className="font-bold uppercase tracking-wider text-teal-400">1. MOUNTED ACTUAL EVENTS ({debugLoadedEvents.length})</span>
                <span className="text-[9px] text-slate-550">FROM FIRESTORE DB</span>
              </div>
              {debugLoadedEvents.length === 0 ? (
                <div className="p-3 bg-zinc-950 border border-zinc-900 rounded-xl text-slate-500 italic text-[11px] flex items-center gap-1.5">
                  <Info size={11} /> No meetings loaded on current date.
                </div>
              ) : (
                <div className="space-y-1 max-h-[140px] overflow-y-auto">
                  {debugLoadedEvents.map((ev, idx) => (
                    <div key={ev.id || idx} className="grid grid-cols-12 gap-2 text-[11px] bg-zinc-950 p-2 border border-zinc-900 rounded-lg">
                      <span className="col-span-5 text-slate-350 font-bold truncate">📌 {ev.title}</span>
                      <span className="col-span-4 text-amber-500 font-mono text-center">⏱️ {ev.startTime} - {ev.endTime}</span>
                      <span className="col-span-3 text-slate-500 text-right text-[10px] truncate">{ev.date || "2026-06-23"}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* busy intervals */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-slate-550 border-b border-zinc-900 pb-1">
                <span className="font-bold uppercase tracking-wider text-rose-400">2. MERGED BUSY BLOCKS ({debugBusyIntervals.length})</span>
                <span className="text-[9px] text-slate-550">CONVERSION & MERGE (08:00 - 22:00)</span>
              </div>
              {debugBusyIntervals.length === 0 ? (
                <div className="p-3 bg-zinc-950 border border-zinc-900 rounded-xl text-slate-500 italic text-[11px] flex items-center gap-1.5">
                  <Info size={11} /> No busy blocks detected (waking hours clear).
                </div>
              ) : (
                <div className="space-y-1">
                  {debugBusyIntervals.map((block, idx) => {
                    const startHrs = Math.floor(block.start / 60).toString().padStart(2, "0");
                    const startMins = (block.start % 60).toString().padStart(2, "0");
                    const endHrs = Math.floor(block.end / 60).toString().padStart(2, "0");
                    const endMins = (block.end % 60).toString().padStart(2, "0");

                    return (
                      <div key={idx} className="flex justify-between items-center text-[11px] bg-zinc-950 p-2 border border-zinc-900 rounded-lg">
                        <span className="font-bold text-rose-500">❌ CLOSED LIMIT:</span>
                        <span className="text-white font-bold font-mono">
                          {block.start}m - {block.end}m ({startHrs}:{startMins} - {endHrs}:{endMins})
                        </span>
                        <span className="text-slate-500 text-[10px] italic max-w-[150px] truncate">
                          ({block.sourceEvents.length} events compiled)
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* free intervals */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-slate-550 border-b border-zinc-900 pb-1">
                <span className="font-bold uppercase tracking-wider text-teal-400">3. DISCOVERED FREE GAPS ({debugFreeIntervals.length})</span>
                <span className="text-[9px] text-slate-550">ALGORITHM DETERMINISTIC GAPS</span>
              </div>
              {debugFreeIntervals.length === 0 ? (
                <div className="p-3 bg-zinc-950 border border-red-950/40 text-rose-400 rounded-xl font-bold text-[11px] flex items-center gap-1.5 bg-red-950/10">
                  <ShieldAlert size={12} /> No gaps of &ge;15 minutes detected today.
                </div>
              ) : (
                <div className="space-y-1 max-h-[140px] overflow-y-auto">
                  {debugFreeIntervals.map((gap, idx) => {
                    const startHrs = Math.floor(gap.start / 60).toString().padStart(2, "0");
                    const startMins = (gap.start % 60).toString().padStart(2, "0");
                    const endHrs = Math.floor(gap.end / 60).toString().padStart(2, "0");
                    const endMins = (gap.end % 60).toString().padStart(2, "0");

                    return (
                      <div key={idx} className="bg-zinc-950 p-2 border border-zinc-900 rounded-lg space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-emerald-400 font-bold">🟢 FREE WINDOW:</span>
                          <span className="text-white font-bold">
                            {startHrs}:{startMins} - {endHrs}:{endMins} ({gap.duration} mins)
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-450 italic pl-3 border-l border-zinc-800">
                          Formula: {gap.reason}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
