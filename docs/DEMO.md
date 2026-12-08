# CampusPulse 3-Minute Hackathon Judge Demo Guide

Use this step-by-step walkthrough to demonstrate CampusPulse live in under 3 minutes.

## Pre-Flight (15 seconds)

1. Start the local server with `npm start` and open `http://localhost:3000`.
2. Confirm the sidebar footer status badge shows **AI: Gemini Live** (or **AI: Rules Fallback** if running without a `.env` key) and click **Reset Demo Data** if starting a fresh run.

## Minute 1 — Student Grievance Submission & AI-Assisted Triage

1. Ensure the role toggle in the sidebar (or mobile top bar) is set to **Student** (warm amber accent).
2. On **Grievances**, type a realistic campus hazard or click one of the quick-fill templates:
   - Title: `Broken AC sparking in Aryabhatta CSE Lab 204`
   - Location: `Aryabhatta CSE Block`
   - Description: `Sparks visible near wall socket during afternoon compiler lab session.`
3. Observe the live deterministic preview updating while typing (`Electrical & Safety`, safety multiplier, 4h SLA).
4. Click **Submit Grievance**. Notice:
   - `POST /api/ai` proposes `category`, `urgency`, and `sentiment`.
   - Deterministic rules lock in `Estate & Electrical Maintenance`, `safetyRisk = 3`, `SLA Target = 4h`, and `priorityScore`.
   - A new ticket card slides into the list with an accessible status toast.

## Minute 2 — Student Study Re-Planning & Attendance Guard

1. Switch to **Study Plan**.
   - Click a day button (e.g., **Mark Missed Day**) and click **Rebalance Plan**: remaining hours redistribute cleanly before upcoming deadlines while respecting daily hour capacity.
2. Switch to **Attendance**.
   - Inspect **CS301 (82.35% — Safe, can skip 3)** vs **CS302 (68.75% — Critical, must attend 8 consecutive)**.
   - Click **+1 Attended** on `CS302` to watch recovery math update live.

## Minute 3 — Admin Operations Switch, Triage Queue, Calendar & Cohort Export

1. Toggle the header switch from **Student** to **Admin**.
   - Notice the smooth transition to deep teal `#0E7490`, the `ADMIN MODE` badge replacing `Operations Suite` with zero layout shift, and updated Admin tabs (**Triage Queue**, **Academic Calendar**, **Attendance Overview**, **Analytics**).
2. In **Triage Queue**:
   - Click the top priority card (breached active tickets surface first; `GRV-901` has Priority `15`, `GRV-909` shows `3x` repeat-hotspot boost).
   - Update status to **In Progress**, add an admin note, and save.
3. Switch to **Academic Calendar**, add or publish an exam date (or click **Publish to Study Plans**), then switch back to Student **Study Plan** to show the event bus propagating deadlines without cross-module imports.
4. Open **Attendance Overview** and click **Export At-Risk CSV** (exports anonymized cohort roll numbers with CSV formula-injection protection), then finish on **Analytics** displaying the **Campus Health Score (45 / Needs Attention)** penalty breakdown.
