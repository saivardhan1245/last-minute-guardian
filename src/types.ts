export interface Subtask {
  id: string;
  title: string;
  estimatedMinutes: number;
  completed: boolean;
  completedAt?: string;
}

export type DeadlineCategory = 'assignment' | 'interview' | 'bill' | 'project';
export type DeadlinePriority = 'low' | 'medium' | 'high';
export type RiskStatus = 'SAFE' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Deadline {
  id: string;
  title: string;
  category: DeadlineCategory;
  priority: DeadlinePriority;
  dueDate: string; // YYYY-MM-DD format or user text
  timeRemainingText: string;
  subtasks: Subtask[];
  riskScore: number;
  status: RiskStatus;
  reason: string;
  outcomeA?: string;
  outcomeB?: string;
  isCustom?: boolean;
}

export interface Gamification {
  executionScore: number;     // 0-100
  consistencyScore: number;   // 0-100
  lifeMomentum: number;       // 0-100
  streak: number;             // consecutive days
  rank: 'Procrastinator' | 'Starter' | 'Executor' | 'Achiever' | 'Finisher' | 'Legend';
}

export interface CalendarEvent {
  id: string;
  title: string;
  startTime: string; // HH:MM format or datetime
  endTime: string;
  isGuardianBlock?: boolean;
  date?: string; // YYYY-MM-DD
  completed?: boolean;
  completedAt?: string;
  deadlineId?: string;
  subtaskId?: string;
}

export interface RescuePlan {
  focusBlocks: {
    timeSlot: string;
    target: string;
    duration: string;
    startTime?: string;
    endTime?: string;
  }[];
  draftEmail: string;
  eliminatedDistractions: string[];
  recoveredHours: number;
}
