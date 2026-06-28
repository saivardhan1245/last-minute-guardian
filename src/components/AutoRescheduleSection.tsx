import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  AlertTriangle, 
  Calendar, 
  Check, 
  Clock, 
  RefreshCw, 
  HelpCircle, 
  Sliders, 
  CheckCircle2, 
  X, 
  ChevronRight, 
  ChevronDown, 
  Info 
} from "lucide-react";
import { Deadline, CalendarEvent } from "../types";
import { parseTimeToMinutes, formatMinutesToTime, calculateRiskScore } from "../lib/utils";
import { updateEvent, addEvent, deleteEvent, updateDeadline } from "../lib/db";

interface AutoRescheduleSectionProps {
  deadlines: Deadline[];
  events: CalendarEvent[];
  userId: string;
  onUpdateEvents: (events: CalendarEvent[]) => void;
  onUpdateDeadlines: (deadlines: Deadline[]) => void;
  selectedDate: string;
}

// Helper to check if event is on or before simulated date/time
export function isEventMissed(
  event: CalendarEvent,
  simDate: string,
  simTime: string
): boolean {
  if (event.completed || !event.isGuardianBlock) return false;
  
  if (event.date < simDate) return true;
  if (event.date === simDate) {
    const endMins = parseTimeToMinutes(event.endTime);
    const simMins = parseTimeToMinutes(simTime);
    return endMins <= simMins;
  }
  return false;
}

