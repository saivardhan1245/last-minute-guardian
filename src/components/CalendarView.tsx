import React, { useState } from "react";
import { 
  Calendar, Clock, Plus, Trash2, Loader2, CheckCircle2, ChevronLeft, ChevronRight, X, Shield, AlertTriangle, Edit, Check
} from "lucide-react";
import { CalendarEvent, Deadline } from "../types";

interface CalendarViewProps {
  events: CalendarEvent[];
  deadlines?: Deadline[];
  onAddEvent?: (newEvent: Omit<CalendarEvent, "id"> & { date?: string }) => Promise<void>;
  onDeleteEvent?: (id: string) => Promise<void>;
  onUpdateEvent?: (id: string, updates: Partial<CalendarEvent>) => Promise<void>;
  selectedDate?: string;
  onDateSelect?: (date: string) => void;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June", 
  "July", "August", "September", "October", "November", "December"
];

const WEEK_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const CalendarView: React.FC<CalendarViewProps> = ({
  events,
  deadlines = [],
  onAddEvent,
  onDeleteEvent,
  onUpdateEvent,
  selectedDate,
  onDateSelect,
}) => {
  // Storing the viewing year & month (Default is June 2026 as per screenshot)
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(5); // 0-indexed, so 5 = June
  
  // Custom dialogs/forms
  const [showAddForm, setShowAddForm] = useState(false);
  const [clickedDate, setClickedDate] = useState("");
  const [title, setTitle] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [timeError, setTimeError] = useState("");

  // Detailed day events viewer
  const [currentDetailDate, setCurrentDetailDate] = useState<string | null>(null);

  // Manage existing event (Edit / Delete / Complete) modal
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [manageTitle, setManageTitle] = useState("");
  const [manageStartTime, setManageStartTime] = useState("");
  const [manageEndTime, setManageEndTime] = useState("");
  const [manageDate, setManageDate] = useState("");
  const [isManageSubmitting, setIsManageSubmitting] = useState(false);
  const [manageTimeError, setManageTimeError] = useState("");

  // Custom persistent toasts list
  const [toasts, setToasts] = useState<{ id: string; message: string; type: "success" | "error" | "info" }[]>([]);

  const showToast = (message: string, type: "success" | "error" | "info" = "success") => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3500);
  };

  // Compile together firebase database user events
  const allEvents = events.map(ev => {
    // If a user event has no explicit date, map it to today June 23, 2026
    return {
      ...ev,
      date: ev.date || "2026-06-23"
    };
  });

  // Parse calendar cells
  const getDaysInMonth = (y: number, m: number) => {
    const firstDayIndex = new Date(y, m, 1).getDay();
    const numDays = new Date(y, m + 1, 0).getDate();
    const prevNumDays = new Date(y, m, 0).getDate();
    
    const daysList = [];
    
    // Padding previous month
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const d = prevNumDays - i;
      const prevM = m === 0 ? 11 : m - 1;
      const prevY = m === 0 ? y - 1 : y;
      const dateStr = `${prevY}-${(prevM + 1).toString().padStart(2, "0")}-${d.toString().padStart(2, "0")}`;
      daysList.push({
        day: d,
        isCurrentMonth: false,
        date: dateStr,
      });
    }
    
    // Days in current month
    for (let i = 1; i <= numDays; i++) {
      const dateStr = `${y}-${(m + 1).toString().padStart(2, "0")}-${i.toString().padStart(2, "0")}`;
      daysList.push({
        day: i,
        isCurrentMonth: true,
        date: dateStr,
      });
    }
    
    // Padding next month to complete standard weeks rows multiplier
    const totalCells = daysList.length <= 35 ? 35 : 42;
    const nextPadding = totalCells - daysList.length;
    for (let i = 1; i <= nextPadding; i++) {
      const nextM = m === 11 ? 0 : m + 1;
      const nextY = m === 11 ? y + 1 : y;
      const dateStr = `${nextY}-${(nextM + 1).toString().padStart(2, "0")}-${i.toString().padStart(2, "0")}`;
      daysList.push({
        day: i,
        isCurrentMonth: false,
        date: dateStr,
      });
    }
    
    return daysList;
  };

  const daysGrid = getDaysInMonth(year, month);

  // Month traversal
  const handlePrevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setYear(prev => prev - 1);
    } else {
      setMonth(prev => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setYear(prev => prev + 1);
    } else {
      setMonth(prev => prev + 1);
    }
  };

  // Custom styling rules based on tournament titles to match uploaded visual image exactly
  const getEventStyles = (evtTitle: string, isGuardianBlock?: boolean, completed?: boolean) => {
    if (completed) {
      return {
        classes: "border-[#10B981]/20 bg-[#10B981]/5 text-[#A7F3D0] opacity-60 hover:opacity-100 decoration-slate-400 font-mono",
        iconType: "completed"
      };
    }

    const t = evtTitle.toLowerCase();
    
    if (isGuardianBlock || t.includes("guardian") || t.includes("focus block") || t.includes("work session") || t.includes("rescue")) {
      return {
        classes: "border-[#1E40AF] bg-[#1E3A8A]/35 text-[#93C5FD] hover:bg-[#1E3A8A]/50",
        iconType: "shield"
      };
    }
    
    if (t.includes("weekly") || t.includes("biweekly")) {
      return {
        classes: "border-[#D97706]/70 bg-gradient-to-r from-[#DC2626]/20 to-[#991B1B]/10 text-amber-200 hover:opacity-90",
        iconType: "youtube"
      };
    }
    
    if (t.includes("atcoder") || t.includes("beginner") || t.includes("regular")) {
      return {
        classes: "border-[#5B21B6]/80 bg-gradient-to-r from-[#4C1D95]/40 to-[#121215] text-[#C084FC] hover:opacity-90",
        iconType: "purple"
      };
    }
    
    if (t.includes("starters")) {
      return {
        classes: "border-[#7C2D12] bg-[#7C2D12]/20 text-[#FB923C] hover:opacity-90",
        iconType: "trophy"
      };
    }
    
    if (t.includes("div") || t.includes("edu")) {
      return {
        classes: "border-[#0369A1] bg-[#0C4A6E]/30 text-[#38BDF8] hover:opacity-90",
        iconType: "chart"
      };
    }
    
    return {
      classes: "border-white/10 bg-white/5 text-slate-300 hover:border-white/20",
      iconType: "standard"
    };
  };

  const renderEventIcon = (iconType: string) => {
    switch (iconType) {
      case "completed":
        return <CheckCircle2 size={10} className="text-[#10B981] shrink-0" />;
      case "shield":
        return <Shield size={10} className="text-[#60A5FA] shrink-0" />;
      case "youtube":
        return (
          <span className="w-3.5 h-3.5 bg-red-600 text-white font-bold rounded-sm flex items-center justify-center text-[7px] px-0.5 shrink-0 select-none">
            ▶
          </span>
        );
      case "purple":
        return (
          <span className="w-3.5 h-3.5 rounded bg-purple-500/10 text-purple-400 flex items-center justify-center text-[9px] shrink-0 font-mono font-bold border border-purple-500/20 select-none">
            👾
          </span>
        );
      case "trophy":
        return (
          <span className="w-3.5 h-3.5 rounded bg-amber-500/10 text-amber-400 flex items-center justify-center text-[9px] shrink-0 select-none">
            🏆
          </span>
        );
      case "chart":
        return (
          <span className="w-3.5 h-3.5 rounded bg-sky-500/10 text-sky-400 flex items-center justify-center text-[9px] shrink-0 select-none">
            📊
          </span>
        );
      case "standard":
      default:
        return (
          <span className="w-3.5 h-3.5 rounded-full bg-slate-500/20 text-slate-400 flex items-center justify-center text-[10px] shrink-0">
            📅
          </span>
        );
    }
  };

  // Submit adding new dynamic event
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTimeError("");
    if (!title || !startTime || !endTime) return;

    if (endTime <= startTime) {
      setTimeError("End time must be after the start time.");
      showToast("Verification Error: Invalid time range.", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      if (onAddEvent) {
        await onAddEvent({ 
          title, 
          startTime, 
          endTime, 
          isGuardianBlock: false,
          date: clickedDate,
          completed: false
        });
        showToast("Success! Calendar Event created.", "success");
        setTitle("");
        setStartTime("");
        setEndTime("");
        setShowAddForm(false);
      }
    } catch (err) {
      console.error(err);
      showToast("Database Error: Failed to add event.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open the manage event screen
  const handleOpenManageEvent = (e: React.MouseEvent | null, evt: CalendarEvent) => {
    if (e) {
      e.stopPropagation();
    }
    setSelectedEvent(evt);
    setManageTitle(evt.title);
    setManageStartTime(evt.startTime);
    setManageEndTime(evt.endTime);
    setManageDate(evt.date || "2026-06-23");
    setManageTimeError("");
  };

  // Save changes to event details
  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setManageTimeError("");
    if (!selectedEvent) return;

    if (manageEndTime <= manageStartTime) {
      setManageTimeError("End time must be after the start time.");
      showToast("Verification Error: Invalid time range.", "error");
      return;
    }

    setIsManageSubmitting(true);
    try {
      if (onUpdateEvent) {
        await onUpdateEvent(selectedEvent.id, {
          title: manageTitle,
          startTime: manageStartTime,
          endTime: manageEndTime,
          date: manageDate
        });
        showToast("Success! Event details updated.", "success");
        setSelectedEvent(null);
        // Refresh day view list if open
        if (currentDetailDate) {
          setCurrentDetailDate(manageDate);
        }
      }
    } catch (err) {
      console.error(err);
      showToast("Database Error: Failed to update event.", "error");
    } finally {
      setIsManageSubmitting(false);
    }
  };

  // Quick toggle completion
  const handleToggleComplete = async (e: React.MouseEvent, evt: CalendarEvent) => {
    e.stopPropagation();
    const nextCompleted = !evt.completed;
    const completedAtVal = nextCompleted ? (evt.date || new Date().toISOString().split("T")[0]) : "";
    try {
      if (onUpdateEvent) {
        await onUpdateEvent(evt.id, { 
          completed: nextCompleted,
          completedAt: completedAtVal
        });
        showToast(
          nextCompleted ? "Event completed!" : "Event marked as pending.",
          "success"
        );
        // Sync selected event if open
        if (selectedEvent && selectedEvent.id === evt.id) {
          setSelectedEvent(prev => prev ? { ...prev, completed: nextCompleted, completedAt: completedAtVal } : null);
        }
      }
    } catch (err) {
      console.error(err);
      showToast("Failed to update status.", "error");
    }
  };

  // Delete event safely
  const handleDeleteTrigger = async (eventId: string) => {
    try {
      if (onDeleteEvent) {
        await onDeleteEvent(eventId);
        showToast("Success! Event removed completely.", "success");
        setSelectedEvent(null);
      }
    } catch (err) {
      console.error(err);
      showToast("Database Error: Failed to drop event.", "error");
    }
  };

  // Date styling detection
  const todaySimulatedStr = "2026-06-23";
  const realTodayIsoStr = new Date().toISOString().split("T")[0];

  const handleCellClick = (dateStr: string) => {
    setClickedDate(dateStr);
    setCurrentDetailDate(dateStr);
    onDateSelect?.(dateStr);
  };

  return (
    <div className="card-brutal-dark p-6 bg-[#0c0c0e] relative">
      
      {/* Calendar Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-3 border-black pb-5 mb-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-500 text-black border-2 border-black rounded-xl shadow-[3px_3px_0px_#000000]">
            <Calendar size={18} />
          </div>
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-[#FF5500] font-mono">
              Schedule
            </span>
            <h3 className="text-2.5xl font-black font-display tracking-tight text-white uppercase italic">
              📅 Calendar
            </h3>
          </div>
        </div>

        {/* Traverse Months Controls */}
        <div className="flex items-center gap-2 bg-black border-2 border-slate-700 rounded-xl px-2 py-1">
          <button 
            type="button"
            onClick={handlePrevMonth}
            className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition cursor-pointer"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="text-xs font-black text-slate-200 font-display px-3 select-none min-w-[120px] text-center uppercase tracking-wide">
            {MONTH_NAMES[month]} {year}
          </span>
          <button 
            type="button"
            onClick={handleNextMonth}
            className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition cursor-pointer"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        {/* Quick actions panel */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setClickedDate(`${year}-${(month + 1).toString().padStart(2, "0")}-23`);
              setShowAddForm(true);
            }}
            className="btn-brutal-orange px-4 py-2 rounded-xl text-xs flex items-center gap-1.5"
          >
            <Plus size={13} />
            <span>Add Event</span>
          </button>
          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 bg-black px-3 py-2 rounded-xl border border-slate-700">
            <CheckCircle2 size={11} className="text-emerald-500" />
            <span className="font-mono uppercase font-bold tracking-wider">Synced</span>
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-400 mb-5 leading-relaxed font-sans font-medium">
        Click on any date to manage your time, check deadlines, or add new events.
      </p>

      {/* Grid Table Layout */}
      <div className="overflow-x-auto min-w-full">
        <div className="min-w-[650px] border-4 border-black rounded-2xl overflow-hidden bg-black shadow-[4px_4px_0px_#000000]">
          
          {/* Calendar Weekday Names Row */}
          <div className="grid grid-cols-7 border-b-4 border-black text-center font-display font-black text-xs py-2.5 bg-zinc-900 text-slate-300 select-none uppercase tracking-wider">
            {WEEK_DAYS.map((day) => (
              <div key={day} className="text-[11px]">
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Dates Grid */}
          <div className="grid grid-cols-7 border-collapse bg-zinc-950">
            {daysGrid.map((cell, idx) => {
              // Extract events and deadlines falling on this day
              const dayEvents = allEvents.filter(ev => ev.date === cell.date);
              const dayDeadlines = deadlines.filter(dl => dl.dueDate === cell.date);
              
              const isToday = cell.date === todaySimulatedStr || cell.date === realTodayIsoStr;
              const hasDeadlines = dayDeadlines.length > 0;
              const isSelected = cell.date === selectedDate || cell.date === currentDetailDate;
              
              return (
                <div
                  key={idx}
                  onClick={() => handleCellClick(cell.date)}
                  className={`min-h-[115px] md:min-h-[130px] border-r-2 border-b-2 border-black p-2 flex flex-col justify-between transition-all hover:bg-zinc-900 cursor-pointer relative group ${
                    !cell.isCurrentMonth ? "opacity-35" : ""
                  } ${
                    isToday ? "bg-indigo-950/45 border-inner border-indigo-500 shadow-[inset_0_0_12px_rgba(59,130,246,0.15)]" : ""
                  } ${
                    hasDeadlines ? "bg-red-950/20 border-inner border-red-500" : ""
                  } ${
                    isSelected ? "ring-4 ring-amber-500 ring-inset bg-amber-950/30 border-amber-500" : ""
                  }`}
                  id={`cal-cell-${cell.date}`}
                >
                  
                  {/* Day Header */}
                  <div className="flex justify-between items-center select-none">
                    <div className="flex items-center gap-1">
                      <span 
                        className={`text-xs font-mono font-bold ${
                          isToday ? "text-[#2DD4BF] bg-teal-400/10 px-2 py-0.5 rounded-full border border-teal-500/20" : "text-slate-400"
                        }`}
                      >
                        {cell.day}
                      </span>

                      {/* Event Count Badge */}
                      {dayEvents.length > 0 && (
                        <span className="text-[9px] font-mono leading-none font-bold bg-blue-500/15 text-blue-400 px-1.5 py-0.5 rounded-full border border-blue-500/20" title={`${dayEvents.length} scheduled events`}>
                          {dayEvents.length}
                        </span>
                      )}
                    </div>
                    
                    {/* Deadline Highlight Alert */}
                    {hasDeadlines ? (
                      <span className="text-[8px] font-mono leading-none bg-red-500/20 text-red-400 px-1 py-0.5 rounded border border-red-500/30 uppercase tracking-widest font-extrabold flex items-center gap-0.5 animate-pulse">
                        ⚠️ DL
                      </span>
                    ) : (
                      <span className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] text-blue-400 font-mono font-bold">
                        + Add
                      </span>
                    )}
                  </div>

                  {/* Day Events stack list */}
                  <div className="space-y-1 mt-2 flex-grow overflow-y-auto max-h-[85px] no-scrollbar">
                    {dayEvents.map((evt, eIdx) => {
                      const { classes, iconType } = getEventStyles(evt.title, evt.isGuardianBlock, evt.completed);
                      return (
                        <div
                          key={evt.id || eIdx}
                          onClick={(e) => handleOpenManageEvent(e, evt)}
                          className={`flex items-center gap-1.5 px-2 py-1 rounded text-[10px] truncate w-full font-mono font-semibold relative transition-all border ${classes} ${evt.completed ? "line-through opacity-50 bg-[#0c1510] border-emerald-500/10" : ""}`}
                          title={`${evt.title} (${evt.startTime} - ${evt.endTime}) ${evt.completed ? "[Completed]" : ""}`}
                        >
                          {/* Toggle completion on click indicator */}
                          <div 
                            onClick={(e) => handleToggleComplete(e, evt)}
                            className="p-0.5 hover:bg-white/10 rounded transition cursor-pointer"
                            title={evt.completed ? "Mark incomplete" : "Mark complete"}
                          >
                            {renderEventIcon(iconType)}
                          </div>
                          <span className="truncate flex-1 text-left">{evt.title}</span>
                          <span className="text-[8px] opacity-70 font-mono select-none">{evt.startTime}</span>
                        </div>
                      );
                    })}
                  </div>

                </div>
              );
            })}
          </div>

        </div>
      </div>

      {/* Main Dialog: Click to View All Day Events / Schedule (Item 6) */}
      {currentDetailDate && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 flex items-center justify-center p-4">
          <div className="bg-[#0e0e11] border border-white/10 p-6 rounded-3xl w-full max-w-lg shadow-2xl relative max-h-[85vh] flex flex-col">
            <button
              onClick={() => setCurrentDetailDate(null)}
              className="absolute top-4 right-4 p-1.5 bg-white/5 hover:bg-white/10 rounded-xl text-slate-400 hover:text-white transition"
            >
              <X size={16} />
            </button>

            <div className="mb-4">
              <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest font-mono">
                Schedule
              </span>
              <h4 className="text-lg font-bold text-white font-mono mt-0.5">
                Schedule for {currentDetailDate}
              </h4>
            </div>

            {/* List of events inside this day */}
            <div className="overflow-y-auto flex-1 space-y-3 mb-5 pr-1 no-scrollbar">
              {allEvents.filter(ev => ev.date === currentDetailDate).length === 0 ? (
                <div className="py-8 text-center border border-dashed border-white/5 rounded-2xl bg-white/2">
                  <p className="text-xs text-slate-500 font-mono">No events on this day.</p>
                </div>
              ) : (
                allEvents
                  .filter(ev => ev.date === currentDetailDate)
                  .map((evt, idx) => {
                    return (
                      <div 
                        key={evt.id || idx}
                        onClick={() => handleOpenManageEvent(null, evt)}
                        className={`p-4 rounded-2xl border bg-white/2 hover:bg-white/5 transition duration-150 cursor-pointer flex justify-between items-center ${
                          evt.completed ? "border-emerald-500/20 opacity-70 bg-emerald-950/5" : "border-white/5"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Toggle complete button */}
                          <button
                            type="button"
                            onClick={(e) => handleToggleComplete(e, evt)}
                            className={`p-2 rounded-xl transition-all border ${
                              evt.completed 
                                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" 
                                : "bg-white/5 border-white/10 text-slate-400 hover:text-emerald-400 hover:border-emerald-500/30"
                            }`}
                            title={evt.completed ? "Mark incomplete" : "Mark complete"}
                          >
                            <CheckCircle2 size={15} />
                          </button>
 
                           <div className="min-w-0">
                             <h5 className={`text-xs font-bold text-white truncate ${evt.completed ? "line-through text-slate-400" : ""}`}>
                               {evt.title}
                             </h5>
                             <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400 font-mono">
                               <span className="flex items-center gap-1">
                                 <Clock size={10} />
                                 {evt.startTime} - {evt.endTime}
                               </span>
                               <span>•</span>
                               <span>
                                 {evt.isGuardianBlock ? "🛡️ Focus Time" : "📅 Event"}
                               </span>
                             </div>
                           </div>
                         </div>

                        {/* Inline actions inside list */}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenManageEvent(null, evt);
                            }}
                            className="p-1.5 bg-white/5 hover:bg-blue-600/20 text-slate-400 hover:text-blue-400 rounded-xl transition"
                            title="Edit Event"
                          >
                            <Edit size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteTrigger(evt.id);
                            }}
                            className="p-1.5 bg-white/5 hover:bg-red-600/20 text-slate-400 hover:text-red-400 rounded-xl transition"
                            title="Delete Event"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })
              )}

              {/* Deadlines list for this day */}
              {deadlines.filter(dl => dl.dueDate === currentDetailDate).length > 0 && (
                <div className="pt-2 border-t border-white/5">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-amber-500 font-mono block mb-2">
                    🚨 Deadlines due today
                  </span>
                  <div className="space-y-2">
                    {deadlines
                      .filter(dl => dl.dueDate === currentDetailDate)
                      .map((dl, idx) => (
                        <div key={idx} className="p-3 bg-red-950/10 border border-red-900/20 rounded-xl flex justify-between items-center">
                          <div className="min-w-0">
                            <h6 className="text-xs font-bold text-red-200 truncate">{dl.title}</h6>
                            <span className="text-[9px] font-mono text-red-400 bg-red-400/5 px-2 py-0.5 rounded border border-red-500/10 font-bold block mt-1 w-max capitalize">
                              {dl.priority} priority
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono capitalize">{dl.category}</span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Actions inside detail schedule drawer */}
            <div className="flex gap-2 justify-end pt-3 border-t border-white/5 font-mono">
              <button
                type="button"
                onClick={() => {
                  setClickedDate(currentDetailDate);
                  setShowAddForm(true);
                }}
                className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Plus size={14} />
                <span>Schedule New Event</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentDetailDate(null)}
                className="py-2.5 px-5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs transition cursor-pointer"
              >
                Done
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Dialog: Click to Schedule New Event Popover (Item 3) */}
      {showAddForm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0e0e11] border border-white/10 p-6 rounded-3xl w-full max-w-sm shadow-2xl relative">
            <button
              onClick={() => {
                setShowAddForm(false);
                setTimeError("");
              }}
              className="absolute top-4 right-4 p-1.5 bg-white/5 hover:bg-white/10 rounded-xl text-slate-400 hover:text-white transition"
            >
              <X size={16} />
            </button>

            <h4 className="text-xs font-bold text-blue-400 uppercase tracking-wider font-mono mb-4 flex items-center gap-2">
              <Calendar size={14} />
              <span>Schedule Event For {clickedDate}</span>
            </h4>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] text-slate-500 uppercase font-bold tracking-wide mb-1 font-mono">
                  Event Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Complete math study set"
                  className="w-full bg-[#070709] border border-white/5 p-3 rounded-xl text-slate-100 placeholder-slate-600 focus:outline-[#0a75ad] text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 font-mono">
                <div>
                  <label className="block text-[10px] text-slate-500 uppercase font-bold tracking-wide mb-1 font-mono">
                    Start Time
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full bg-[#070709] border border-white/15 p-3 rounded-xl text-slate-100 focus:outline-none text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 uppercase font-bold tracking-wide mb-1 font-mono">
                    End Time
                  </label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full bg-[#070709] border border-white/15 p-3 rounded-xl text-slate-100 focus:outline-none text-xs font-mono"
                  />
                </div>
              </div>

              {timeError && (
                <div className="p-3 bg-red-950/20 border border-red-500/20 rounded-xl text-[10px] text-red-400 font-mono select-none flex items-center gap-1.5">
                  <AlertTriangle size={12} />
                  <span>{timeError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 font-mono">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddForm(false);
                    setTimeError("");
                  }}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 font-bold rounded-lg text-xs uppercase text-white cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-[#3B82F6] hover:bg-blue-700 font-bold rounded-lg text-xs uppercase text-white cursor-pointer flex items-center gap-1.5 transition"
                >
                  {isSubmitting && <Loader2 size={12} className="animate-spin" />}
                  <span>Save Event</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Main Dialog: Manage / Edit Particular Event Details (Item 7) */}
      {selectedEvent && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0e0e11] border border-white/10 p-6 rounded-3xl w-full max-w-sm shadow-2xl relative font-mono">
            
            <button
              onClick={() => setSelectedEvent(null)}
              className="absolute top-4 right-4 p-1.5 bg-white/5 hover:bg-white/10 rounded-xl text-slate-400 hover:text-white transition"
            >
              <X size={16} />
            </button>

            <div className="flex items-center gap-3 border-b border-white/5 pb-4 mb-4">
              <span className="text-xl">
                {selectedEvent.isGuardianBlock ? "🛡️" : "📅"}
              </span>
              <div>
                <h4 className="text-sm font-bold text-white leading-tight">
                  Manage Event
                </h4>
                <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold mt-0.5">
                  Configure schedules, delete blocks, or mark completion
                </p>
              </div>
            </div>

            <form onSubmit={handleUpdateSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] text-slate-500 uppercase font-bold tracking-wide mb-1 font-mono">
                  Event Title
                </label>
                <input
                  type="text"
                  required
                  value={manageTitle}
                  onChange={(e) => setManageTitle(e.target.value)}
                  className="w-full bg-[#070709] border border-white/5 p-3 rounded-xl text-slate-100 placeholder-slate-600 focus:outline-[#0a75ad] text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 font-mono">
                <div>
                  <label className="block text-[10px] text-slate-500 uppercase font-bold tracking-wide mb-1 font-mono">
                    Start Time
                  </label>
                  <input
                    type="time"
                    required
                    value={manageStartTime}
                    onChange={(e) => setManageStartTime(e.target.value)}
                    className="w-full bg-[#070709] border border-white/15 p-3 rounded-xl text-slate-100 focus:outline-none text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 uppercase font-bold tracking-wide mb-1 font-mono">
                    End Time
                  </label>
                  <input
                    type="time"
                    required
                    value={manageEndTime}
                    onChange={(e) => setManageEndTime(e.target.value)}
                    className="w-full bg-[#070709] border border-white/15 p-3 rounded-xl text-slate-100 focus:outline-none text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-slate-500 uppercase font-bold tracking-wide mb-1 font-mono">
                  Assigned Date
                </label>
                <input
                  type="date"
                  required
                  value={manageDate}
                  onChange={(e) => setManageDate(e.target.value)}
                  className="w-full bg-[#070709] border border-white/15 p-3 rounded-xl text-slate-100 focus:outline-none text-xs font-mono"
                />
              </div>

              {manageTimeError && (
                <div className="p-3 bg-red-950/20 border border-red-500/20 rounded-xl text-[10px] text-red-400 font-mono select-none flex items-center gap-1.5">
                  <AlertTriangle size={12} />
                  <span>{manageTimeError}</span>
                </div>
              )}

              {/* Status information */}
              <div className="p-3 bg-white/2 border border-white/5 rounded-xl flex items-center justify-between text-xs font-mono">
                <span className="text-slate-400">Status</span>
                <span className="text-slate-200 font-bold">
                  {selectedEvent.completed ? (
                    <span className="text-[#10B981] bg-[#10B981]/15 px-2 py-0.5 rounded border border-emerald-500/20 text-[10px]">
                      ✓ Completed
                    </span>
                  ) : (
                    <span className="text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded border border-amber-500/20 text-[10px]">
                      ⚡ Pending
                    </span>
                  )}
                </span>
              </div>

              <div className="p-3 bg-white/2 border border-white/5 rounded-xl flex items-center justify-between text-xs font-mono">
                <span className="text-slate-400 font-sans">Activity Type</span>
                <span className="text-slate-200 font-bold">
                  {selectedEvent.isGuardianBlock ? (
                    <span className="text-blue-400 bg-blue-400/10 px-2 py-0.5 rounded border border-blue-500/20 text-[10px]">
                      🛡️ Focus Block
                    </span>
                  ) : (
                    <span className="text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded border border-[#10B981]/20 text-[10px]">
                      ⚡ Custom Event
                    </span>
                  )}
                </span>
              </div>

              <div className="flex gap-2 pt-2 border-t border-white/5">
                {/* Complete Trigger Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    handleToggleComplete(e, selectedEvent);
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs flex-1 font-bold flex items-center justify-center gap-1.5 transition-all border cursor-pointer ${
                    selectedEvent.completed
                      ? "bg-slate-800 hover:bg-slate-700 text-slate-100 border-white/5"
                      : "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500/30"
                  }`}
                >
                  <CheckCircle2 size={13} />
                  <span>{selectedEvent.completed ? "Mark Pending" : "Complete"}</span>
                </button>

                {/* Delete Trigger Button */}
                <button
                  type="button"
                  onClick={() => handleDeleteTrigger(selectedEvent.id)}
                  className="py-2.5 px-3 bg-red-600/10 hover:bg-red-600 border border-red-500/20 hover:text-white text-red-400 font-bold rounded-xl text-xs flex justify-center items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 size={13} />
                  <span>Delete</span>
                </button>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  className="py-2 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-lg text-xs hover:text-white transition cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={isManageSubmitting}
                  className="py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  {isManageSubmitting && <Loader2 size={12} className="animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* Floating dynamic Toast Notifications list (Item 8) */}
      <div className="fixed bottom-5 right-5 space-y-2.5 z-50 pointer-events-none max-w-xs">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`p-4 rounded-xl shadow-2xl flex items-center gap-3 border transition-all duration-300 pointer-events-auto transform translate-y-0 scale-100 animate-slide-in ${
              toast.type === "success"
                ? "bg-[#091f15] border-emerald-500/20 text-emerald-300"
                : toast.type === "error"
                ? "bg-[#250d0f] border-red-500/20 text-red-300"
                : "bg-[#0d1627] border-blue-500/20 text-blue-300"
            }`}
          >
            <div className="flex-1 text-xs font-mono font-medium leading-relaxed">
              {toast.message}
            </div>
            <button 
              onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X size={12} />
            </button>
          </div>
        ))}
      </div>

    </div>
  );
};
