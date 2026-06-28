import { Deadline, CalendarEvent, Gamification } from "./types";

export const DEFAULT_DEADLINES: Deadline[] = [
  {
    id: "dl-1",
    title: "Advanced Machine Learning Assignment",
    category: "assignment",
    priority: "high",
    dueDate: new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString().split("T")[0],
    timeRemainingText: "18 hours left",
    riskScore: 87,
    status: "CRITICAL",
    reason: "You have 4 tasks left requiring 6.5 hours of high-focus work, but your calendar has only 2 free focus hours before submission.",
    subtasks: [
      { id: "dl-1-sub-1", title: "Verify loss-function gradients and backpropagation calculus", estimatedMinutes: 60, completed: false },
      { id: "dl-1-sub-2", title: "Build Python model class with adaptive learning rate", estimatedMinutes: 120, completed: false },
      { id: "dl-1-sub-3", title: "Train dataset and write validation performance comparison tables", estimatedMinutes: 150, completed: false },
      { id: "dl-1-sub-4", title: "Format Jupyter Notebook index and submit package", estimatedMinutes: 60, completed: false }
    ],
    outcomeA: "You neglect the initial warnings and continue doomscrolling. At 11:30 PM, severe panic strikes. You start typing chaotic math equations, make multiple mathematical typos in gradients, face infinite Jupiter kernel loops, and submit an untested file. Your final draft receives an F-grade and your trust score plummets.",
    outcomeB: "Guardian AI initiates active Rescue Mode and defer low-priority syncs. You focus completely on gradients at 4 PM, execute model training tonight, and submit a beautifully formatted report 4 hours ahead of time. You get an A-rank feedback, and boost your streak."
  },
  {
    id: "dl-2",
    title: "Fintech SDE-1 Technical Interview",
    category: "interview",
    priority: "high",
    dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    timeRemainingText: "3 days left",
    riskScore: 65,
    status: "HIGH",
    reason: "Whiteboard practices haven't started. Your current schedule is packed with 12 hours of secondary non-strategic tasks.",
    subtasks: [
      { id: "dl-2-sub-1", title: "Deep-dive into transactional double-entry ledger algorithms", estimatedMinutes: 90, completed: false },
      { id: "dl-2-sub-2", title: "Complete design pattern review for heavy concurrency", estimatedMinutes: 120, completed: false },
      { id: "dl-2-sub-3", title: "Do standard mock interview focusing on trade-offs under pressure", estimatedMinutes: 90, completed: false }
    ],
    outcomeA: "You enter the interview with cold sweat, confused about optimistic locking databases. You fumble standard design patterns, speak in disorganized fragments, and hear 'We've moved forward with other applicants.'",
    outcomeB: "AI blocks corporate meetings to establish 4 hours of raw database deep-work. You confidently discuss system scale, optimist locks, and transaction isolation tiers. The panel is highly impressed, offering you an instant second-round invite."
  },
  {
    id: "dl-3",
    title: "AWS Cloud Infrastructure Billing",
    category: "bill",
    priority: "high",
    dueDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    timeRemainingText: "1 day left",
    riskScore: 12,
    status: "SAFE",
    reason: "Transfer balance verified. Payment scheduling is automated to run 6 hours before expiry.",
    subtasks: [
      { id: "dl-3-sub-1", title: "Review cloud billing statements and check discount rates", estimatedMinutes: 15, completed: true },
      { id: "dl-3-sub-2", title: "Approve payment router transfer limit verification", estimatedMinutes: 10, completed: true }
    ],
    outcomeA: "Your account balance gets overdrawn, resulting in service interruption.",
    outcomeB: "Pre-scheduled automatic check detects balanced credit limit. Account retains green status instantly."
  }
];

export const DEFAULT_EVENTS: CalendarEvent[] = [
  { id: "ev-1", title: "Corporate Weekly Sync (Low Focus Value)", startTime: "10:00", endTime: "11:30" },
  { id: "ev-2", title: "Leisure Browsing & Social Feeds (Distraction Danger)", startTime: "13:00", endTime: "14:30" },
  { id: "ev-3", title: "Marketing Strategy Alignment (Can be deferred)", startTime: "15:00", endTime: "16:15" },
];

export const DEFAULT_GAMIFICATION: Gamification = {
  executionScore: 0,
  consistencyScore: 0,
  lifeMomentum: 0,
  streak: 0,
  rank: "Starter"
};
