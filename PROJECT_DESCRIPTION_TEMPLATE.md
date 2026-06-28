# Project Submission: Guardian AI - Autonomic Task Scheduler

Below is the complete, professional draft for your submission. You can copy and paste this content directly into your Google Doc, replace the placeholders with your links, and submit!

---

# PROJECT DESCRIPTION DOCUMENT: GUARDIAN AI

## 1. Problem Statement Selected
**Cognitive Fatigue, Plan Abandonment, and the "Inaccurate Calendar" Trap**

In today's fast-paced digital world, students and developers face a significant productivity gap: **Plan Abandonment**. When a user schedules focus blocks on a calendar and misses just a single session due to unexpected delays, meetings, or distraction, their entire planning structure becomes inaccurate. 
*   **Manual Overhead**: Reorganizing 10+ sequential milestones across several days is tedious and cognitively exhausting, leading users to completely abandon their productivity systems.
*   **Static Risk Indices**: Traditional tools fail to warn users when their remaining calendar space is mathematically insufficient to complete their upcoming deadlines.
*   **The Mocking Loop**: Existing planners rely on artificial, hardcoded structures, generic milestone templates, and mock data that disconnect the user from real progress.

---

## 2. Solution Overview
**Guardian AI: The Autonomic, Zero-Overhead Schedule Recovery System**

Guardian AI is a full-stack, highly responsive, gamified task planner that acts as a smart assistant to keep plans realistic. It dynamically calculates scheduling risk in real time and automatically recovers and rebuilds calendar plans when focus sessions are missed.

Guardian AI acts as an **autonomic system**:
1.  **Durable Cloud Synchronization**: Seamlessly integrates with **Firebase Firestore** to persist real-time task checkmarks, milestones, and calendar slots.
2.  **Deterministic Chronological Solvers**: Maps calendars, merges busy intervals, clamps work within healthy waking hours (`08:00 AM - 10:00 PM`), and identifies genuine free slots without overlapping existing meetings or classes.
3.  **Automatic Rescheduling Engine**: Evaluates missed focus blocks, automatically shifts incomplete work, dynamically recalculates risk scores, and provides the user with 1-click recovery modes (Minor, Moderate, Major) to keep plans aligned.

---

## 3. Key Features

*   **⚡ Autonomic Rescheduling (Auto-Reschedule)**:
    *   **Missed Task Detection**: Scans calendar slots and detects when a scheduled focus block passes without completion or when milestones remain unfinished after their scheduled times.
    *   **3 Intelligent Recovery Modes**:
        *   *Minor Delay*: Relocates only the specific missed task to the next available free gap on the calendar.
        *   *Moderate Delay*: Sequentially reorders and packs all upcoming focus blocks based on deadline urgency.
        *   *Major Delay*: Deletes unfinished upcoming blocks and completely rebuilds the focus plan from scratch.
    *   **Transparency Logs**: Explicitly tells the user *why* a block was moved (e.g., *"Moved to June 24 at 10:00 AM because your calendar is fully booked today with sync meetings"*).
    *   **Interactive User Controls**: Allows users to *✓ Accept Plan*, *Adjust Time* (via inline inputs), or *Ignore Suggestion*, ensuring they remain in complete control.
*   **📊 Dynamic Schedule Risk Recalculation**:
    *   Risk level (1-99%) and status categories (`SAFE`, `MEDIUM`, `HIGH`, `CRITICAL`) update dynamically based on days remaining, estimated workload, and **Active Protection Factors** (scheduled calendar focus blocks reduce overall risk).
*   **🤖 Smart Task Deconstruction (Anti-AI-Slop Engine)**:
    *   Deconstructs raw inputs into 4-5 actionable subtasks using **Gemini 3.5 Flash**. 
    *   Implements a hardened procedural deconstruction that detects specific academic topics (e.g., "DBMS Exam" generates database normalization and SQL JOIN milestones, avoiding generic templates) and ensures 100% unique subtask titles.
*   **🎙️ cached Accountability Twin Speech**:
    *   Uses **Gemini 3.5 Flash** to offer contextual, motivational coaching. To optimize network usage and avoid API limit exhaustion, subsequent active card selections retrieve responses instantly from a local speech cache.
*   **🕹️ Aesthetic Brutalist Gamification**:
    *   Translates dull checklist work into an elegant combat dashboard tracking streak counts, completed task metrics, buffer scores, and leveling ranks (e.g., "Starter" to "Master Planner").

---

## 4. Technologies Used
*   **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4 (Modern Utility-first architecture), Motion (smooth fluid layouts & transitions), Lucide-React Icons.
*   **Backend**: Node.js, Express, ESBuild (bundles TypeScript to a self-contained `.cjs` module to bypass Node relative imports).
*   **Database & Auth**: Google Firebase Client SDK.

---

## 5. Google Technologies Utilized

1.  **Google Cloud Run**: Hosts and deploys the full-stack container application on Google Cloud, handling traffic routing to Port `3000` via the Nginx reverse-proxy layer.
2.  **Firebase Firestore**: Serves as the primary, high-performance database. All deadlines, milestones, calendar events, and gamification profiles survive browser refreshes, logouts, and sessions.
3.  **Firebase Authentication**: Secures pilot identities via standard Zero-Trust security rules and state subscriptions.
4.  **Gemini API (models/gemini-3.5-flash)**: Powering both:
    *   *Task Deconstruction*: Real-time deconstruction prompts with rigid formatting rules.
    *   *AI Twin Coaching*: Emotional support and focus triggers to combat distraction.
