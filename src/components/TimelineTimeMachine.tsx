import React from "react";
import { AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { Deadline, CalendarEvent } from "../types";

interface TimelineTimeMachineProps {
  deadlines: Deadline[];
  events: CalendarEvent[];
}

export const TimelineTimeMachine: React.FC<TimelineTimeMachineProps> = ({ deadlines, events }) => {
  // 1. Unplanned/At-risk deadlines
  const highRiskCount = deadlines.filter(d => d.status === "CRITICAL" || d.status === "HIGH").length;
  const totalDeadlines = deadlines.length;
  const unpaidRiskPercent = totalDeadlines > 0 ? Math.round((highRiskCount / totalDeadlines) * 100) : 0;

  // 2. Planned tasks progress
  let completedSubtasks = 0;
  let totalSubtasks = 0;
  deadlines.forEach(d => {
    (d.subtasks || []).forEach(st => {
      totalSubtasks++;
      if (st.completed) {
        completedSubtasks++;
      }
    });
  });
  const completionPercent = totalSubtasks > 0 ? Math.round((completedSubtasks / totalSubtasks) * 100) : 0;

  // 3. Focus hours saved / protected by Guardian Blocks
  const guardianEvents = events.filter(e => e.isGuardianBlock);
  const guardianHours = guardianEvents.reduce((acc, e) => {
    const partsStart = e.startTime.split(":");
    const partsEnd = e.endTime.split(":");
    if (partsStart.length === 2 && partsEnd.length === 2) {
      const s = parseInt(partsStart[0]) * 60 + parseInt(partsStart[1]);
      const end = parseInt(partsEnd[0]) * 60 + parseInt(partsEnd[1]);
      if (end > s) {
        return acc + (end - s) / 60;
      }
    }
    return acc;
  }, 0);

  return (
    <div className="bg-[#0a0a0c] border border-white/5 rounded-3xl p-8 backdrop-blur-xl shadow-xl relative overflow-hidden">
      <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/5 blur-[80px] rounded-full pointer-events-none" />

      <div className="relative z-10 space-y-6">
        <div>
          <span className="text-[10px] font-bold tracking-widest text-[#3B82F6] uppercase font-mono bg-blue-500/10 px-2.5 py-1 rounded-full border border-blue-500/15">
            Risk Summary
          </span>
          <h3 className="text-xl font-bold tracking-tight text-white mt-1 font-mono">
            Schedule Risk
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Dynamic overview computed from active deadlines and scheduled focus blocks.
          </p>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4">
          
          {/* Metric 1 */}
          <div className="bg-[#121215] border border-white/5 rounded-2xl p-5 flex flex-col justify-between space-y-3">
            <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block font-mono">
              At-Risk Deadlines
            </span>
            <div className="flex items-center gap-2">
              <span className={`text-2xl font-black font-mono ${highRiskCount > 0 ? "text-red-500" : "text-slate-400"}`}>
                {highRiskCount} / {totalDeadlines}
              </span>
              <AlertCircle className={highRiskCount > 0 ? "text-red-500" : "text-slate-500"} size={18} />
            </div>
            <div className="w-full bg-white/5 h-1 rounded-full overflow-hidden">
              <div className="bg-red-500 h-full" style={{ width: `${unpaidRiskPercent}%` }} />
            </div>
          </div>

          {/* Metric 2 */}
          <div className="bg-[#121215] border border-white/5 rounded-2xl p-5 flex flex-col justify-between space-y-3">
            <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block font-mono">
              Action Progress
            </span>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-black text-emerald-400 font-mono">
                {completionPercent}%
              </span>
              <CheckCircle2 className="text-emerald-400" size={18} />
            </div>
            <div className="w-full bg-white/5 h-1 rounded-full overflow-hidden">
              <div className="bg-emerald-400 h-full" style={{ width: `${completionPercent}%` }} />
            </div>
          </div>

          {/* Metric 3 */}
          <div className="bg-[#121215] border border-white/5 rounded-2xl p-5 flex flex-col justify-between space-y-3">
            <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block font-mono">
              Saved Focus Block
            </span>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-black text-slate-100 font-mono">
                {guardianHours.toFixed(1)} hrs
              </span>
              <Clock className="text-blue-400" size={18} />
            </div>
            <span className="text-[9px] text-slate-500 font-mono">Active secured sessions</span>
          </div>

        </div>
      </div>
    </div>
  );
};
