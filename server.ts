import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

// Lazy safe initialization of Gemini client to prevent startup crash if API key is missing
let aiInstance: any = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  if (!aiInstance) {
    aiInstance = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiInstance;
}

const app = express();
const PORT = 3000;

app.use(express.json());

// Endpoint 1: Plan Goal -> Breakdown into Subtasks
app.post("/api/ai/plan-goal", async (req, res) => {
  const { rawText, title: bodyTitle, category: bodyCategory, dueDate: bodyDueDate } = req.body;
  const rawInput = rawText || bodyTitle;
  if (!rawInput) {
    return res.status(400).json({ error: "Input text is required" });
  }

  const ai = getGeminiClient();
  if (ai) {
    try {
      const todayISO = new Date().toISOString().split("T")[0];
      const todayString = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
      
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: `You are a smart productivity assistant. The user input is: "${rawInput}"
Extract the 'title', 'dueDate', 'priority', and 'category' from this input, and deconstruct the task into exactly 4-5 sequential actionable subtasks with realistic completion durations (in minutes).

IMPORTANT CONSTRAINT:
1. Generate highly relevant and customized subtasks of type assignment, interview, bill, or project. You MUST STRICTLY AVOID using generic templates or placeholders.
2. Specifically, if the task is an Exam, Midterm, Quiz, or Test (e.g. 'DBMS Exam'), make sure to return highly relevant studying, revision, exam prep, mock query, schema theory and recall subtasks; do NOT return project-oriented milestones (such as 'Write first draft of main requirements' or code implementation).
3. If the task is 'Interview Prep' or similar, return company research and behavioral rehearsal, not homework assignments. If the task is a Project, return actual design, implementation, and deployment milestones, not studies/exam study blocks.
4. Ensure there are absolutely NO duplicate subtask titles generated.

Today's current date is ${todayString} representing YYYY-MM-DD as ${todayISO}.
- If the user specifies or implies a deadline (like "on July 5" or "by Friday"), calculate the correct YYYY-MM-DD and set as 'dueDate'. Otherwise, default 'dueDate' to 3 days from today (${new Date(Date.now() + 3*24*60*60*1000).toISOString().split("T")[0]}).
- Set 'priority' to one of: "low" | "medium" | "high" (infer based on urgency or default to "medium").
- Set 'category' to one of: "assignment" | "interview" | "bill" | "project" (infer based on nature of the task).

Return JSON output with this exact schema:
{
  "title": "Clean concise task title",
  "dueDate": "YYYY-MM-DD",
  "priority": "low" | "medium" | "high",
  "category": "assignment" | "interview" | "bill" | "project",
  "subtasks": [
    {
      "id": "sub-1",
      "title": "Actionable task step text here",
      "estimatedMinutes": 60,
      "completed": false
    }
  ]
}`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              dueDate: { type: Type.STRING },
              priority: { type: Type.STRING, enum: ["low", "medium", "high"] },
              category: { type: Type.STRING, enum: ["assignment", "interview", "bill", "project"] },
              subtasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    estimatedMinutes: { type: Type.NUMBER },
                    completed: { type: Type.BOOLEAN }
                  },
                  required: ["id", "title", "estimatedMinutes", "completed"]
                }
              }
            },
            required: ["title", "dueDate", "priority", "category", "subtasks"]
          }
        }
      });

      const text = response.text;
      if (text) {
        return res.json(JSON.parse(text));
      }
    } catch (err: any) {
      console.error("Gemini failed, using smart fallback logic:", err);
    }
  }

  // Smart Procedural Fallback Engine (runs if API key is missing or fails)
  const now = new Date();
  let extractedTitle = rawInput;
  let dueDate = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
  let priority: "low" | "medium" | "high" = "medium";
  let category: "assignment" | "interview" | "bill" | "project" = "project";

  const lower = rawInput.toLowerCase();
  
  // Decide category
  if (lower.includes("interview") || lower.includes("google") || lower.includes("flipkart") || lower.includes("sde")) {
    category = "interview";
    priority = "high";
  } else if (lower.includes("bill") || lower.includes("pay") || lower.includes("rent") || lower.includes("finance")) {
    category = "bill";
    priority = "high";
  } else if (lower.includes("homework") || lower.includes("assignment") || lower.includes("submit") || lower.includes("class") || lower.includes("exam") || lower.includes("test") || lower.includes("quiz") || lower.includes("midterm")) {
    category = "assignment";
    priority = "medium";
  }

  if (lower.includes("urgent") || lower.includes("asap") || lower.includes("high-focus")) {
    priority = "high";
  } else if (lower.includes("low") || lower.includes("minor")) {
    priority = "low";
  }

  // Extract date keyword like "on July 5" or "on 5 July" or "by July 5"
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

  // Clean the title from "on july 5"
  let cleanTitle = rawInput.replace(/(?:on|by)\s+[a-z]+\s+\d+/i, "").trim();
  if (cleanTitle.length > 0) {
    extractedTitle = cleanTitle;
  }

  // Hardened procedural task-type deconstruction to guarantee NO leak of non-derived milestones
  let customized: any[] = [];
  
  if (lower.includes("exam") || lower.includes("test") || lower.includes("quiz") || lower.includes("midterm")) {
    if (lower.includes("dbms") || lower.includes("database") || lower.includes("sql")) {
      customized = [
        { id: "sub-1", title: "Review relational modeling, DB schemas, and SQL normalization theory", estimatedMinutes: 90, completed: false },
        { id: "sub-2", title: "Practice complex SQL queries (multi-table JOINs, subqueries, group bys)", estimatedMinutes: 120, completed: false },
        { id: "sub-3", title: "Revise transaction isolation states, ACID laws, and WAL mechanisms", estimatedMinutes: 90, completed: false },
        { id: "sub-4", title: "Solve previous years' DBMS exam papers and analyze SQL queries", estimatedMinutes: 120, completed: false }
      ];
    } else {
      customized = [
        { id: "sub-1", title: "Review chapter highlights, syllabus constraints, and lecture slides", estimatedMinutes: 90, completed: false },
        { id: "sub-2", title: "Construct memorization cards for active recall and concept revision", estimatedMinutes: 60, completed: false },
        { id: "sub-3", title: "Re-solve incorrectly answered homework sheet problems", estimatedMinutes: 90, completed: false },
        { id: "sub-4", title: "Attempt complete mock exam sheet under timed clock parameters", estimatedMinutes: 120, completed: false }
      ];
    }
  } else if (category === "interview") {
    customized = [
      { id: "sub-1", title: "Deconstruct hiring team's panel background and company core model", estimatedMinutes: 60, completed: false },
      { id: "sub-2", title: "Solve target coding pattern challenges and technical architectures", estimatedMinutes: 155, completed: false },
      { id: "sub-3", title: "Conduct dry voice run solving STAR behavioral questions out loud", estimatedMinutes: 90, completed: false },
      { id: "sub-4", title: "Verify conference link, microphone feeds, and silent setup layout", estimatedMinutes: 30, completed: false }
    ];
  } else if (category === "bill") {
    customized = [
      { id: "sub-1", title: "Review incoming statement and verify total account charges", estimatedMinutes: 15, completed: false },
      { id: "sub-2", title: "Verify liquid credit balance constraints on target bank route", estimatedMinutes: 15, completed: false },
      { id: "sub-3", title: "Execute absolute secure payment transfer through authorization portal", estimatedMinutes: 15, completed: false },
      { id: "sub-4", title: "Download final digital payment certificate for accounting records", estimatedMinutes: 10, completed: false }
    ];
  } else if (category === "assignment") {
    customized = [
      { id: "sub-1", title: "Thoroughly review homework constraints and rubric checkmarks", estimatedMinutes: 60, completed: false },
      { id: "sub-2", title: "Draft core solution guidelines and construct answers block", estimatedMinutes: 140, completed: false },
      { id: "sub-3", title: "Verify outputs against provided homework test cases", estimatedMinutes: 90, completed: false },
      { id: "sub-4", title: "Pack target submission deliverables and upload to class platform", estimatedMinutes: 45, completed: false }
    ];
  } else {
    // Project / Project work
    customized = [
      { id: "sub-1", title: "Establish file structure layout, framework hooks, and data models", estimatedMinutes: 90, completed: false },
      { id: "sub-2", title: "Write core application views and bind state handlers", estimatedMinutes: 180, completed: false },
      { id: "sub-3", title: "Construct test scripts and solve reported performance errors", estimatedMinutes: 120, completed: false },
      { id: "sub-4", title: "Run final production build checks and trigger deployment hook", estimatedMinutes: 60, completed: false }
    ];
  }

  res.json({
    title: extractedTitle,
    dueDate,
    priority,
    category,
    subtasks: customized
  });
});

