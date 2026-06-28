export function parseTimeToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const parts = timeStr.trim().split(":");
  if (parts.length >= 2) {
    const hrs = parseInt(parts[0], 10);
    const mins = parseInt(parts[1], 10);
    if (!isNaN(hrs) && !isNaN(mins)) {
      return hrs * 60 + mins;
    }
  }
  return 0;
}

export function formatMinutesToTime(mins: number): string {
  const hrs = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return `${hrs.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

export function calculateDaysRemaining(dueDateStr: string, currentSimulatedDateStr = "2026-06-23"): number {
  const today = new Date(currentSimulatedDateStr);
  const due = new Date(dueDateStr);
  // Compare at midnight UTC
  today.setHours(0, 0, 0, 0);
  due.setHours(0, 0, 0, 0);
  const diffTime = due.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

export function calculateRiskScore(
  dueDateStr: string,
  subtasks: any[],
  events: any[],
  deadlineId: string
): { riskScore: number; status: 'SAFE' | 'MEDIUM' | 'HIGH' | 'CRITICAL'; reason: string } {
  const unfinished = (subtasks || []).filter(st => !st.completed);
  if (unfinished.length === 0) {
    return {
      riskScore: 0,
      status: "SAFE",
      reason: "All tasks completed! Safe."
    };
  }

  const daysLeft = calculateDaysRemaining(dueDateStr, "2026-06-23");
  const hoursRemaining = unfinished.reduce((acc, st) => acc + (st.estimatedMinutes || 60), 0) / 60;

  let risk = 10;
  if (daysLeft === 0) {
    risk = Math.min(99, Math.round(75 + hoursRemaining * 8));
  } else {
    const hoursPerDay = hoursRemaining / daysLeft;
    if (hoursPerDay > 4) {
      risk = Math.min(99, Math.round(65 + (hoursPerDay - 4) * 8));
    } else if (hoursPerDay > 2) {
      risk = Math.min(79, Math.round(40 + (hoursPerDay - 2) * 15));
    } else {
      risk = Math.min(39, Math.round(15 + hoursPerDay * 12));
    }
  }

  // Reduce risk depending on scheduled Guardian Blocks
  const guardianBlocks = (events || []).filter(e => e.isGuardianBlock && e.deadlineId === deadlineId && !e.completed);
  const guardianHours = guardianBlocks.reduce((acc, e) => {
    const s = parseTimeToMinutes(e.startTime);
    const end = parseTimeToMinutes(e.endTime);
    return acc + (end - s) / 60;
  }, 0);

  if (guardianHours > 0) {
    const protectedRatio = Math.min(1, guardianHours / Math.max(0.5, hoursRemaining));
    risk = Math.max(10, Math.round(risk * (1 - protectedRatio * 0.6)));
  }

  let status: 'SAFE' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = "SAFE";
  if (risk >= 80) status = "CRITICAL";
  else if (risk >= 55) status = "HIGH";
  else if (risk >= 30) status = "MEDIUM";

  let reason = "You have plenty of free slots to finish this on time.";
  if (status === "CRITICAL") {
    reason = `Deficit warning: ${hoursRemaining.toFixed(1)} hrs needed with only ${daysLeft} days remaining. Schedule guardian blocks immediately!`;
  } else if (status === "HIGH") {
    reason = `Tight schedule: ${hoursRemaining.toFixed(1)} hrs left. We recommend scheduling focus sessions right away.`;
  } else if (status === "MEDIUM") {
    reason = `Manageable work: ${hoursRemaining.toFixed(1)} hours of active work remaining. On-track progression.`;
  }

  return { riskScore: risk, status, reason };
}
