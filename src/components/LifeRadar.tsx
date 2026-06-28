import React from "react";
import { motion } from "motion/react";
import { Flame, TrendingUp, Award } from "lucide-react";

interface LifeRadarProps {
  score: number; // Failure probability/risk score
  successProbability: number;
  momentum: number;
  streak: number;
  rank: string;
}

export const LifeRadar: React.FC<LifeRadarProps> = ({
  score,
  successProbability,
  momentum,
  streak,
  rank,
}) => {
  const isCritical = score >= 75;
  const isHigh = score >= 50 && score < 75;
  const isMedium = score >= 25 && score < 50;

  const getStatusColor = () => {
    if (isCritical) {
      return {
        text: "text-red-500",
        border: "border-red-500/30",
        bg: "bg-red-500/10",
        borderActive: "stroke-red-500",
      };
    }
    if (isHigh) {
      return {
        text: "text-amber-500",
        border: "border-amber-500/30",
        bg: "bg-amber-500/10",
        borderActive: "stroke-amber-500",
      };
    }
    if (isMedium) {
      return {
        text: "text-yellow-400",
        border: "border-yellow-400/30",
        bg: "bg-yellow-400/10",
        borderActive: "stroke-yellow-400",
      };
    }
    return {
      text: "text-emerald-500",
      border: "border-emerald-500/30",
      bg: "bg-emerald-500/10",
      borderActive: "stroke-emerald-500",
    };
  };

  const status = getStatusColor();

  // Circular progress calculations
  const radius = 90;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (successProbability / 100) * circumference;

  return (
    <div className="bg-[#0a0a0c] border border-white/5 rounded-3xl p-8 relative overflow-hidden backdrop-blur-xl">
      <div
        className={`absolute -top-24 -left-24 w-64 h-64 rounded-full filter blur-[100px] opacity-10 transition-colors duration-500 ${
          isCritical ? "bg-red-500" : isHigh ? "bg-amber-500" : "bg-emerald-500"
        }`}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center relative z-10">
        {/* Visual Heatmap / Circular Radar */}
        <div className="flex flex-col items-center justify-center">
          <div className="relative w-56 h-56 flex items-center justify-center">
            {/* Pulsing Core */}
            <motion.div
              animate={{
                scale: [1, 1.04, 1],
                opacity: [0.3, 0.5, 0.3],
              }}
              transition={{
                duration: 2.5,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className={`absolute w-36 h-36 rounded-full filter blur-[20px] ${status.bg}`}
            />

            {/* SVG Progress Circle */}
            <svg className="w-full h-full transform -rotate-90">
              <circle
                cx="112"
                cy="112"
                r={radius}
                className="stroke-white/5"
                strokeWidth="7"
                fill="transparent"
              />
              <motion.circle
                cx="112"
                cy="112"
                r={radius}
                className={`transition-all duration-1000 ${status.borderActive}`}
                strokeWidth="8"
                strokeDasharray={circumference}
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset: offset }}
                fill="transparent"
                strokeLinecap="round"
              />
            </svg>

            {/* Text Value in Circle */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xs text-slate-400 font-mono uppercase tracking-wider">
                Progress
              </span>
              <span className="text-4xl font-extrabold font-sans text-slate-150 tracking-tighter mt-1">
                {successProbability}%
              </span>
              <span
                className={`text-[9px] font-mono uppercase px-2 py-0.5 rounded-full mt-2 border ${status.border} ${status.text}`}
              >
                {score}% Risk
              </span>
            </div>
          </div>
        </div>

        {/* Dynamic Status Grid */}
        <div className="space-y-6">
          <div>
            <span className="text-[10px] font-bold tracking-widest text-[#3B82F6] uppercase font-mono">
              Risk Radar
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-white mt-1">
              {isCritical ? "High Risk" : isHigh ? "At Risk" : "On Track"}
            </h2>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              {isCritical
                ? "Active risk detected. Review tasks."
                : isHigh
                ? "Buffer is low. Plan focus slots."
                : "All current tasks are fully aligned."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-[#121215] p-4 rounded-2xl border border-white/5">
              <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold">
                <Flame size={14} className="text-orange-500" />
                Streak
              </div>
              <div className="text-xl font-extrabold text-white mt-1">
                {streak} days
              </div>
            </div>

            <div className="bg-[#121215] p-4 rounded-2xl border border-white/5">
              <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold">
                <TrendingUp size={14} className="text-[#3B82F6]" />
                Momentum
              </div>
              <div className="text-xl font-extrabold text-white mt-1">
                {momentum}%
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-[#121215] border border-white/5 rounded-2xl p-4">
            <div className="p-2.5 bg-[#3B82F6]/10 rounded-xl text-blue-500">
              <Award size={18} />
            </div>
            <div>
              <div className="text-slate-500 text-[10px] font-bold tracking-wider uppercase font-mono">
                Status
              </div>
              <div className="text-slate-200 text-sm font-semibold font-mono">
                {rank} Level
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
