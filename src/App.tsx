import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  ShieldCheck, Flame, TrendingUp, Award, AlertTriangle, Plus, Trash2, CheckCircle2, 
  Circle, Sparkles, Calendar, MessageSquare, Award as TrophyIcon, User, ChevronRight, Play, RefreshCw,
  Loader2, LogOut
} from "lucide-react";

import { Deadline, CalendarEvent, Gamification } from "./types";
import { TimelineTimeMachine } from "./components/TimelineTimeMachine";
import { RescueModePanel } from "./components/RescueModePanel";
import { AddDeadline } from "./components/AddDeadline";
import { FutureSelfSimulator } from "./components/FutureSelfSimulator";
import { CalendarView } from "./components/CalendarView";
import { calculateRiskScore } from "./lib/utils";
import { AutoRescheduleSection } from "./components/AutoRescheduleSection";

import { auth } from "./lib/firebase";
import { onAuthStateChanged, signOut, User as FirebaseUser } from "firebase/auth";
import { AuthScreen } from "./components/AuthScreen";
import { 
  getUserDeadlines, 
  getUserEvents, 
  getUserGamification, 
  addDeadline, 
  updateDeadline, 
  deleteDeadline, 
  setAllUserEvents, 
  updateUserGamification,
  addEvent,
  updateEvent,
  deleteEvent,
  wipeAllUserData
} from "./lib/db";

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // App layouts / state: Today, Deadlines, Calendar, Profile
  const [activeTab, setActiveTab] = useState<"today" | "deadlines" | "calendar" | "profile">("today");
  const [deadlines, setDeadlines] = useState<Deadline[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [gamification, setGamification] = useState<Gamification | null>(null);
  const [selectedDeadlineId, setSelectedDeadlineId] = useState<string>("");
  const [dbLoading, setDbLoading] = useState(false);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>("2026-06-23");

  // Accountability advice speech state
  const [twinSpeech, setTwinSpeech] = useState<string>(
    "Let's put away the distractions for just a bit, take a deep breath, and do the next simple step now. We both know how much this actually matters."
  );
  const [isSpeechLoading, setIsSpeechLoading] = useState(false);
  const [twinSpeechCache, setTwinSpeechCache] = useState<Record<string, string>>({});

  // 1. Listen for Auth State
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // 2. Fetch User Data once Authenticated
  useEffect(() => {
    if (!user) return;

    async function loadUserData() {
      setDbLoading(true);
      try {
        const [loadedDeadlines, loadedEvents, loadedGamification] = await Promise.all([
          getUserDeadlines(user!.uid),
          getUserEvents(user!.uid),
          getUserGamification(user!.uid)
        ]);

        setDeadlines(loadedDeadlines);
        setEvents(loadedEvents);
        setGamification(loadedGamification);

        if (loadedDeadlines.length > 0) {
          setSelectedDeadlineId(loadedDeadlines[0].id);
        }
      } catch (err) {
        console.error("Error loading user data:", err);
      } finally {
        setDbLoading(false);
      }
    }

    loadUserData();
  }, [user]);

  // Recalculate global metrics dynamically
  const activeDeadlines = deadlines.filter(d => d.status !== "SAFE");
  const averageRisk = activeDeadlines.length > 0
    ? Math.round(activeDeadlines.reduce((sum, d) => sum + d.riskScore, 0) / activeDeadlines.length)
    : 0;
  
  const successProbability = activeDeadlines.length > 0 ? Math.max(8, 100 - averageRisk) : 100;
  const selectedDeadline = deadlines.find(d => d.id === selectedDeadlineId) || deadlines[0];

  // Calculate genuine user metrics dynamically from local deadlines state (which is securely fetched from Firestore) and calendar events
  const deadlinesCompleted = deadlines.filter(d => {
    const stList = d.subtasks || [];
    return stList.length > 0 && stList.every(st => st.completed);
  }).length;
  
  const calendarTasksFinished = events.filter(ev => ev.completed).length;
  const tasksFinished = deadlines.reduce((acc, d) => {
    const stList = d.subtasks || [];
    return acc + stList.filter(st => st.completed).length;
  }, 0) + calendarTasksFinished;
 
  // Calculate current month's completions
  const currentYearMonth = new Date().toISOString().slice(0, 7); // e.g. "2026-06"
  const completedThisMonth = deadlines.reduce((acc, d) => {
    const stList = d.subtasks || [];
    return acc + stList.filter(st => st.completed && st.completedAt && st.completedAt.startsWith(currentYearMonth)).length;
  }, 0) + events.filter(ev => ev.completed && ev.completedAt && ev.completedAt.startsWith(currentYearMonth)).length;

  // Calculate streak from consecutive days with completed work
  const completionDatesSet = new Set<string>();
  deadlines.forEach(d => {
    const stList = d.subtasks || [];
    stList.forEach(st => {
      if (st && st.completed && st.completedAt) {
        completionDatesSet.add(st.completedAt);
      }
    });
  });
  events.forEach(ev => {
    if (ev.completed && ev.completedAt) {
      completionDatesSet.add(ev.completedAt);
    }
  });

  const getLocalDateString = (offsetDays: number = 0) => {
    const d = new Date();
    d.setDate(d.getDate() - offsetDays);
    return d.toISOString().split("T")[0];
  };

  const todayStr = getLocalDateString(0);
  const yesterdayStr = getLocalDateString(1);

  let currentStreak = 0;
  // If the user has completed a target today or yesterday, they have an active streak
  if (completionDatesSet.has(todayStr) || completionDatesSet.has(yesterdayStr)) {
    let offset = completionDatesSet.has(todayStr) ? 0 : 1;
    while (true) {
      const checkDate = getLocalDateString(offset);
      if (completionDatesSet.has(checkDate)) {
        currentStreak++;
        offset++;
      } else {
        break;
      }
    }
  }

  // Fetch advice from Gemini API
  const triggerTwinAdvice = async (title: string, risk: number) => {
    const cacheKey = `${selectedDeadlineId}-${risk}`;
    if (twinSpeechCache[cacheKey]) {
      setTwinSpeech(twinSpeechCache[cacheKey]);
      return;
    }
    setIsSpeechLoading(true);
    try {
      const response = await fetch("/api/ai/accountability-twin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, riskScore: risk }),
      });
      const data = await response.json();
      if (data.message) {
        setTwinSpeech(data.message);
        setTwinSpeechCache(prev => ({ ...prev, [cacheKey]: data.message }));
      }
    } catch (err) {
      console.error("Twin advice fetch failed:", err);
      setTwinSpeech("You've got this. Take it one step at a time, pick the first small task, and let's get it done today.");
    } finally {
      setIsSpeechLoading(false);
    }
  };

  // Run automatically when target changes
  useEffect(() => {
    if (selectedDeadline) {
      triggerTwinAdvice(selectedDeadline.title, selectedDeadline.riskScore);
    }
  }, [selectedDeadlineId]);

  // Handle checking/unchecking a subtask
  const handleToggleSubtask = async (deadlineId: string, subtaskId: string) => {
    if (!user) return;

    const targetDl = deadlines.find(d => d.id === deadlineId);
    if (!targetDl) return;

    const nextSubtasks = targetDl.subtasks.map(st => {
      if (st.id === subtaskId) {
        const isNowCompleted = !st.completed;
        return { 
          ...st, 
          completed: isNowCompleted,
          completedAt: isNowCompleted ? new Date().toISOString().split("T")[0] : undefined
        };
      }
      return st;
    });

    // Dynamic real risk recalculation
    const { riskScore: calculatedRisk, status, reason: reasonText } = calculateRiskScore(targetDl.dueDate, nextSubtasks, events, deadlineId);

    const nextDeadlineData = {
      subtasks: nextSubtasks,
      riskScore: calculatedRisk,
      status,
      reason: reasonText
    };

    // Update in UI immediately
    setDeadlines(prev => prev.map(d => d.id === deadlineId ? { ...d, ...nextDeadlineData } : d));

    // Persist to database
    try {
      await updateDeadline(user.uid, deadlineId, nextDeadlineData);

      // Boost gamification
      if (gamification) {
        const nextGamification = {
          ...gamification,
          executionScore: Math.min(99, gamification.executionScore + 1),
          lifeMomentum: Math.min(98, gamification.lifeMomentum + 2)
        };
        setGamification(nextGamification);
        await updateUserGamification(user.uid, nextGamification);
      }
    } catch (err) {
      console.error("Error saving subtask toggle:", err);
    }
  };

  // Deleting a subtask within a deadline
  const handleDeleteSubtask = async (deadlineId: string, subtaskId: string) => {
    if (!user) return;
    const targetDl = deadlines.find(d => d.id === deadlineId);
    if (!targetDl) return;

    const nextSubtasks = (targetDl.subtasks || []).filter(st => st.id !== subtaskId);

    // Dynamic real risk recalculation
    const { riskScore: calculatedRisk, status, reason: reasonText } = calculateRiskScore(targetDl.dueDate, nextSubtasks, events, deadlineId);

    const nextDeadlineData = {
      subtasks: nextSubtasks,
      riskScore: calculatedRisk,
      status,
      reason: reasonText
    };

    // Update in UI immediately
    setDeadlines(prev => prev.map(d => d.id === deadlineId ? { ...d, ...nextDeadlineData } : d));

    // Persist to database
    try {
      await updateDeadline(user.uid, deadlineId, nextDeadlineData);
    } catch (err) {
      console.error("Error saving subtask deletion:", err);
    }
  };

  // Deleting a deadline
  const handleDeleteDeadline = async (id: string) => {
    if (!user) return;
    try {
      await deleteDeadline(user.uid, id);
      const remaining = deadlines.filter(d => d.id !== id);
      setDeadlines(remaining);
      if (selectedDeadlineId === id && remaining.length > 0) {
        setSelectedDeadlineId(remaining[0].id);
      }
    } catch (err) {
      console.error("Error deleting deadline:", err);
    }
  };

  // Adding an AI planned deadline
  const handleAddDeadline = async (newDeadline: Deadline) => {
    if (!user) return;
    try {
      // Save to DB (returns generated Firestore ID)
      const { id, ...deadlinePayload } = newDeadline;
      const docId = await addDeadline(user.uid, deadlinePayload);
      
      const savedDeadline = { ...newDeadline, id: docId };
      setDeadlines([savedDeadline, ...deadlines]);
      setSelectedDeadlineId(docId);
      setActiveTab("today");

      if (gamification) {
        const nextGamification = {
          ...gamification,
          executionScore: Math.max(45, gamification.executionScore - 4)
        };
        setGamification(nextGamification);
        await updateUserGamification(user.uid, nextGamification);
      }
    } catch (err) {
      console.error("Error adding deadline:", err);
    }
  };

  // Add custom calendar event
  const handleAddEvent = async (newEvent: Omit<CalendarEvent, "id">) => {
    if (!user) return;
    try {
      const docId = await addEvent(user.uid, newEvent);
      setEvents(prev => [...prev, { ...newEvent, id: docId }]);
    } catch (err) {
      console.error("Error adding event:", err);
    }
  };

  // Delete calendar event
  const handleDeleteEvent = async (id: string) => {
    if (!user) return;
    try {
      await deleteEvent(user.uid, id);
      setEvents(prev => prev.filter(e => e.id !== id));
    } catch (err) {
      console.error("Error deleting event:", err);
    }
  };

  // Update calendar event details or completion status
  const handleUpdateEvent = async (id: string, updates: Partial<CalendarEvent>) => {
    if (!user) return;
    try {
      await updateEvent(user.uid, id, updates);
      setEvents(prev => prev.map(e => e.id === id ? { ...e, ...updates } : e));
    } catch (err) {
      console.error("Error updating event:", err);
      throw err;
    }
  };

  // Trigger Rescue Mode Solution
  const handleRescueComplete = async (recoveredHours: number, updatedEvents: CalendarEvent[]) => {
    if (!user) return;
    try {
      // Map and replace calendar events
      setEvents(updatedEvents);
      await setAllUserEvents(user.uid, updatedEvents);

      // Map and transition deadlines to safe
      const rescuedDeadlines = deadlines.map(d => {
        if (d.status === "CRITICAL" || d.status === "HIGH") {
          return {
            ...d,
            riskScore: Math.max(10, Math.round(d.riskScore * 0.3)),
            status: "SAFE" as const,
            reason: "Rescue plan active! Cleared non-essential hours to construct safe work slots.",
          };
        }
        return d;
      });

      setDeadlines(rescuedDeadlines);
      // Update each in DB
      for (const dl of rescuedDeadlines) {
        await updateDeadline(user.uid, dl.id, {
          riskScore: dl.riskScore,
          status: dl.status,
          reason: dl.reason
        });
      }

      // Save improved gamification scores
      if (gamification) {
        const nextGamification = {
          ...gamification,
          executionScore: Math.min(100, gamification.executionScore + 15),
          lifeMomentum: Math.min(100, gamification.lifeMomentum + 10),
          streak: gamification.streak + 1,
          rank: "Legend" as const
        };
        setGamification(nextGamification);
        await updateUserGamification(user.uid, nextGamification);
      }

      setActiveTab("today");
    } catch (err) {
      console.error("Error completing rescue mode:", err);
    }
  };

  const [isConfirmingWipe, setIsConfirmingWipe] = useState(false);

  const handleWipeData = async () => {
    if (!user) return;
    setDbLoading(true);
    try {
      await wipeAllUserData(user.uid);
      setDeadlines([]);
      setEvents([]);
      const loadedGamification = await getUserGamification(user.uid);
      setGamification(loadedGamification);
      setSelectedDeadlineId("");
      setIsConfirmingWipe(false);
    } catch (err) {
      console.error("Error resetting data:", err);
    } finally {
      setDbLoading(false);
    }
  };

  // Auth Spinner state
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center">
        <Loader2 className="animate-spin text-blue-500" size={36} />
      </div>
    );
  }

  // Not Logged In
  if (!user) {
    return <AuthScreen />;
  }

  // DB Seeding/Loading Spinner state
  if (dbLoading || !gamification) {
    return (
      <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center gap-3">
        <Loader2 className="animate-spin text-blue-500" size={32} />
        <span className="text-xs text-slate-500 font-mono">Syncing Secure Database...</span>
      </div>
    );
  }

  const userInitial = user.email ? user.email.slice(0, 1).toUpperCase() : "U";

  return (
    <div className="min-h-screen bg-[#0c0c0e] text-slate-100 font-sans flex flex-col justify-between bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-zinc-900 via-[#0c0c0e] to-black">
      
      {/* Neo-Brutalist Game Console Header */}
      <header className="border-b-4 border-black bg-gradient-to-r from-[#121215] to-[#1e1e24] sticky top-0 z-[100] shadow-[0_4px_0px_rgba(0,0,0,1)]">
        <div className="max-w-7xl mx-auto px-6 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500 text-black border-3 border-black flex items-center justify-center font-black text-xl shadow-[3px_3px_0px_#000000] rotate-[-3deg]">
              🚀
            </div>
            <div>
              <span className="font-extrabold text-lg tracking-tight font-display text-white uppercase italic text-shadow-sm">DEADLINE ARENA</span>
              <span className="text-[9px] text-[#FF5500] font-black block font-mono uppercase tracking-widest">MANAGE TIME</span>
            </div>
          </div>

          {/* User Stat center inside Header */}
          <div className="flex items-center gap-4">
            <div className="hidden md:flex items-center gap-4 font-mono">
              <div className="bg-black border-2 border-zinc-800 rounded-xl py-1.5 px-3 shadow-[2px_2px_0px_#000000]">
                <span className="text-[#FF5500] text-[9.5px] font-black uppercase tracking-wider block">STREAK</span>
                <span className="font-black text-sm text-amber-500">{currentStreak} day streak</span>
              </div>
              <div className="bg-black border-2 border-zinc-800 rounded-xl py-1.5 px-3 shadow-[2px_2px_0px_#000000]">
                <span className="text-emerald-400 text-[9.5px] font-black uppercase tracking-wider block">TASKS FINISHED</span>
                <span className="font-black text-sm text-emerald-400">
                  {tasksFinished} completed
                </span>
              </div>
            </div>
            
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-amber-500 text-black border-2 border-black flex items-center justify-center font-black shadow-[2px_2px_0px_#000000] text-sm uppercase">
                {userInitial}
              </div>

              {isConfirmingWipe ? (
                <div className="flex items-center gap-1.5 bg-black border-2 border-red-500 rounded-xl px-2.5 py-1.5 shadow-[3px_3px_0px_rgba(0,0,0,1)]">
                  <span className="text-[10px] text-red-500 font-extrabold font-mono uppercase tracking-wider">WIPE?</span>
                  <button
                    onClick={handleWipeData}
                    className="px-2 py-0.5 bg-red-650 text-white text-[10px] font-bold rounded border border-black transition cursor-pointer"
                  >
                    CONFIRM
                  </button>
                  <button
                    onClick={() => setIsConfirmingWipe(false)}
                    className="px-2 py-0.5 bg-zinc-800 text-slate-300 text-[10px] font-bold rounded border border-black transition cursor-pointer"
                  >
                    BACK
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setIsConfirmingWipe(true)}
                  className="p-2 bg-zinc-900 hover:bg-red-550/10 text-slate-400 hover:text-red-500 rounded-xl border-2 border-slate-800 hover:border-red-550 transition cursor-pointer text-xs flex items-center gap-1 shadow-[2px_2px_0px_#000000]"
                  title="Wipe database objectives and start over"
                >
                  <Trash2 size={13} />
                  <span className="hidden sm:inline text-[10px] font-mono font-black uppercase tracking-wider">Reset</span>
                </button>
              )}

              <button
                onClick={() => signOut(auth)}
                className="p-2 bg-zinc-900 text-slate-400 hover:text-amber-500 rounded-xl border-2 border-slate-800 hover:border-amber-500 transition cursor-pointer shadow-[2px_2px_0px_#000000]"
                title="Disconnect pilot ID"
              >
                <LogOut size={14} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Grid Render Context */}
      <main className="flex-grow max-w-7xl w-full mx-auto px-6 py-8">
              <AnimatePresence mode="wait">
          {activeTab === "today" && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="space-y-8"
            >
              {/* Gamified Lobby Banner */}
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                  <span className="text-[10px] font-black text-amber-500 uppercase tracking-widest font-mono">
                    🕹️ Ready to work?
                  </span>
                  <h2 className="text-3.5xl font-black font-display tracking-tight text-white mt-1 uppercase italic text-shadow-sm">
                    ⚔️ Dashboard
                  </h2>
                </div>

                <div className="flex items-center gap-2 bg-black border-3 border-black py-2 px-5 rounded-full shadow-[4px_4px_0px_#000000]">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-xs font-black text-slate-300 font-mono uppercase tracking-wider">
                    Active
                  </span>
                </div>
              </div>

              {/* Auto Reschedule Section & Schedule Recovery Controls */}
              {user && (
                <AutoRescheduleSection
                  deadlines={deadlines}
                  events={events}
                  userId={user.uid}
                  onUpdateEvents={(evs) => setEvents(evs)}
                  onUpdateDeadlines={(dls) => setDeadlines(dls)}
                  selectedDate={selectedCalendarDate}
                />
              )}

              {/* Lobby Micro-Metrics (Combat Blocks instead of SaaS widgets) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 font-mono">
                <div className="card-brutal-dark p-5 flex items-center justify-between border-3 border-black bg-gradient-to-br from-[#121215] to-[#1e1e25] shadow-[5px_5px_0px_#000000]">
                  <div className="space-y-1">
                    <span className="text-[10px] text-orange-400 font-black uppercase tracking-widest">Active Streak</span>
                    <div className="text-2xl font-black text-white italic tracking-tight">{currentStreak} DAYS</div>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-orange-500 text-black border-3 border-black flex items-center justify-center font-bold text-2xl shadow-[2px_2px_0px_#005500]">
                    🔥
                  </div>
                </div>

                <div className="card-brutal-dark p-5 flex items-center justify-between border-3 border-black bg-gradient-to-br from-[#121215] to-[#1e1e25] shadow-[5px_5px_0px_#000000]">
                  <div className="space-y-1">
                    <span className="text-[10px] text-purple-400 font-black uppercase tracking-widest">completed tasks</span>
                    <div className="text-2xl font-black text-white italic tracking-tight">{tasksFinished} DONE</div>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-purple-500 text-black border-3 border-black flex items-center justify-center font-bold text-2xl shadow-[2px_2px_0px_#000000]">
                    🏆
                  </div>
                </div>

                <div className="card-brutal-dark p-5 flex items-center justify-between border-3 border-black bg-gradient-to-br from-[#121215] to-[#1e1e25] shadow-[5px_5px_0px_#000000]">
                  <div className="space-y-1">
                    <span className="text-[10px] text-teal-400 font-black uppercase tracking-widest">time buffer</span>
                    <div className="text-2xl font-black text-teal-400 italic tracking-tight">{gamification?.lifeMomentum ?? 10}% BUFFER</div>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-teal-400 text-black border-3 border-black flex items-center justify-center font-bold text-2xl shadow-[2px_2px_0px_#000000]">
                    ⚡
                  </div>
                </div>
              </div>

              {/* TWO LARGE ACTION PANELS: Quest Log Box (Complete Tasks) & Mission Cohorts (Quick select) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                
                {/* 1. Unified Quest Log Panel (Complete Tasks) */}
                <div className="lg:col-span-7 bg-[#121215] card-brutal-dark border-4 border-black p-6 md:p-8 relative overflow-hidden bg-gradient-to-br from-[#121215] to-[#1a1a20] shadow-[8px_8px_0px_#000000]">
                  <div className="flex justify-between items-center border-b-3 border-black pb-4 mb-6">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-widest text-[#FF5500] font-mono">
                        TASKS DUE
                      </span>
                      <h3 className="text-2xl font-black font-display tracking-tight text-white uppercase italic mt-0.5">
                        ⚔️ COMPLETE TASKS
                      </h3>
                    </div>
                  </div>

                  {deadlines.length === 0 ? (
                    <div className="p-8 text-center bg-black border-2 border-dashed border-zinc-800 rounded-2xl font-mono text-slate-500">
                      No tasks configured. Go to the <strong className="text-amber-500">🗺️ VIEW PLAN</strong> tab to generate an action plan.
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      {deadlines.every(d => (d.subtasks || []).length === 0) ? (
                        <div className="p-8 text-center bg-black border-2 border-zinc-800 rounded-xl font-mono text-slate-500">
                          Add some tasks inside your plans.
                        </div>
                      ) : (
                        deadlines.map((dl) => {
                          const steps = dl.subtasks || [];
                          if (steps.length === 0) return null;
                          return (
                            <div key={dl.id} className="space-y-2.5 border-b-2 border-black/40 pb-4 last:border-0 last:pb-0">
                              <span className="text-[10px] font-black uppercase font-mono tracking-widest text-[#FF5500] bg-black border border-orange-500/30 px-2.5 py-0.5 rounded-full shadow-[1px_1px_0px_rgba(0,0,0,0.5)]">
                                {dl.title}
                              </span>
                              
                              <div className="space-y-2">
                                {steps.map((st) => (
                                  <div
                                    key={st.id}
                                    onClick={() => handleToggleSubtask(dl.id, st.id)}
                                    className="flex items-center justify-between gap-4 p-4 rounded-xl bg-black border-2 border-zinc-800 hover:border-amber-500 transition cursor-pointer select-none shadow-[3px_3px_0px_rgba(0,0,0,0.4)] hover:translate-y-[-1px] active:translate-y-[1px]"
                                  >
                                    <div className="flex items-center gap-3">
                                      {st.completed ? (
                                        <div className="w-5 h-5 rounded-md bg-emerald-500 border border-black flex items-center justify-center shrink-0">
                                          <CheckCircle2 size={13} className="text-black stroke-[3]" />
                                        </div>
                                      ) : (
                                        <div className="w-5 h-5 rounded-md bg-zinc-900 border-2 border-zinc-700 hover:border-amber-500 transition shrink-0" />
                                      )}
                                      <span className={`text-xs font-mono font-bold leading-normal ${st.completed ? "text-slate-550 line-through" : "text-slate-200"}`}>
                                        {st.title}
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-2 font-mono text-[10px] text-[#FF5500] shrink-0 font-bold bg-[#141416] border border-zinc-800 px-2 py-0.5 rounded">
                                      <span>⚡ {st.estimatedMinutes}m</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* 2. Active Goals Inventory */}
                <div className="lg:col-span-5 space-y-6">
                  <div className="bg-[#121215] card-brutal-dark border-4 border-black p-6 relative overflow-hidden bg-gradient-to-br from-[#121215] to-[#1c1c22] shadow-[7px_7px_0px_#000000]">
                    <div className="flex justify-between items-center border-b-2 border-black pb-3 mb-4">
                      <span className="text-[10px] font-black uppercase tracking-widest text-[#FF5500] font-mono">
                        Deadlines list
                      </span>
                      <span className="text-[10px] bg-black border border-zinc-800 px-3 py-1 rounded-full font-mono font-bold text-slate-400">
                        {deadlines.length} ACTIVE
                      </span>
                    </div>

                    <h4 className="text-xl font-black font-display text-white uppercase italic">
                      ⚔️ ACTIVE DEADLINES
                    </h4>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed mb-4">
                      Click any deadline below to view its plan, risk levels, and suggested next steps.
                    </p>

                    <div className="space-y-3.5">
                      {deadlines.length === 0 ? (
                        <div className="p-6 text-center text-slate-500 text-xs bg-black border-2 border-dashed border-zinc-850 rounded-xl font-mono">
                          No deadlines added yet. Go to the View Plan tab to get started.
                        </div>
                      ) : (
                        deadlines.map((dl) => (
                          <div
                            key={dl.id}
                            onClick={() => {
                              setSelectedDeadlineId(dl.id);
                              setActiveTab("deadlines");
                            }}
                            className={`p-4 rounded-xl border-3 border-black flex items-center justify-between gap-3 cursor-pointer select-none transition shadow-[4px_4px_0px_#000000] hover:translate-y-[-2px] active:translate-y-[1px] ${
                              selectedDeadlineId === dl.id 
                                ? "bg-amber-500 text-black font-black" 
                                : "bg-black text-slate-100 font-bold"
                            }`}
                          >
                            <div className="space-y-0.5">
                              <span className={`text-[9px] uppercase tracking-wider font-mono font-extrabold ${selectedDeadlineId === dl.id ? "text-slate-900" : "text-amber-500"}`}>
                                {dl.category}
                              </span>
                              <div className="text-xs font-display uppercase italic tracking-wide">{dl.title}</div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className={`text-[10px] font-mono border px-2 py-0.5 rounded font-black ${
                                selectedDeadlineId === dl.id 
                                  ? "bg-black text-[#FF5500] border-black" 
                                  : "bg-zinc-900 text-amber-500 border-zinc-850"
                              }`}>
                                {dl.riskScore}% RISK
                              </span>
                              <span className="text-xs">→</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

              </div>
            </motion.div>
          )}

          {activeTab === "deadlines" && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="space-y-8"
            >
              {/* Creator Form (Pillar: Add Deadline) */}
              <div className="space-y-4">
                <div className="flex justify-between items-center border-b-2 border-zinc-800 pb-3">
                  <div>
                    <span className="text-[11px] font-black uppercase text-[#FF5500] font-mono tracking-widest">Add Deadline</span>
                    <h2 className="text-2.5xl font-black font-display text-white mt-1 uppercase italic">🗺️ CREATE PLAN</h2>
                  </div>
                </div>
                <AddDeadline onAddDeadline={handleAddDeadline} calendarHours={7} />
              </div>

              {/* Columns for interactive Planning & tactics (Pillar: View Plan) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start pt-4">
                
                {/* Left side: Goal outline selector */}
                <div className="lg:col-span-5 space-y-5">
                  <div className="flex justify-between items-center">
                    <h3 className="text-lg font-black text-white tracking-tight flex items-center gap-2 font-display uppercase italic">
                      🎯 Active Plans
                    </h3>
                  </div>

                  {deadlines.length === 0 ? (
                    <div className="p-10 text-center text-slate-500 text-xs bg-black border-2 border-zinc-850 rounded-2xl font-mono">
                      No active plans yet. Create an action plan above to start.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {deadlines.map((dl) => (
                        <div
                          key={dl.id}
                          onClick={() => setSelectedDeadlineId(dl.id)}
                          className={`bg-zinc-900 border-3 border-black p-5 rounded-2xl relative overflow-hidden transition-all shadow-[4px_4px_0px_#000000] cursor-pointer ${
                            selectedDeadlineId === dl.id ? "ring-2 ring-amber-500" : ""
                          }`}
                        >
                          <div className="flex items-center justify-between mb-3 border-b-2 border-black pb-2">
                            <span className="text-[9px] text-[#FF5500] font-black uppercase tracking-widest font-mono">
                              {dl.category}
                            </span>

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteDeadline(dl.id);
                              }}
                              className="p-1 hover:bg-red-500/10 rounded text-slate-500 hover:text-red-500 transition cursor-pointer"
                              title="Delete Deadline"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>

                          <h4 className="text-sm font-black text-white font-display uppercase italic">{dl.title}</h4>
                          <p className="text-xs text-slate-400 mt-1 max-w-xl font-sans leading-relaxed">
                            {dl.reason}
                          </p>

                          <div className="flex items-center justify-between mt-3.5 pt-2.5 border-t-2 border-black/45">
                            <div className="font-mono text-[10px] text-slate-500 font-extrabold uppercase">
                              Risk Index
                            </div>
                            <span className={`text-[10px] font-black font-mono uppercase px-2.5 py-0.5 rounded border-2 border-black ${
                              dl.status === "CRITICAL" ? "bg-red-500 text-black" : "bg-emerald-500 text-black"
                            }`}>
                              {dl.riskScore}% {dl.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Aesthetic Timeline Comparative mechanism */}
                  <TimelineTimeMachine deadlines={deadlines} events={events} />
                </div>

                {/* Right side: Selected target checklist & AI Twin speech advisor */}
                <div className="lg:col-span-7 space-y-6">
                  {selectedDeadline ? (
                    <div className="space-y-6">
                      
                      {/* Task Checklist Panel */}
                      <div className="bg-[#121215] card-brutal-dark border-4 border-black p-6 md:p-8 rounded-2xl shadow-[6px_6px_0px_#000000]">
                        <div className="flex justify-between items-center mb-5 border-b-3 border-black pb-3">
                          <div>
                            <span className="text-[9px] font-black uppercase tracking-widest text-amber-500 font-mono">
                              Milestones
                            </span>
                            <h4 className="text-lg font-black text-white font-display uppercase italic mt-1 font-sans">
                              🎯 {selectedDeadline.title}
                            </h4>
                          </div>

                          <span className="text-[10px] font-black bg-black border border-zinc-800 px-3 py-1 text-[#FF5500] font-mono uppercase tracking-wider rounded">
                            {(selectedDeadline.subtasks || []).filter(s => s.completed).length}/{(selectedDeadline.subtasks || []).length} DONE
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          {(selectedDeadline.subtasks || []).map((st) => (
                            <div
                              key={st.id}
                              onClick={() => handleToggleSubtask(selectedDeadline.id, st.id)}
                              className="flex items-center justify-between gap-4 p-4 rounded-xl bg-black border-2 border-zinc-800 hover:border-amber-500 transition cursor-pointer select-none shadow-[2px_2px_0px_rgba(0,0,0,0.3)]"
                            >
                              <div className="flex items-center gap-3">
                                {st.completed ? (
                                  <div className="w-5 h-5 rounded bg-emerald-500 border border-black flex items-center justify-center shrink-0">
                                    <CheckCircle2 size={13} className="text-black stroke-[3]" />
                                  </div>
                                ) : (
                                  <div className="w-5 h-5 rounded bg-zinc-900 border-2 border-zinc-700 hover:border-amber-500 transition shrink-0" />
                                )}
                                <span className={`text-xs font-mono font-bold ${st.completed ? "text-slate-500 line-through" : "text-slate-202"}`}>
                                  {st.title}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[10px] text-amber-500 font-mono font-bold bg-[#141416] border border-zinc-800 px-2 py-0.5 rounded">
                                  {st.estimatedMinutes}m est
                                </span>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteSubtask(selectedDeadline.id, st.id);
                                  }}
                                  className="p-1 hover:bg-red-500/10 rounded text-slate-500 hover:text-red-500 transition cursor-pointer"
                                  title="Delete task step"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Future Comparison Simulation panel */}
                      <FutureSelfSimulator selectedDeadline={selectedDeadline} />

                      {/* virtual coach advisor Bubble */}
                      <div className="bg-[#121215] card-brutal-dark border-4 border-black p-6 md:p-8 rounded-2xl relative overflow-hidden bg-gradient-to-br from-[#121215] to-[#1e1e24] shadow-[6px_6px_0px_#000000]">
                        <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-black">
                          <div className="flex items-center gap-2">
                            <MessageSquare className="text-[#FF5500]" size={16} />
                            <h4 className="text-xs font-black text-white uppercase tracking-widest font-mono">Suggested action</h4>
                          </div>
                          
                          <button
                            onClick={() => triggerTwinAdvice(selectedDeadline.title, selectedDeadline.riskScore)}
                            disabled={isSpeechLoading}
                            className="text-[10.5px] text-amber-500 hover:text-white flex items-center gap-1 cursor-pointer disabled:opacity-50 font-black tracking-widest uppercase font-mono"
                          >
                            <RefreshCw size={11} className={isSpeechLoading ? "animate-spin" : ""} />
                            Refresh
                          </button>
                        </div>

                        <div className="flex gap-4 items-start">
                          <div className="w-10 h-10 rounded-2xl bg-amber-500 text-black border-3 border-black shrink-0 flex items-center justify-center font-black text-lg shadow-[2px_2px_0px_rgba(0,0,0,1)]">
                            💡
                          </div>
                          <div className="p-4 rounded-2xl bg-black border-2 border-zinc-800 relative flex-grow shadow-[3px_3px_0px_rgba(0,0,0,0.5)]">
                            {isSpeechLoading ? (
                              <div className="flex items-center gap-2 py-1 text-xs text-slate-500 font-mono font-bold uppercase">
                                <Loader2 size={11} className="animate-spin text-amber-500" /> PREPARING ADVICE...
                              </div>
                            ) : (
                              <p className="text-xs text-slate-300 leading-relaxed italic font-mono font-bold">
                                &ldquo;{twinSpeech}&rdquo;
                              </p>
                            )}
                            <span className="text-[10px] text-amber-450 font-mono block text-right mt-2 font-black uppercase tracking-wider">
                              — COACH
                            </span>
                          </div>
                        </div>
                      </div>

                    </div>
                  ) : (
                    <div className="p-10 text-center text-slate-400 text-xs bg-[#121215] card-brutal-dark border-4 border-black font-mono shadow-[5px_5px_0px_#000000]">
                      Create a plan to see suggested tasks.
                    </div>
                  )}

                </div>

              </div>
            </motion.div>
          )}

          {activeTab === "calendar" && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="space-y-8"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                
                {/* Main Interactive Calendar schedule */}
                <div className="lg:col-span-12 xl:col-span-7">
                  <CalendarView 
                    events={events} 
                    deadlines={deadlines}
                    onAddEvent={handleAddEvent}
                    onDeleteEvent={handleDeleteEvent}
                    onUpdateEvent={handleUpdateEvent}
                    selectedDate={selectedCalendarDate}
                    onDateSelect={setSelectedCalendarDate}
                  />
                </div>

                {/* Schedule Rescue block */}
                <div className="lg:col-span-12 xl:col-span-5 space-y-6">
                  <div className="border-3 border-black bg-[#121215] p-5 rounded-3xl shadow-[5px_5px_0px_#000000]">
                    <span className="text-[10px] bg-[#FF5500] text-black font-extrabold px-2.5 py-0.5 rounded border border-black uppercase font-mono tracking-wider">
                      Calendar Events
                    </span>
                    <h3 className="text-lg font-black text-white font-display uppercase italic tracking-tight mt-2 flex items-center gap-1.5">
                      📅 CUSTOM EVENTS
                    </h3>
                    <p className="text-xs text-slate-400 mt-1.5 leading-relaxed font-sans">
                      Keep custom events or meetings separate from your core deadlines. Trace events manually using the calendar.
                    </p>
                  </div>

                  <RescueModePanel 
                    deadlines={deadlines}
                    events={events}
                    selectedDate={selectedCalendarDate}
                    onRescueComplete={handleRescueComplete}
                  />
                </div>

              </div>
            </motion.div>
          )}

          {activeTab === "profile" && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="space-y-8"
            >
              
              {/* User overview heading card */}
              <div className="bg-[#121215] card-brutal-dark border-4 border-black p-8 relative overflow-hidden bg-gradient-to-br from-[#121215] to-[#1e1e24] shadow-[8px_8px_0px_#000000]">
                <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/5 blur-[80px] rounded-full" />
                
                <div className="flex flex-col md:flex-row items-center gap-6 relative z-10 text-center md:text-left">
                  <div className="w-20 h-20 rounded-3xl bg-amber-500 text-black border-4 border-black flex items-center justify-center font-black text-3xl shadow-[4px_4px_0px_#000000]">
                    {userInitial}
                  </div>
                  <div>
                    <span className="text-[10px] font-black bg-black border border-zinc-800 px-3 py-1 text-amber-500 uppercase font-mono rounded-full">
                      🛰️ PROFILE STARTED
                    </span>
                    <h3 className="text-2.5xl font-black tracking-tight text-white mt-2.5 font-display uppercase italic font-sans">
                      {user.email || "Active User"}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1.5 font-sans leading-relaxed">
                      Keep track of your total completed milestones and stats.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 mt-8 pt-6 border-t-3 border-black font-mono">
                  <div className="bg-black border-2 border-zinc-850 rounded-2xl p-4 shadow-[4px_4px_0px_#000000] flex flex-col justify-between min-h-[110px]">
                    <div>
                      <span className="text-[10px] text-slate-500 font-extrabold uppercase tracking-widest block">DEADLINES DONE</span>
                      <div className="text-2xl font-black text-slate-100 mt-1 italic font-display">
                        {deadlinesCompleted} DONE
                      </div>
                    </div>
                  </div>

                  <div className="bg-black border-2 border-zinc-850 rounded-2xl p-4 shadow-[4px_4px_0px_#000000] flex flex-col justify-between min-h-[110px]">
                    <div>
                      <span className="text-[10px] text-slate-500 font-extrabold uppercase tracking-widest block">TASKS DONE</span>
                      <div className="text-2xl font-black text-slate-100 mt-1 italic font-display">
                        {tasksFinished} DONE
                      </div>
                    </div>
                  </div>

                  <div className="bg-black border-2 border-zinc-850 rounded-2xl p-4 shadow-[4px_4px_0px_#000000] flex flex-col justify-between min-h-[110px]">
                    <div>
                      <span className="text-[10px] text-slate-500 font-extrabold uppercase tracking-widest block">ACTIVE STREAK</span>
                      <div className="text-2xl font-black text-amber-400 mt-1 italic flex items-center gap-1.5 font-display">
                        🔥 {currentStreak} DAYS
                      </div>
                    </div>
                  </div>

                  <div className="bg-black border-2 border-zinc-850 rounded-2xl p-4 shadow-[4px_4px_0px_#000000] flex flex-col justify-between min-h-[110px]">
                    <div>
                      <span className="text-[10px] text-slate-500 font-extrabold uppercase tracking-widest block">MOMENTUM</span>
                      <div className="text-2xl font-black text-teal-400 mt-1 italic font-display">
                        ⚡ {gamification?.lifeMomentum ?? 10}%
                      </div>
                    </div>
                  </div>
                </div>
              </div>

            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Playful, Brutalist Gamified Bottom Navigation Bar */}
      <nav className="border-t-4 border-black bg-gradient-to-r from-[#121215] to-[#1a1a20] sticky bottom-0 z-[100] shadow-[0_-4px_0px_rgba(0,0,0,1)]">
        <div className="max-w-md mx-auto px-6 py-3 flex justify-between items-center text-center">
          
          <button
            onClick={() => setActiveTab("today")}
            className={`flex flex-col items-center gap-1 focus:outline-none transition-transform cursor-pointer select-none active:scale-90 ${
              activeTab === "today" ? "text-amber-500 scale-105 font-black" : "text-slate-500 hover:text-slate-300 font-bold"
            }`}
          >
            <span className="text-xl">⚔️</span>
            <span className="text-[9.5px] font-extrabold tracking-wider uppercase mt-0.5 font-mono">COMPLETE TASKS</span>
          </button>

          <button
            onClick={() => setActiveTab("deadlines")}
            className={`flex flex-col items-center gap-1 focus:outline-none transition-transform cursor-pointer select-none active:scale-90 ${
              activeTab === "deadlines" ? "text-amber-500 scale-105 font-black" : "text-slate-500 hover:text-slate-300 font-bold"
            }`}
          >
            <span className="text-xl">🗺️</span>
            <span className="text-[9.5px] font-extrabold tracking-wider uppercase mt-0.5 font-mono">VIEW PLAN</span>
          </button>

          <button
            onClick={() => setActiveTab("calendar")}
            className={`flex flex-col items-center gap-1 focus:outline-none transition-transform cursor-pointer select-none active:scale-90 ${
              activeTab === "calendar" ? "text-amber-500 scale-105 font-black" : "text-slate-500 hover:text-slate-300 font-bold"
            }`}
          >
            <span className="text-xl">📅</span>
            <span className="text-[9.5px] font-extrabold tracking-wider uppercase mt-0.5 font-mono">CALENDAR</span>
          </button>

          <button
            onClick={() => setActiveTab("profile")}
            className={`flex flex-col items-center gap-1 focus:outline-none transition-transform cursor-pointer select-none active:scale-90 ${
              activeTab === "profile" ? "text-amber-500 scale-105 font-black" : "text-slate-500 hover:text-slate-300 font-bold"
            }`}
          >
            <span className="text-xl">📋</span>
            <span className="text-[9.5px] font-extrabold tracking-wider uppercase mt-0.5 font-mono">PROFILE</span>
          </button>

        </div>
      </nav>

    </div>
  );
}