// Endpoint 2: Analyze Risk & Future Self Simulator (Outcome A vs B)
app.post("/api/ai/analyze-risk", async (req, res) => {
  const { title, category, dueDate, calendarHours, subtasks } = req.body;
  if (!title) {
    return res.status(400).json({ error: "Title is required" });
  }

  const hoursNeeded = Math.ceil((subtasks || []).reduce((acc: number, curr: any) => acc + (curr.estimatedMinutes || 60), 0) / 60) || 4;
  const availHours = calendarHours || 5;

  const ai = getGeminiClient();
  if (ai) {
    try {
      const prompt = `Analyze failure risk for this deadline:
Deadline Title: "${title}"
Category: "${category || "General"}"
Due Date: "${dueDate || "In 3 Days"}"
Estimated High-Focus Hours Needed: ${hoursNeeded}
Actual Free Calendar Slots: ${availHours} hrs

Calculate failure probability (0-100) based on hours needed vs actual slots, and draft "Future Self Simulator" scenarios:
1. Outcome A (Procrastinating/No-Guardian): What happens if they continue neglecting this? (be vivid, realistic, stressful).
2. Outcome B (Guardian-Activated): What happens if they follow the active rescue plan? (be empowering, highlight relief/success).

Return JSON output with this schema:
{
  "riskScore": number,
  "status": "SAFE" | "MEDIUM" | "HIGH" | "CRITICAL",
  "reason": "Clear context reason",
  "requiredHours": number,
  "outcomeA": "Vivid narrative of failure",
  "outcomeB": "Vivid narrative of success"
}`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              riskScore: { type: Type.NUMBER },
              status: { type: Type.STRING, enum: ["SAFE", "MEDIUM", "HIGH", "CRITICAL"] },
              reason: { type: Type.STRING },
              requiredHours: { type: Type.NUMBER },
              outcomeA: { type: Type.STRING },
              outcomeB: { type: Type.STRING }
            },
            required: ["riskScore", "status", "reason", "requiredHours", "outcomeA", "outcomeB"]
          }
        }
      });

      const text = response.text;
      if (text) {
        return res.json(JSON.parse(text));
      }
    } catch (err: any) {
      console.error("Gemini risk analysis failed, utilizing procedural model:", err);
    }
  }

  // Procedural Fallback Risk Calculator
  let calcScore = 15;
  if (hoursNeeded > availHours) {
    const ratio = hoursNeeded / (availHours || 0.5);
    calcScore = Math.min(98, Math.round(50 + (ratio - 1) * 35));
  } else {
    calcScore = Math.round((hoursNeeded / (availHours || 8)) * 30);
  }

  let status: "SAFE" | "MEDIUM" | "HIGH" | "CRITICAL" = "SAFE";
  if (calcScore >= 80) status = "CRITICAL";
  else if (calcScore >= 55) status = "HIGH";
  else if (calcScore >= 30) status = "MEDIUM";

  let reason = "You have plenty of free slots to finish this on time.";
  if (status === "CRITICAL") {
    reason = "You have less free time scheduled than you need to finish this.";
  } else if (status === "HIGH") {
    reason = "Your schedule is very tight. Try to clear out some distraction blocks.";
  } else if (status === "MEDIUM") {
    reason = "Schedule is a bit busy, but you can easily finish if you start soon.";
  }

  const outcomeA = `If you don't make a plan, you might end up rushing at the last minute. This usually leads to last-minute stress, missing small details, and a scramble to turn it in before the deadline.`;
  const outcomeB = `If you follow this plan, you'll tackle the biggest steps first during your free slots. You'll complete everything well ahead of time, get a good night's sleep, and enjoy a completely stress-free weekend.`;

  res.json({
    riskScore: calcScore,
    status,
    reason,
    requiredHours: hoursNeeded,
    outcomeA,
    outcomeB
  });
});

