import React from "react";
import { Clock } from "lucide-react";
import { Deadline } from "../types";

interface FutureSelfSimulatorProps {
  selectedDeadline?: Deadline;
}

export const FutureSelfSimulator: React.FC<FutureSelfSimulatorProps> = ({
  selectedDeadline,
}) => {
  const subtasks = selectedDeadline?.subtasks || [];
  const totalMinutes = subtasks.reduce(
    (sum, st) => sum + (st.completed ? 0 : st.estimatedMinutes),
    0
  );
  const totalHoursNeeded = Math.ceil(totalMinutes / 60) || 4;

  if (!selectedDeadline) {
    return (
      <div className="bg-[#0a0a0c] border border-white/5 rounded-3xl p-6 backdrop-blur-xl text-center">
        <p className="text-xs text-slate-400 font-mono">No active deadlines to simulate.</p>
      </div>
    );
  }

  return (
    <div className="card-brutal-dark p-6 relative overflow-hidden bg-gradient-to-br from-[#121215] to-[#18181c] shadow-[6px_6px_0px_#000000]">
      <div className="flex items-center gap-3 border-b-3 border-black pb-4 mb-5">
        <div className="p-2 bg-amber-500 text-black border-2 border-black rounded-xl shadow-[2px_2px_0px_#000000]">
          <Clock size={16} />
        </div>
        <div>
          <span className="text-[10px] font-black uppercase text-[#FF5500] font-mono tracking-wider">
            PLAN COMPARISON
          </span>
          <h3 className="text-xl font-black font-display text-white mt-0.5 uppercase italic">
            🔮 WHAT HAPPENS NEXT
          </h3>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Without Plan */}
        <div className="border-3 border-black bg-red-950/20 p-5 rounded-2xl shadow-[4px_4px_0px_#000000]">
          <h4 className="text-xs font-black text-red-500 font-display uppercase tracking-wider mb-4 border-b-2 border-black pb-2 flex items-center justify-between">
            <span>WITHOUT PLAN</span>
            <span className="bg-red-500 text-black text-[9px] font-mono px-2 py-0.5 rounded border border-black uppercase font-bold">UNPLANNED</span>
          </h4>
          <ul className="space-y-2 text-xs font-mono">
            <li className="flex justify-between items-center bg-black px-3 py-2 rounded-lg border border-slate-800">
              <span className="text-slate-400 text-[11px] uppercase tracking-wide">Risk level:</span>
              <span className="text-red-500 font-black">CRITICAL</span>
            </li>
            <li className="flex justify-between items-center bg-black px-3 py-2 rounded-lg border border-slate-800">
              <span className="text-slate-400 text-[11px] uppercase tracking-wide">Hours needed:</span>
              <span className="text-red-450 font-black">0.0 HRS</span>
            </li>
            <li className="flex justify-between items-center bg-black px-3 py-2 rounded-lg border border-slate-800">
              <span className="text-slate-400 text-[11px] uppercase tracking-wide">Your outcome:</span>
              <span className="text-red-500 font-black uppercase">PANIC MODE</span>
            </li>
          </ul>
        </div>

        {/* With Plan */}
        <div className="border-3 border-black bg-emerald-950/20 p-5 rounded-2xl shadow-[4px_4px_0px_#000000]">
          <h4 className="text-xs font-black text-emerald-500 font-display uppercase tracking-wider mb-4 border-b-2 border-black pb-2 flex items-center justify-between">
            <span>WITH AN ACTION PLAN</span>
            <span className="bg-emerald-500 text-black text-[9px] font-mono px-2 py-0.5 rounded border border-black uppercase font-bold">ON TRACK</span>
          </h4>
          <ul className="space-y-2 text-xs font-mono">
            <li className="flex justify-between items-center bg-black px-3 py-2 rounded-lg border border-slate-800">
              <span className="text-slate-400 text-[11px] uppercase tracking-wide">Risk level:</span>
              <span className="text-emerald-400 font-black uppercase">LOW RISK</span>
            </li>
            <li className="flex justify-between items-center bg-black px-3 py-2 rounded-lg border border-slate-800">
              <span className="text-slate-400 text-[11px] uppercase tracking-wide">Hours needed:</span>
              <span className="text-emerald-400 font-black">{totalHoursNeeded}.0 HRS</span>
            </li>
            <li className="flex justify-between items-center bg-black px-3 py-2 rounded-lg border border-slate-800">
              <span className="text-slate-400 text-[11px] uppercase tracking-wide">Your outcome:</span>
              <span className="text-emerald-400 font-black uppercase">CALM FINISH</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