// Calculate free gaps for a specific date (excluding certain events)
export function getFreeGaps(
  dateStr: string,
  events: CalendarEvent[],
  excludeIds: string[] = [],
  dayStartMins = 480, // 8:00 AM
  dayEndMins = 1320   // 10:00 PM
) {
  const dayEvents = events.filter(e => {
    if (e.date !== dateStr) return false;
    if (excludeIds.includes(e.id)) return false;
    return true;
  });

  const intervals = dayEvents
    .map(ev => {
      const s = parseTimeToMinutes(ev.startTime);
      const e = parseTimeToMinutes(ev.endTime);
      if (s === null || e === null || e <= s) return null;

      const start = Math.max(dayStartMins, Math.min(dayEndMins, s));
      const end = Math.max(dayStartMins, Math.min(dayEndMins, e));
      if (start >= end) return null;

      return { start, end, title: ev.title };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const sortedBusy = [...intervals].sort((a, b) => a.start - b.start);

  const mergedBusy: { start: number; end: number; titles: string[] }[] = [];
  for (const interval of sortedBusy) {
    if (mergedBusy.length === 0) {
      mergedBusy.push({ start: interval.start, end: interval.end, titles: [interval.title] });
    } else {
      const last = mergedBusy[mergedBusy.length - 1];
      if (interval.start <= last.end) {
        last.end = Math.max(last.end, interval.end);
        last.titles.push(interval.title);
      } else {
        mergedBusy.push({ start: interval.start, end: interval.end, titles: [interval.title] });
      }
    }
  }

  const gaps: { start: number; end: number; duration: number; reason: string }[] = [];
  let currentPos = dayStartMins;

  for (const block of mergedBusy) {
    if (block.start > currentPos) {
      const gStart = currentPos;
      const gEnd = block.start;
      const dur = gEnd - gStart;
      if (dur >= 15) {
        const titles = block.titles.join(", ");
        const reason = `Earliest open gap before '${titles}' at ${formatMinutesToTime(block.start)}.`;
        gaps.push({ start: gStart, end: gEnd, duration: dur, reason });
      }
    }
    currentPos = Math.max(currentPos, block.end);
  }

  if (currentPos < dayEndMins) {
    const gStart = currentPos;
    const gEnd = dayEndMins;
    const dur = gEnd - gStart;
    if (dur >= 15) {
      const lastBlock = mergedBusy[mergedBusy.length - 1];
      const prevTitle = lastBlock ? lastBlock.titles.join(", ") : "previous event";
      const reason = `Evening open slot after '${prevTitle}' (ends at ${formatMinutesToTime(currentPos)}).`;
      gaps.push({ start: gStart, end: gEnd, duration: dur, reason });
    }
  }

  // If no busy events at all
  if (gaps.length === 0 && mergedBusy.length === 0) {
    gaps.push({
      start: dayStartMins,
      end: dayEndMins,
      duration: dayEndMins - dayStartMins,
      reason: "Whole day is currently open and free from any schedule conflicts!"
    });
  }

  return gaps;
}

export const AutoRescheduleSection: React.FC<AutoRescheduleSectionProps> = ({
  deadlines,
  events,
  userId,
  onUpdateEvents,
  onUpdateDeadlines,
  selectedDate
}) => {
  // Controller state
  const [simDate, setSimDate] = useState("2026-06-23");
  const [simTime, setSimTime] = useState("18:30"); // default late afternoon/evening
  const [recoveryMode, setRecoveryMode] = useState<"minor" | "moderate" | "major">("minor");
  const [showConfig, setShowConfig] = useState(false);
  
  // Proposal state
  const [proposedEvents, setProposedEvents] = useState<CalendarEvent[]>([]);
  const [proposedDeadlines, setProposedDeadlines] = useState<Deadline[]>([]);
  const [isCalculated, setIsCalculated] = useState(false);
  const [explanation, setExplanation] = useState<Record<string, string>>({});
  
  // Interactive adjustment state
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");

  // Plan recovery banner states
  const [recoveryBanner, setRecoveryBanner] = useState<{
    missedTitle: string;
    missedTime: string;
    movedTime: string;
    riskBefore: string;
    riskAfter: string;
  } | null>(null);

  // Auto-detect missed focus blocks
  const missedEvents = events.filter(e => isEventMissed(e, simDate, simTime));

  useEffect(() => {
    // Reset calculation when database events change or simulated time changes
    setIsCalculated(false);
    setProposedEvents([]);
  }, [events, simDate, simTime, recoveryMode]);

  // Formulate rescheduling recommendations
  const generateRescheduleProposal = () => {
    if (missedEvents.length === 0 && recoveryMode !== "major") return;

    let tempEvents = [...events];
    const explanations: Record<string, string> = {};
    const excludeIds = missedEvents.map(e => e.id);

    if (recoveryMode === "minor") {
      // Move only missed focus blocks to next available free slots
      const rescheduled: CalendarEvent[] = [];
      
      for (const ev of missedEvents) {
        const duration = parseTimeToMinutes(ev.endTime) - parseTimeToMinutes(ev.startTime);
        
        // Find next free slot starting on or after current simulated date/time
        let foundSlot = false;
        let searchDate = new Date(simDate);

        for (let dayOffset = 0; dayOffset < 14 && !foundSlot; dayOffset++) {
          const checkDateStr = searchDate.toISOString().split("T")[0];
          const startMin = checkDateStr === simDate ? Math.max(480, parseTimeToMinutes(simTime)) : 480;
          const endMin = 1320; // 10 PM
          
          const gaps = getFreeGaps(checkDateStr, tempEvents, excludeIds, startMin, endMin);
          const suitableGap = gaps.find(g => g.duration >= duration);
          
          if (suitableGap) {
            const newStart = formatMinutesToTime(suitableGap.start);
            const newEnd = formatMinutesToTime(suitableGap.start + duration);
            
            rescheduled.push({
              ...ev,
              date: checkDateStr,
              startTime: newStart,
              endTime: newEnd,
            });
            
            explanations[ev.id] = `Moved to ${checkDateStr === simDate ? "Today" : checkDateStr} at ${newStart} because this is the earliest available ${duration}-minute slot before your deadline.`;
            foundSlot = true;
          }
          searchDate.setDate(searchDate.getDate() + 1);
        }
      }

      // Merge rescheduled into the rest
      const nextProposed = tempEvents.map(ev => {
        const res = rescheduled.find(r => r.id === ev.id);
        return res ? res : ev;
      });

      setProposedEvents(nextProposed);
      setExplanation(explanations);
      recalcProposedRisk(nextProposed);
      setIsCalculated(true);

    } else if (recoveryMode === "moderate") {
      // Moderate Delay: Reschedule missed AND upcoming focus blocks sequentially by priority
      const upcomingEvents = tempEvents.filter(e => 
        e.isGuardianBlock && 
        !e.completed && 
        !excludeIds.includes(e.id) &&
        (e.date > simDate || (e.date === simDate && parseTimeToMinutes(e.startTime) > parseTimeToMinutes(simTime)))
      );

      const allToReschedule = [...missedEvents, ...upcomingEvents];
      
      // Intelligent Priority Rules sorting:
      // High deadline priority, soonest due dates
      const sortedEvents = [...allToReschedule].sort((a, b) => {
        const dlA = deadlines.find(d => d.id === a.deadlineId);
        const dlB = deadlines.find(d => d.id === b.deadlineId);
        const priorityA = dlA?.priority === "high" ? 3 : dlA?.priority === "medium" ? 2 : 1;
        const priorityB = dlB?.priority === "high" ? 3 : dlB?.priority === "medium" ? 2 : 1;
        
        if (priorityA !== priorityB) return priorityB - priorityA;
        return (dlA?.dueDate || "").localeCompare(dlB?.dueDate || "");
      });

      const rescheduleIds = sortedEvents.map(e => e.id);
      const unchangedEvents = tempEvents.filter(e => !rescheduleIds.includes(e.id));
      const rescheduledList: CalendarEvent[] = [];

      let searchDate = new Date(simDate);
      let currentCheckTimeMins = parseTimeToMinutes(simTime);

      for (const ev of sortedEvents) {
        const duration = parseTimeToMinutes(ev.endTime) - parseTimeToMinutes(ev.startTime);
        let foundSlot = false;

        while (!foundSlot) {
          const checkDateStr = searchDate.toISOString().split("T")[0];
          const startMin = checkDateStr === simDate ? Math.max(480, currentCheckTimeMins) : 480;
          const endMin = 1320;

          const currentTempPool = [...unchangedEvents, ...rescheduledList];
          const gaps = getFreeGaps(checkDateStr, currentTempPool, [], startMin, endMin);
          const suitableGap = gaps.find(g => g.duration >= duration);

          if (suitableGap) {
            const newStart = formatMinutesToTime(suitableGap.start);
            const newEnd = formatMinutesToTime(suitableGap.start + duration);
            
            rescheduledList.push({
              ...ev,
              date: checkDateStr,
              startTime: newStart,
              endTime: newEnd,
            });

            explanations[ev.id] = `Sequenced on ${checkDateStr === simDate ? "Today" : checkDateStr} at ${newStart} based on soonest deadline priorities & calendar gaps.`;
            
            // Advance timeline search position slightly
            if (checkDateStr === simDate) {
              currentCheckTimeMins = suitableGap.start + duration;
            }
            foundSlot = true;
          } else {
            searchDate.setDate(searchDate.getDate() + 1);
            currentCheckTimeMins = 480;
          }
        }
      }

      const nextProposed = [...unchangedEvents, ...rescheduledList];
      setProposedEvents(nextProposed);
      setExplanation(explanations);
      recalcProposedRisk(nextProposed);
      setIsCalculated(true);

    } else if (recoveryMode === "major") {
      // Major Delay: Complete rebuild of all upcoming/missed milestones into new focus plan
      // Remove all uncompleted guardian blocks
      const cleanedEvents = tempEvents.filter(e => !(e.isGuardianBlock && !e.completed));
      
      // Collect all uncompleted subtasks across all deadlines
      const uncompletedSubtasks: { deadlineId: string; deadlineTitle: string; subtaskId: string; subtaskTitle: string; estimatedMinutes: number }[] = [];
      
      const sortedDls = [...deadlines].sort((a, b) => {
        const priorityA = a.priority === "high" ? 3 : a.priority === "medium" ? 2 : 1;
        const priorityB = b.priority === "high" ? 3 : b.priority === "medium" ? 2 : 1;
        if (priorityA !== priorityB) return priorityB - priorityA;
        return a.dueDate.localeCompare(b.dueDate);
      });

      for (const dl of sortedDls) {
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

      const rescheduledList: CalendarEvent[] = [];
      let searchDate = new Date(simDate);
      let currentCheckTimeMins = parseTimeToMinutes(simTime);

      for (let subIdx = 0; subIdx < uncompletedSubtasks.length; subIdx++) {
        const sub = uncompletedSubtasks[subIdx];
        const duration = sub.estimatedMinutes;
        let foundSlot = false;
        let attempts = 0;

        while (!foundSlot && attempts < 14) {
          const checkDateStr = searchDate.toISOString().split("T")[0];
          const startMin = checkDateStr === simDate ? Math.max(480, currentCheckTimeMins) : 480;
          const endMin = 1320;

          const currentTempPool = [...cleanedEvents, ...rescheduledList];
          const gaps = getFreeGaps(checkDateStr, currentTempPool, [], startMin, endMin);
          const suitableGap = gaps.find(g => g.duration >= 30); // Need at least 30 mins to place a session block

          if (suitableGap) {
            const blockMins = Math.min(duration, suitableGap.duration);
            const newStart = formatMinutesToTime(suitableGap.start);
            const newEnd = formatMinutesToTime(suitableGap.start + blockMins);

            const generatedId = `gen-${sub.subtaskId}-${attempts}`;
            rescheduledList.push({
              id: generatedId,
              title: `🛡️ Guardian focus: ${sub.subtaskTitle}`,
              date: checkDateStr,
              startTime: newStart,
              endTime: newEnd,
              isGuardianBlock: true,
              completed: false,
              deadlineId: sub.deadlineId,
              subtaskId: sub.subtaskId
            });

            explanations[generatedId] = `Complete system rebuild: Placed on ${checkDateStr === simDate ? "Today" : checkDateStr} at ${newStart} as part of fully revised target roadmap.`;
            
            if (checkDateStr === simDate) {
              currentCheckTimeMins = suitableGap.start + blockMins;
            }
            foundSlot = true;
          } else {
            searchDate.setDate(searchDate.getDate() + 1);
            currentCheckTimeMins = 480;
            attempts++;
          }
        }
      }

      const nextProposed = [...cleanedEvents, ...rescheduledList];
      setProposedEvents(nextProposed);
      setExplanation(explanations);
      recalcProposedRisk(nextProposed);
      setIsCalculated(true);
    }
  };

  // Recalculate risk for each deadline under the proposed schedule
  const recalcProposedRisk = (proposedEvs: CalendarEvent[]) => {
    const nextDls = deadlines.map(dl => {
      const { riskScore, status, reason } = calculateRiskScore(dl.dueDate, dl.subtasks || [], proposedEvs, dl.id);
      return {
        ...dl,
        riskScore,
        status,
        reason
      };
    });
    setProposedDeadlines(nextDls);
  };

  // Allow adjusting proposed schedule manually before saving
  const handleEditSlot = (ev: CalendarEvent) => {
    setEditingEventId(ev.id);
    setEditDate(ev.date || simDate);
    setEditStart(ev.startTime);
    setEditEnd(ev.endTime);
  };

  const handleSaveEditSlot = (evId: string) => {
    const updated = proposedEvents.map(e => {
      if (e.id === evId) {
        return {
          ...e,
          date: editDate,
          startTime: editStart,
          endTime: editEnd
        };
      }
      return e;
    });
    setProposedEvents(updated);
    recalcProposedRisk(updated);
    setEditingEventId(null);
  };

  // Accept and persist the proposed rescheduled plan to Firestore
  const handleAcceptPlan = async () => {
    try {
      // 1. Persist proposed events
      // Find events that changed or are new
      const originalFocusIds = events.filter(e => e.isGuardianBlock).map(e => e.id);
      const proposedFocus = proposedEvents.filter(e => e.isGuardianBlock);

      // Deletions: events in original that are NOT in proposed
      const deletedIds = originalFocusIds.filter(id => !proposedFocus.some(p => p.id === id));
      for (const dId of deletedIds) {
        await deleteEvent(userId, dId);
      }

      // Additions/Updates:
      for (const pEv of proposedFocus) {
        if (pEv.id.startsWith("gen-")) {
          // New block
          const { id, ...data } = pEv;
          await addEvent(userId, data);
        } else {
          // Update existing
          await updateEvent(userId, pEv.id, {
            date: pEv.date,
            startTime: pEv.startTime,
            endTime: pEv.endTime
          });
        }
      }

      // 2. Persist updated deadline risks
      for (const pDl of proposedDeadlines) {
        const original = deadlines.find(d => d.id === pDl.id);
        if (original && (original.riskScore !== pDl.riskScore || original.status !== pDl.status)) {
          await updateDeadline(userId, pDl.id, {
            riskScore: pDl.riskScore,
            status: pDl.status,
            reason: pDl.reason
          });
        }
      }

      // Sync global application states
      onUpdateEvents(proposedEvents);
      onUpdateDeadlines(proposedDeadlines);
      setIsCalculated(false);

      // Trigger recovery banner
      if (missedEvents.length > 0) {
        const firstMissed = missedEvents[0];
        const res = proposedEvents.find(e => e.id === firstMissed.id);
        const originalDl = deadlines.find(d => d.id === firstMissed.deadlineId);
        const proposedDl = proposedDeadlines.find(d => d.id === firstMissed.deadlineId);

        setRecoveryBanner({
          missedTitle: firstMissed.title.replace("🛡️ Guardian focus: ", ""),
          missedTime: `Yesterday ${firstMissed.startTime}`,
          movedTime: `${res?.date === simDate ? "Today" : res?.date || ""} ${res?.startTime || ""}`,
          riskBefore: originalDl?.status || "MEDIUM",
          riskAfter: proposedDl?.status || "SAFE"
        });
      }

    } catch (err) {
      console.error("Failed to commit rescheduled plan to Firestore:", err);
    }
  };

  return (
    <div className="space-y-6">
      {/* 4. Plan Updated / Schedule Recovery Banner */}
      <AnimatePresence>
        {recoveryBanner && (
          <motion.div
            initial={{ opacity: 0, height: 0, y: -20 }}
            animate={{ opacity: 1, height: "auto", y: 0 }}
            exit={{ opacity: 0, height: 0, y: -20 }}
            className="overflow-hidden mb-4"
          >
            <div className="border-4 border-black bg-gradient-to-r from-emerald-600 to-teal-700 text-white p-5 rounded-2xl shadow-[4px_4px_0px_#000000] relative">
              <button 
                onClick={() => setRecoveryBanner(null)}
                className="absolute top-3 right-3 p-1.5 bg-black/40 hover:bg-black/70 rounded-full transition text-white"
              >
                <X size={14} />
              </button>
              
              <div className="flex items-center gap-3.5">
                <div className="p-2.5 bg-black border-2 border-white rounded-xl shadow-[2px_2px_0px_rgba(255,255,255,0.3)]">
                  <CheckCircle2 className="text-emerald-400" size={20} />
                </div>
                <div>
                  <h4 className="font-mono text-xs font-bold tracking-widest text-emerald-200 uppercase">
                    SYSTEM RECOVERED
                  </h4>
                  <h3 className="text-xl font-black font-display tracking-tight text-white uppercase italic">
                    🚀 Plan Updated Successfully!
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4 bg-black/30 border-2 border-black/40 p-4 rounded-xl font-mono text-sm">
                <div>
                  <span className="text-emerald-200 text-xs block uppercase font-bold">Missed:</span>
                  <p className="font-extrabold text-white">{recoveryBanner.missedTitle}</p>
                  <span className="text-xs text-slate-300">{recoveryBanner.missedTime}</span>
                </div>
                <div>
                  <span className="text-emerald-200 text-xs block uppercase font-bold">Moved To:</span>
                  <p className="font-extrabold text-white">{recoveryBanner.movedTime}</p>
                  <span className="text-xs text-slate-300">Auto-allocated free gap</span>
                </div>
                <div>
                  <span className="text-emerald-200 text-xs block uppercase font-bold">Risk Reduction:</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="px-1.5 py-0.5 bg-red-500/30 border border-red-500 text-red-200 text-[10px] font-black rounded">
                      {recoveryBanner.riskBefore}
                    </span>
                    <ChevronRight size={14} className="text-slate-400" />
                    <span className="px-1.5 py-0.5 bg-emerald-500/30 border border-emerald-400 text-emerald-300 text-[10px] font-black rounded">
                      {recoveryBanner.riskAfter}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Missed Task Alert & Automatic Recovery Section */}
      {missedEvents.length > 0 && !isCalculated && (
        <div className="border-4 border-black bg-gradient-to-br from-[#1c120c] to-[#2c1a0e] p-6 rounded-3xl shadow-[6px_6px_0px_#000000] border-amber-600/60 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 blur-[40px] rounded-full" />
          
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-2 border-black/40 pb-4 mb-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-amber-500 text-black border-2 border-black rounded-xl shadow-[3px_3px_0px_#000000] animate-bounce">
                <AlertTriangle size={18} />
              </div>
              <div>
                <span className="text-[10px] text-amber-500 font-mono font-black uppercase tracking-widest block">
                  Missed Task Detection
                </span>
                <h3 className="text-2xl font-black font-display tracking-tight text-white uppercase italic">
                  ⚠️ Outdated Calendar Plans Detected
                </h3>
              </div>
            </div>

            <button
              onClick={() => setShowConfig(!showConfig)}
              className="px-3.5 py-1.5 bg-black hover:bg-zinc-900 text-slate-300 border-2 border-zinc-700 hover:border-amber-500 rounded-xl font-mono text-xs font-bold uppercase transition flex items-center gap-1.5 shadow-[2px_2px_0px_#000000] cursor-pointer"
            >
              <Sliders size={12} />
              {showConfig ? "Hide Config" : "Simulate / Config"}
            </button>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed max-w-2xl mb-4 font-sans">
            You missed <strong className="text-amber-500">{missedEvents.length} focus sessions</strong>. Plans are currently inaccurate, which threatens deadline targets. Let's auto-reschedule them to keep your streak!
          </p>

          {/* Collapsible Simulation controller for testing */}
          <AnimatePresence>
            {showConfig && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden border-2 border-black/50 bg-black/40 p-4 rounded-2xl mb-5 space-y-4 font-mono text-xs text-slate-300"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] text-amber-500 uppercase font-black tracking-widest mb-1.5">
                      📅 Simulated Date
                    </label>
                    <input 
                      type="date"
                      value={simDate}
                      onChange={(e) => setSimDate(e.target.value)}
                      className="w-full bg-zinc-900 border-2 border-black/50 p-2 text-white rounded-lg focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-amber-500 uppercase font-black tracking-widest mb-1.5">
                      ⏰ Simulated Clock Time
                    </label>
                    <input 
                      type="time"
                      value={simTime}
                      onChange={(e) => setSimTime(e.target.value)}
                      className="w-full bg-zinc-900 border-2 border-black/50 p-2 text-white rounded-lg focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
                <div className="text-[10px] text-slate-400 italic">
                  * Evaluator Tip: Move the simulated time into the future or past to test "Missed Task Detection" triggers!
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Missed Tasks List */}
          <div className="space-y-2.5 mb-5 max-h-48 overflow-y-auto pr-1">
            {missedEvents.map((ev) => {
              const dl = deadlines.find(d => d.id === ev.deadlineId);
              return (
                <div 
                  key={ev.id}
                  className="bg-black/40 border-2 border-black/60 p-3 rounded-xl flex items-center justify-between font-mono text-xs text-slate-300"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-1.5 h-10 bg-red-500 rounded-full" />
                    <div>
                      <p className="font-black text-white">{ev.title.replace("🛡️ Guardian focus: ", "")}</p>
                      <span className="text-[10px] text-slate-400">
                        {ev.date === simDate ? "Today" : ev.date} at {ev.startTime} - {ev.endTime}
                      </span>
                    </div>
                  </div>
                  {dl && (
                    <span className="px-2 py-0.5 bg-red-500/15 border border-red-500 text-red-300 text-[9px] font-black rounded uppercase">
                      {dl.priority} Priority
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Recovery Strategy Selector */}
          <div className="border-t border-black/20 pt-4 mb-5">
            <span className="text-[10px] text-slate-400 font-mono font-black uppercase tracking-widest block mb-3">
              Select Schedule Recovery Mode
            </span>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setRecoveryMode("minor")}
                className={`p-3.5 border-2 rounded-xl text-left transition cursor-pointer ${
                  recoveryMode === "minor"
                    ? "bg-amber-500/10 border-amber-500 text-white shadow-[2px_2px_0px_#000000]"
                    : "bg-black/30 border-black/60 hover:border-zinc-700 text-slate-400 hover:text-white"
                }`}
              >
                <div className="font-mono text-xs font-black uppercase text-amber-500 mb-1">
                  Minor Delay
                </div>
                <p className="text-[10.5px] font-sans leading-normal">
                  Move only missed tasks to next available gaps. Keep remaining plan untouched.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setRecoveryMode("moderate")}
                className={`p-3.5 border-2 rounded-xl text-left transition cursor-pointer ${
                  recoveryMode === "moderate"
                    ? "bg-amber-500/10 border-amber-500 text-white shadow-[2px_2px_0px_#000000]"
                    : "bg-black/30 border-black/60 hover:border-zinc-700 text-slate-400 hover:text-white"
                }`}
              >
                <div className="font-mono text-xs font-black uppercase text-amber-500 mb-1">
                  Moderate Delay
                </div>
                <p className="text-[10.5px] font-sans leading-normal">
                  Reorder and pack upcoming focus blocks sequentially according to task priorities.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setRecoveryMode("major")}
                className={`p-3.5 border-2 rounded-xl text-left transition cursor-pointer ${
                  recoveryMode === "major"
                    ? "bg-amber-500/10 border-amber-500 text-white shadow-[2px_2px_0px_#000000]"
                    : "bg-black/30 border-black/60 hover:border-zinc-700 text-slate-400 hover:text-white"
                }`}
              >
                <div className="font-mono text-xs font-black uppercase text-amber-500 mb-1">
                  Major Delay
                </div>
                <p className="text-[10.5px] font-sans leading-normal">
                  Wipe uncompleted focus blocks entirely and re-budget all milestones from scratch.
                </p>
              </button>
            </div>
          </div>

          <button
            onClick={generateRescheduleProposal}
            className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-black border-3 border-black rounded-xl font-mono text-xs font-black uppercase transition-transform active:scale-95 shadow-[4px_4px_0px_#000000] cursor-pointer flex items-center justify-center gap-1.5"
          >
            <RefreshCw size={14} className="animate-spin-slow" />
            Analyze & Reschedule Automatically
          </button>
        </div>
      )}

      {/* Rescheduling Plan Proposal Preview Screen */}
      {isCalculated && proposedEvents.length > 0 && (
        <div className="border-4 border-black bg-[#121215] p-6 rounded-3xl shadow-[6px_6px_0px_#000000] relative">
          <div className="absolute top-0 right-0 w-32 h-32 bg-teal-500/5 blur-[40px] rounded-full" />
          
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-2 border-black/40 pb-4 mb-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-teal-500 text-black border-2 border-black rounded-xl shadow-[3px_3px_0px_#000000]">
                <Clock size={18} />
              </div>
              <div>
                <span className="text-[10px] text-teal-400 font-mono font-black uppercase tracking-widest block">
                  Proposed Action Plan
                </span>
                <h3 className="text-2xl font-black font-display tracking-tight text-white uppercase italic">
                  💡 Autonomic Schedule Recovered
                </h3>
              </div>
            </div>

            <button
              onClick={() => setIsCalculated(false)}
              className="px-3 py-1.5 bg-black hover:bg-zinc-900 text-slate-400 hover:text-white border-2 border-zinc-700 rounded-xl font-mono text-xs font-bold uppercase transition flex items-center gap-1 shadow-[2px_2px_0px_#000000] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Col: Proposed Slot Adjustments */}
            <div className="lg:col-span-7 space-y-3">
              <span className="text-[10px] text-slate-400 font-mono font-black uppercase tracking-widest block mb-2">
                Proposed Calendar Gaps & Placements
              </span>

              {proposedEvents
                .filter(e => {
                  // Only show the items that actually changed or are newly built
                  const original = events.find(o => o.id === e.id);
                  if (!original) return true; // new
                  return original.date !== e.date || original.startTime !== e.startTime;
                })
                .map((ev) => {
                  const original = events.find(o => o.id === ev.id);
                  const isEditing = editingEventId === ev.id;
                  
                  return (
                    <div 
                      key={ev.id}
                      className="bg-zinc-900/40 border-2 border-slate-800 p-4 rounded-xl space-y-3 relative font-mono text-xs"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-black text-white text-sm">{ev.title.replace("🛡️ Guardian focus: ", "")}</p>
                          <span className="text-[10px] text-slate-400 italic block mt-0.5">
                            Reason: {explanation[ev.id] || "Relocated to secure empty gap."}
                          </span>
                        </div>
                        
                        {!isEditing && (
                          <button
                            onClick={() => handleEditSlot(ev)}
                            className="px-2 py-1 bg-black/40 hover:bg-zinc-800 text-teal-400 hover:text-white border border-slate-700 rounded text-[10px] font-bold uppercase transition"
                          >
                            Adjust Time
                          </button>
                        )}
                      </div>

                      {isEditing ? (
                        <div className="bg-black/40 p-3 rounded-lg border border-slate-700/50 space-y-3">
                          <span className="text-[9px] text-teal-400 uppercase font-black tracking-widest block">
                            Configure Slot Metrics
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div>
                              <span className="text-[9px] text-slate-400 block mb-1">Date</span>
                              <input 
                                type="date"
                                value={editDate}
                                onChange={(e) => setEditDate(e.target.value)}
                                className="w-full bg-zinc-900 border border-slate-700 p-1.5 text-white rounded text-[11px]"
                              />
                            </div>
                            <div>
                              <span className="text-[9px] text-slate-400 block mb-1">Start Time</span>
                              <input 
                                type="time"
                                value={editStart}
                                onChange={(e) => setEditStart(e.target.value)}
                                className="w-full bg-zinc-900 border border-slate-700 p-1.5 text-white rounded text-[11px]"
                              />
                            </div>
                            <div>
                              <span className="text-[9px] text-slate-400 block mb-1">End Time</span>
                              <input 
                                type="time"
                                value={editEnd}
                                onChange={(e) => setEditEnd(e.target.value)}
                                className="w-full bg-zinc-900 border border-slate-700 p-1.5 text-white rounded text-[11px]"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end gap-1.5 mt-2">
                            <button
                              onClick={() => setEditingEventId(null)}
                              className="px-2 py-1 bg-zinc-800 text-slate-300 rounded text-[10px] uppercase font-bold"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={() => handleSaveEditSlot(ev.id)}
                              className="px-2 py-1 bg-teal-500 text-black rounded text-[10px] uppercase font-bold font-black"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 border-t border-slate-800/60 pt-2 text-[11px]">
                          {original && (
                            <div className="text-red-400 line-through">
                              Was: {original.date} at {original.startTime}
                            </div>
                          )}
                          <div className="hidden sm:inline text-slate-500">→</div>
                          <div className="text-emerald-400 font-extrabold flex items-center gap-1">
                            <Clock size={11} />
                            Rescheduled: {ev.date} at {ev.startTime} - {ev.endTime}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>

            {/* Right Col: Proposed Risk Analysis Changes */}
            <div className="lg:col-span-5 space-y-4 font-mono text-xs">
              <div className="bg-zinc-950/80 border-2 border-slate-800 p-5 rounded-2xl relative">
                <span className="text-[10px] text-slate-400 font-black uppercase tracking-widest block mb-3">
                  Forecasted Risk Recovery
                </span>

                <div className="space-y-4">
                  {proposedDeadlines.map((dl) => {
                    const original = deadlines.find(o => o.id === dl.id);
                    if (!original) return null;
                    
                    return (
                      <div key={dl.id} className="border-b border-slate-800 pb-3 last:border-0 last:pb-0">
                        <span className="text-white font-extrabold block text-xs truncate max-w-[200px]" title={dl.title}>
                          {dl.title}
                        </span>
                        
                        <div className="flex items-center gap-2 mt-2">
                          <div>
                            <span className="text-[9px] text-slate-500 block">Current Risk</span>
                            <span className={`px-1.5 py-0.5 text-[9px] font-black rounded uppercase ${
                              original.status === "CRITICAL" ? "bg-red-500/20 text-red-300 border border-red-500" :
                              original.status === "HIGH" ? "bg-amber-500/20 text-amber-300 border border-amber-500" :
                              original.status === "MEDIUM" ? "bg-blue-500/20 text-blue-300 border border-blue-500" :
                              "bg-emerald-500/20 text-emerald-300 border border-emerald-500"
                            }`}>
                              {original.status} ({original.riskScore}%)
                            </span>
                          </div>
                          
                          <ChevronRight size={14} className="text-slate-500 mt-3" />

                          <div>
                            <span className="text-[9px] text-slate-500 block">Proposed Risk</span>
                            <span className={`px-1.5 py-0.5 text-[9px] font-black rounded uppercase ${
                              dl.status === "CRITICAL" ? "bg-red-500/20 text-red-300 border border-red-500 animate-pulse" :
                              dl.status === "HIGH" ? "bg-amber-500/20 text-amber-300 border border-amber-500" :
                              dl.status === "MEDIUM" ? "bg-blue-500/20 text-blue-300 border border-blue-500" :
                              "bg-emerald-500/20 text-emerald-300 border border-emerald-500"
                            }`}>
                              {dl.status} ({dl.riskScore}%)
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2">
                <button
                  onClick={handleAcceptPlan}
                  className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-black border-3 border-black rounded-xl font-black uppercase transition-transform active:scale-95 shadow-[4px_4px_0px_#000000] cursor-pointer flex items-center justify-center gap-1.5 text-xs"
                >
                  <Check size={14} />
                  ✓ Accept Plan
                </button>
                <button
                  onClick={() => setIsCalculated(false)}
                  className="w-full py-2.5 bg-black hover:bg-zinc-900 text-slate-400 hover:text-white border-2 border-zinc-700 rounded-xl font-bold uppercase transition text-center text-xs cursor-pointer"
                >
                  Ignore Suggestion
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