// Helper functions for real calendar gap calculation & focus blocks allocation
interface CalendarInterval {
  start: number; // minutes from midnight
  end: number;
}

function parseTimeToMinutes(timeStr: string): number {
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

function formatMinutesToTime(mins: number): string {
  const hrs = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return `${hrs.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

function calculateFreeGaps(events: any[]): { startMin: number; endMin: number; startStr: string; endStr: string; durationMins: number }[] {
  const dayStart = 8 * 60; // 08:00
  const dayEnd = 22 * 60;  // 22:00

  const intervals: CalendarInterval[] = [];
  for (const ev of (events || [])) {
    const start = parseTimeToMinutes(ev.startTime);
    const end = parseTimeToMinutes(ev.endTime);
    if (start < end) {
      intervals.push({ start, end });
    }
  }

  intervals.sort((a, b) => a.start - b.start);

  const merged: CalendarInterval[] = [];
  for (const interval of intervals) {
    if (merged.length === 0) {
      merged.push(interval);
    } else {
      const last = merged[merged.length - 1];
      if (interval.start <= last.end) {
        last.end = Math.max(last.end, interval.end);
      } else {
        merged.push(interval);
      }
    }
  }

  const gaps: { startMin: number; endMin: number; startStr: string; endStr: string; durationMins: number }[] = [];
  let currentPos = dayStart;

  for (const block of merged) {
    if (block.start > currentPos) {
      const gStart = Math.max(dayStart, currentPos);
      const gEnd = Math.min(dayEnd, block.start);
      if (gEnd > gStart) {
        gaps.push({
          startMin: gStart,
          endMin: gEnd,
          startStr: formatMinutesToTime(gStart),
          endStr: formatMinutesToTime(gEnd),
          durationMins: gEnd - gStart
        });
      }
    }
    currentPos = Math.max(currentPos, block.end);
  }

  if (currentPos < dayEnd) {
    gaps.push({
      startMin: currentPos,
      endMin: dayEnd,
      startStr: formatMinutesToTime(currentPos),
      endStr: formatMinutesToTime(dayEnd),
      durationMins: dayEnd - currentPos
    });
  }

  return gaps;
}

interface ScheduledFocusBlock {
  timeSlot: string;
  target: string;
  duration: string;
  startTime: string;
  endTime: string;
}

function allocateFocusBlocks(
  gaps: { startMin: number; endMin: number; startStr: string; endStr: string; durationMins: number }[],
  uncompletedSubtasks: { deadlineTitle: string; subtaskTitle: string; durationMins: number }[]
): ScheduledFocusBlock[] {
  const blocks: ScheduledFocusBlock[] = [];
  const activeGaps = gaps.map(g => ({ ...g, currentPointer: g.startMin }));

  for (const sub of uncompletedSubtasks) {
    const required = sub.durationMins;
    let allocated = false;
    for (const gap of activeGaps) {
      const available = gap.endMin - gap.currentPointer;
      if (available >= 15) {
        const blockDuration = Math.min(required, available);
        const blockStart = gap.currentPointer;
        const blockEnd = blockStart + blockDuration;
        
        gap.currentPointer = blockEnd;
        
        const startStr = formatMinutesToTime(blockStart);
        const endStr = formatMinutesToTime(blockEnd);
        
        blocks.push({
          timeSlot: `Today ${startStr} - ${endStr}`,
          target: `${sub.deadlineTitle}: ${sub.subtaskTitle}`,
          duration: `${(blockDuration / 60).toFixed(1)}h`,
          startTime: startStr,
          endTime: endStr
        });
        
        allocated = true;
        break;
      }
    }
    if (!allocated) {
      break;
    }
  }

  return blocks;
}

// Endpoint 3: Save My Week (Rescue Mode Engine)
app.post("/api/ai/rescue-week", async (req, res) => {
  const { deadlines, events } = req.body;
  
  // Acknowledge actual deadlines (Risk status !== SAFE) and active uncompleted subtask durations
  const activeDeadlines = (deadlines || []).filter((d: any) => d.status !== "SAFE");
  const uncompletedSubtasks: { deadlineTitle: string; subtaskTitle: string; durationMins: number }[] = [];
  
  for (const dl of activeDeadlines) {
    const stList = dl.subtasks || [];
    for (const st of stList) {
      if (!st.completed) {
        uncompletedSubtasks.push({
          deadlineTitle: dl.title,
          subtaskTitle: st.title,
          durationMins: st.estimatedMinutes || 60
        });
      }
    }
  }

  // Calculate actual free gaps from true Firestore events (waking interval 08:00 - 22:00)
  const gaps = calculateFreeGaps(events || []);

  // Map focus blocks purely from actual free time
  const focusBlocks = allocateFocusBlocks(gaps, uncompletedSubtasks);

  // Calculate total focus hours recovered
  const totalMins = focusBlocks.reduce((acc, b) => {
    const parts = b.duration.replace("h", "");
    return acc + parseFloat(parts) * 60;
  }, 0);
  const recoveredHours = Math.round((totalMins / 60) * 10) / 10 || 4;

  const deadlinesSummary = activeDeadlines.map((d: any) => {
    const hours = Math.ceil((d.subtasks || []).reduce((acc: number, curr: any) => acc + (curr.estimatedMinutes || 60), 0) / 60);
    return `- "${d.title}" (${d.category}, Risk: ${d.riskScore}%, Hours Needed: ${hours})`;
  }).join("\n");

  const ai = getGeminiClient();
  if (ai) {
    try {
      const prompt = `You are the RECOVERY AGENT in a Multi-Agent system called Deadline Guardian.
A user has severe calendar deficits and needs to rescue their week to focus on these active deadlines:
${deadlinesSummary}

We have calculated their actual available gaps from their calendar and successfully scheduled these deep-focus sessions for them:
${focusBlocks.map(b => `- ${b.timeSlot}: ${b.target}`).join("\n")}

Draft:
1. A polite, highly strategic deferral/request email to postpone a secondary general meeting or client item to buy them an extra 24-48 hours. Make the style highly professional and tailored to their specific active deadlines if relevant. Keep it under 150 words.
2. A list of exactly 3 low-priority habits, digital distractions, or secondary meetings that they should eliminate today to protect these focus windows.

Return JSON output with this schema:
{
  "draftEmail": "Polite postponement email draft",
  "eliminatedDistractions": ["Distraction 1", "Distraction 2", "Distraction 3"]
}`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              draftEmail: { type: Type.STRING },
              eliminatedDistractions: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              }
            },
            required: ["draftEmail", "eliminatedDistractions"]
          }
        }
      });

      const text = response.text;
      if (text) {
        const result = JSON.parse(text);
        return res.json({
          focusBlocks,
          draftEmail: result.draftEmail,
          eliminatedDistractions: result.eliminatedDistractions,
          recoveredHours
        });
      }
    } catch (err: any) {
      console.error("Rescue Week Gemini call failed, using heuristic rescue plan:", err);
    }
  }

  // Fallback draft email using real input details
  const firstActiveTitle = activeDeadlines[0]?.title || "important goals";
  const draftEmail = `Subject: Rescheduling tomorrow's sync

Hi Team,

I have an important deadline for "${firstActiveTitle}" coming up and want to make sure I finish it on time. Would it be possible to reschedule tomorrow's meeting to Thursday or Friday instead?

Thanks for understanding!

Best,
[Your Name]`;

  const eliminatedDistractions = [
    "Rescheduled non-urgent sync meetings.",
    "Muted phone and laptop notifications.",
    "Postponed minor tasks until next week."
  ];

  res.json({
    focusBlocks,
    draftEmail,
    eliminatedDistractions,
    recoveredHours
  });
});

// Endpoint 4: Accountability Twin (Virtual Future You)
app.post("/api/ai/accountability-twin", async (req, res) => {
  const { title, riskScore } = req.body;
  
  const ai = getGeminiClient();
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: `You are the ACCOUNTABILITY TWIN in a platform called "Deadline Guardian".
Your persona: A deeply committed, wise, humorous, and incredibly direct future version of the user. You speak with high emotional weight, showing them we are on their side but refuse to see them procrastinate another minute.
Deadline: "${title || "important application"}"
Current Failure Risk Probability: ${riskScore || 50}%

Produce a sharp, memorable, 3-sentence confrontation confronting the user about why they are postponing this, reminding them of how much their goals and dream opportunities matter. Keep it direct, crisp, and conversational.`,
      });
      const text = response.text;
      if (text) {
        return res.json({ message: text.trim() });
      }
    } catch (err) {
      console.error("Accountability twin failed, utilizing heuristic twin:", err);
    }
  }

  const messages = [
    `Let's put away the distractions for just a bit, take a deep breath, and do the next simple step now. We both know how much this actually matters.`,
    `We want to avoid that rushed feeling at 11:59 PM. Let's do ourselves a favor and get just 30 minutes of work done right now.`,
    `You have a clear list of what needs to be done. No excuses today—let's open our task list and get a quick, easy win right now.`
  ];
  
  const selected = messages[Math.floor(Math.random() * messages.length)];
  res.json({ message: selected });
});

// Vite middleware setup or Static Server
async function main() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Standard production hosting
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Deadline Guardian Server running exclusively on port ${PORT}`);
  });
}

main().catch(err => {
  console.error("Framer startup error:", err);
});
