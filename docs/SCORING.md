# Deterministic Scoring & Scheduling Formulas

Every quantitative metric, SLA deadline, attendance calculation, study allocation, and campus health grade in CampusPulse is implemented as a deterministic pure function in `shared/` or `modules/*/logic/`. AI output never overrides mathematical checks.

---

## 1. Grievance Priority & SLA Rules (`shared/grievance-rules.js`)

### Priority Score

$$\text{priorityScore} = \text{urgency} \times \text{safetyRisk} \times \text{repeatCount}$$

- `urgency`: clamped integer `1..5` (proposed by AI or rule classifier).
- `safetyRisk`: deterministic multiplier `1..3` (`3` for electrical/fire/shock/harassment/dark-path keywords; `2` for Campus Security, Electrical & Safety category, or contamination/slip keywords; `1` otherwise).
- `repeatCount`: `1 +` count of other unresolved tickets sharing exact `location` and `category`.

### SLA Target Hours (`shared/config.js`)

| Condition | Target SLA |
| --- | --- |
| `urgency >= 5` OR `safetyRisk >= 3` | `4h` (`CRITICAL`) |
| `urgency === 4` | `12h` (`HIGH`) |
| `urgency === 3` | `24h` (`MEDIUM`) |
| `urgency <= 2` | `48h` (`LOW`) |

Queue sorting order (`sortAdminTriageQueue`):
1. Unresolved tickets before Resolved tickets.
2. Within Active: SLA Breached first (`elapsedHours > targetHours`).
3. Higher `priorityScore` first.
4. Older `createdAt` timestamp first.

### Worked Examples (`shared/seed.js`)

- **`GRV-901`** (*"Exposed sparking junction box near Block A stairwell"*, `Nilgiri Hostel - Block A`):
  - `urgency = 5`, `safetyRisk = 3`, `repeatCount = 1`
  - `priorityScore = 5 * 3 * 1 = 15`
  - `SLA Target = 4h`, `elapsedHours = 6h`, `remainingHours = -2h` -> **`SLA Breached`**
- **`GRV-909`** (*"Hostel Block A floor 3 Wi-Fi AP blinking red"*, `Nilgiri Hostel - Block A`):
  - `urgency = 4`, `safetyRisk = 1`, `repeatCount = 3` (2 matching open/in-progress `IT & Wi-Fi` tickets `GRV-903`, `GRV-910` at same hostel block)
  - `priorityScore = 4 * 1 * 3 = 12`
  - `SLA Target = 12h`, `elapsedHours = 9h`, `remainingHours = 3h` -> **`On Track`**

---

## 2. Campus Health Score (`modules/analytics/logic/analytics-logic.js`)

Starts at `100`, capped within `[0, 100]`, subtracting three bounded penalties:

$$\text{score} = \text{clamp}\big(100 - P_{\text{volume}} - P_{\text{resolution}} - P_{\text{hotspot}},\ 0,\ 100\big)$$

- **Volume Penalty** (max `35`): $\min\big(35,\ 4 \times \text{active} + 4 \times \text{breachedActive}\big)$
- **Resolution Time Penalty** (max `35`): `0` if `avgResolutionHours <= 8`, else $\min\big(35,\ \text{round}((\text{avgResolutionHours} - 8) \times 1.1)\big)$
- **Hotspot Penalty** (max `30`): $\min\big(30,\ 10 \times \text{highHotspots} + 4 \times \text{watchHotspots}\big)$

Grades: `>= 80` Healthy, `>= 60` Moderate, `>= 40` Needs Attention, `< 40` Critical.

### Worked Example (`shared/seed.js` baseline, 10 tickets)

- `active = 7`, `resolved = 3`, `breachedActive = 3`, `avgResolutionHours = 16.7`, `activeHotspots (High) = 1`, `watchHotspots = 0`
- $P_{\text{volume}} = \min(35,\ 7 \times 4 + 3 \times 4) = 35$
- $P_{\text{resolution}} = \min(35,\ \text{round}((16.7 - 8) \times 1.1)) = \min(35,\ 10) = 10$
- $P_{\text{hotspot}} = \min(30,\ 1 \times 10 + 0) = 10$
- **Campus Health Score:** `100 - 35 - 10 - 10 = 45` (**`Needs Attention`**)

---

## 3. Attendance Guard (`modules/attendance/logic/attendance-logic.js`)

Configurable institutional target $t \in [50, 95]$ (default `75%`), ratio $r = t / 100$:

- **Safe Skip Allowance** (when `currentPercent >= target`):

$$\text{canSkip} = \max\Big(0,\ \left\lfloor \frac{\text{attended}}{r} - \text{conducted} + 10^{-9} \right\rfloor\Big)$$

- **Consecutive Classes Needed to Recover** (when `currentPercent < target`):

$$\text{mustAttend} = \max\Big(1,\ \left\lceil \frac{r \cdot \text{conducted} - \text{attended}}{1 - r} - 10^{-9} \right\rceil\Big)$$

### Worked Examples (`shared/seed.js` at `target = 75%`, $r = 0.75$)

- **`CS301` (DBMS):** `28 / 34 = 82.35%` -> $\lfloor 28 / 0.75 - 34 \rfloor = \lfloor 37.333 - 34 \rfloor = 3$ skippable classes (**`Safe`**)
- **`CS302` (OS):** `22 / 32 = 68.75%` -> $\lceil (0.75 \times 32 - 22) / 0.25 \rceil = \lceil 2 / 0.25 \rceil = 8$ consecutive classes required (**`Critical`**)
- **`CS303` (CN):** `25 / 33 = 75.76%` -> $\lfloor 25 / 0.75 - 33 \rfloor = \lfloor 0.333 \rfloor = 0$ skippable classes (**`Borderline`**)

---

## 4. Study & Exam Planner Priority (`modules/planner/logic/planner-logic.js`)

For each remaining subject before exam/deadline on planning day $d$:

$$\text{priority} = \frac{12}{\max(0.5,\ \text{effectiveDays})} \times \big(1 + (\text{difficulty} - 1) \times 0.25\big) \times \big(1 + \min(1,\ \text{remainingHours} / 15)\big)$$

### Worked Example (`shared/seed.js`)

- **`CS301`** on `2026-12-08`: earliest target `deadlineDate = 2026-12-12` (`effectiveDays = 4`), `difficulty = 4`, `remainingHours = 14 - 4 = 10h`
- $(12 / 4) \times (1 + 3 \times 0.25) \times (1 + 10 / 15) = 3 \times 1.75 \times 1.6667 = \mathbf{8.75}$

---

## 5. Academic Calendar Workload & Clashes (`modules/calendar/logic/calendar-logic.js`)

- Exam weight = `3`, Assignment weight = `1`.
- Rolling 7-day window per class cohort sums event weights across `[day, day + 6]` across month and year boundaries (`isValidCalendarDate` rejects impossible dates like `2026-02-30`).
- Windows meeting or exceeding `threshold` (default `7`) trigger crunch-week alerts and suggest the nearest clash-free future date (`SUGGEST` up to 60 days ahead).
