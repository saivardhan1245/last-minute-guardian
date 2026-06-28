import React, { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Deadline } from "../types";

interface AddDeadlineProps {
  onAddDeadline: (newDeadline: Deadline) => void;
  calendarHours: number;
}

export const AddDeadline: React.FC<AddDeadlineProps> = ({
  onAddDeadline,
  calendarHours,
}) => {
  const [goalText, setGoalText] = useState("");
  const [isExpanding, setIsExpanding] = useState(false);
  const [expansionStatusString, setExpansionStatusString] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalText.trim()) return;

    setIsExpanding(true);
    setExpansionStatusString("Creating your plan...");

    try {
      // 1. Call AI Planner to extract fields and break down into subtasks
      const planResponse = await fetch("/api/ai/plan-goal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText: goalText }),
      });

      setExpansionStatusString("Setting up milestones...");

      const planData = await planResponse.json();
      const extractedTitle = planData.title || goalText;
      const extractedCategory = planData.category || "project";
      const extractedPriority = planData.priority || "medium";
      const extractedDueDate = planData.dueDate || new Date(Date.now() + 3*24*60*60*1000).toISOString().split("T")[0];
      const subtasks = planData.subtasks || [];

      // 2. Call Risk Agent to calculate probability
      const riskResponse = await fetch("/api/ai/analyze-risk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: extractedTitle,
          category: extractedCategory,
          dueDate: extractedDueDate,
          calendarHours,
          subtasks,
        }),
      });

      const riskData = await riskResponse.json();

      const newDeadline: Deadline = {
        id: `dl-custom-${Date.now()}`,
        title: extractedTitle,
        category: extractedCategory,
        priority: extractedPriority,
        dueDate: extractedDueDate,
        timeRemainingText: "3 days left",
        subtasks,
        riskScore: riskData.riskScore || 50,
        status: riskData.status || "MEDIUM",
        reason: riskData.reason || "Focus blocks structured based on calendar white space.",
        outcomeA: riskData.outcomeA,
        outcomeB: riskData.outcomeB,
        isCustom: true,
      };

      onAddDeadline(newDeadline);
      setGoalText("");
    } catch (err) {
      console.error("Failed to plan goal, using fallback:", err);
      // procedural fallback logic
      const now = new Date();
      let extractedTitle = goalText;
      let dueDate = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
      let priority: "low" | "medium" | "high" = "medium";
      let category: "assignment" | "interview" | "bill" | "project" = "project";

      const lower = goalText.toLowerCase();
      if (lower.includes("interview") || lower.includes("google") || lower.includes("flipkart") || lower.includes("sde")) {
        category = "interview";
        priority = "high";
      } else if (lower.includes("bill") || lower.includes("pay") || lower.includes("rent") || lower.includes("finance")) {
        category = "bill";
        priority = "high";
      } else if (lower.includes("homework") || lower.includes("assignment") || lower.includes("submit") || lower.includes("class")) {
        category = "assignment";
        priority = "medium";
      }

      if (lower.includes("urgent") || lower.includes("asap") || lower.includes("high-focus")) {
        priority = "high";
      }

      const dateMatch = lower.match(/(?:on|by)\s+([a-z]+)\s+(\d+)/i);
      if (dateMatch) {
        const monthStr = dateMatch[1];
        const dayVal = parseInt(dateMatch[2]);
        const months: Record<string, number> = {
          jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
          may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, september: 8,
          oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
        };
        const prefix = monthStr.substring(0, 3).toLowerCase();
        if (months[prefix] !== undefined) {
          const extractedDate = new Date(now.getFullYear(), months[prefix], dayVal);
          if (extractedDate.getTime() < now.getTime()) {
            extractedDate.setFullYear(now.getFullYear() + 1);
          }
          dueDate = extractedDate.toISOString().split("T")[0];
        }
      }

      let cleanTitle = goalText.replace(/(?:on|by)\s+[a-z]+\s+\d+/i, "").trim();
      if (cleanTitle.length > 0) {
        extractedTitle = cleanTitle;
      }

      const randomSubtasks = [
        { id: `sub-${Date.now()}-1`, title: "Research and outline details", estimatedMinutes: 60, completed: false },
        { id: `sub-${Date.now()}-2`, title: "Draft core requirements", estimatedMinutes: 120, completed: false },
        { id: `sub-${Date.now()}-3`, title: "Review and polish outcomes", estimatedMinutes: 90, completed: false },
      ];

      const newDeadline: Deadline = {
        id: `dl-custom-${Date.now()}`,
        title: extractedTitle,
        category,
        priority,
        dueDate,
        timeRemainingText: "3 days left",
        subtasks: randomSubtasks,
        riskScore: 72,
        status: "HIGH",
        reason: "Available calendar slots are narrow.",
        outcomeA: "Work is delayed, leading to a rushed submission.",
        outcomeB: "Successfully complete the task using the structured plan.",
        isCustom: true,
      };

      onAddDeadline(newDeadline);
      setGoalText("");
    } finally {
      setIsExpanding(false);
      setExpansionStatusString("");
    }
  };

  return (
    <div className="card-brutal-dark p-6 relative overflow-hidden bg-gradient-to-br from-[#121215] to-[#18181c]">
      <div className="relative z-10">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs font-bold text-amber-500 font-mono uppercase">
            New Deadline
          </span>
        </div>
        <h3 className="text-2xl font-black tracking-tight text-white font-display uppercase italic text-shadow-sm">
          Create Plan
        </h3>
        <p className="text-xs text-slate-400 mt-1 font-sans leading-relaxed">
          Type what you need to do, and we'll break it down for you.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 font-mono">
              Deadline Title
            </label>
            <input
              type="text"
              required
              value={goalText}
              onChange={(e) => setGoalText(e.target.value)}
              placeholder="e.g., Biology assignment on Friday, or Design Interview on July 25"
              className="w-full bg-black border-2 border-slate-700 focus:border-amber-500 p-4 rounded-xl text-slate-100 placeholder-slate-600 focus:outline-none text-sm transition-all font-mono shadow-[inner_0_2px_4px_rgba(0,0,0,0.4)]"
            />
          </div>

          <button
            type="submit"
            disabled={isExpanding || !goalText.trim()}
            className="w-full btn-brutal-orange py-4 rounded-xl flex items-center justify-center gap-2 text-sm tracking-wide cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
          >
            {isExpanding ? (
              <>
                <Loader2 className="animate-spin" size={14} />
                <span>{expansionStatusString}</span>
              </>
            ) : (
              <>
                <Plus size={15} />
                <span>Create Plan →</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );

};
