import { loadState, updateStateSlice } from '../../../shared/storage.js';
import { appEventBus } from '../../../shared/event-bus.js';
import { callSharedAi } from '../../../shared/ai-client.js';
import { animateKpiCounts, showToast } from '../../../shared/ui-motion.js';
import { escapeHtml, generateId, toIsoDate } from '../../../shared/utils.js';
import {
  validateSubjectInput,
  generateStudyPlan,
  toggleMissedDate,
  logSubjectProgress,
  syncAdminPublishedEvents
} from '../logic/planner-logic.js';

const ICONS = {
  books: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  clock: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  cal: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
  alert: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  check: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
  spark: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9 12 2"/></svg>`
};

export function mountPlannerModule(container, { announce }) {
  let formError = '';
  let aiTip = '';
  let loadingTip = false;
  let prevSignatures = null;
  let shouldHighlightChanges = false;

  function syncPublishedIfNeeded(publishedEvents) {
    const state = loadState();
    const eventsToSync = Array.isArray(publishedEvents)
      ? publishedEvents
      : state.publishedCalendarEvents || [];
    if (eventsToSync.length === 0 && !state.planner.subjects.some((s) => s.publishedByAdmin)) {
      return state;
    }
    const synced = syncAdminPublishedEvents(state.planner.subjects, eventsToSync);
    if (JSON.stringify(synced) !== JSON.stringify(state.planner.subjects)) {
      return updateStateSlice('planner', (p) => ({ ...p, subjects: synced }));
    }
    return state;
  }

  function render() {
    const state = syncPublishedIfNeeded();
    const planner = state.planner;
    const startDate = planner.startDate || toIsoDate();
    const plan = generateStudyPlan({
      subjects: planner.subjects,
      dailyHours: planner.dailyHours,
      startDate,
      missedDates: planner.missedDates || [],
      horizonDays: 10
    });

    const nextExam = [...planner.subjects].sort((a, b) => a.examDate.localeCompare(b.examDate))[0];
    const missedCount = (planner.missedDates || []).length;

    const currentSignatures = new Map(
      plan.days.map((d) => [
        d.date,
        `${d.isMissed ? 'M' : 'A'}:${d.totalAllocatedHours}:${d.blocks.map((b) => `${b.code}=${b.hours}`).join(',')}`
      ])
    );
    const changedDates = new Set();
    if (shouldHighlightChanges && prevSignatures) {
      for (const [date, sig] of currentSignatures.entries()) {
        if (prevSignatures.get(date) !== sig) changedDates.add(date);
      }
    }
    prevSignatures = currentSignatures;
    shouldHighlightChanges = false;

    container.innerHTML = `
      <header class="module-header">
        <div class="module-header-copy">
          <h1 class="page-title" tabindex="-1">Study &amp; Exam Planner</h1>
          <p>Priority-weighted daily study schedule driven by exam proximity, assignment deadlines, difficulty, and remaining workload.</p>
        </div>
        <div class="header-actions">
          <div class="filter-bar">
            <label for="planner-daily-hours" class="small-text"><strong>Daily Capacity (h):</strong></label>
            <input id="planner-daily-hours" class="compact-number" type="number" min="1" max="14" step="0.5" value="${planner.dailyHours}" />
            <button type="button" id="planner-ai-tip-btn" class="btn btn-primary" ${loadingTip ? 'disabled' : ''}>
              ${ICONS.spark}
              <span>${loadingTip ? 'Generating Tip...' : 'Get Focus Tip'}</span>
            </button>
          </div>
        </div>
      </header>

      <section class="kpi-grid" aria-label="Study planner summary">
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Active Subjects</span>${ICONS.books}</div>
          <strong class="kpi-value">${planner.subjects.length}</strong>
          <span class="kpi-micro">${nextExam ? `Next exam: ${escapeHtml(nextExam.code)} (${escapeHtml(nextExam.examDate)})` : 'No exams queued'}</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Remaining Workload</span>${ICONS.clock}</div>
          <strong class="kpi-value">${plan.totalRemainingHours}h</strong>
          <span class="kpi-micro">Across all active courses</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Planned (10 Days)</span>${ICONS.cal}</div>
          <strong class="kpi-value">${plan.totalPlannedHours}h</strong>
          <span class="kpi-micro">Capacity: ${planner.dailyHours}h / day</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Missed Days Marked</span>${ICONS.clock}</div>
          <strong class="kpi-value ${missedCount > 0 ? 'text-danger' : ''}">${missedCount}</strong>
          <span class="kpi-micro">${missedCount > 0 ? 'Workload auto-shifted ahead' : 'Schedule on track'}</span>
        </div>
      </section>

      ${loadingTip ? `
        <div class="panel panel-loading" role="status" aria-live="polite">
          <span class="spinner" aria-hidden="true"></span>
          <div>
            <strong>Generating study focus recommendation...</strong>
            <p class="small-text muted mt-1">Reviewing upcoming exam dates and remaining study hours.</p>
          </div>
        </div>
      ` : ''}

      ${aiTip ? `
        <div class="panel panel-highlight" role="status" aria-live="polite">
          <strong>Study Focus Recommendation</strong>
          <p class="small-text mt-1">${escapeHtml(aiTip)}</p>
        </div>
      ` : ''}

      <div class="two-col-layout">
        <section class="panel" aria-labelledby="planner-subjects-heading">
          <h2 id="planner-subjects-heading">Subjects &amp; Deadlines</h2>
          ${planner.subjects.length === 0 ? `
            <div class="empty-state">
              <p class="small-text">No subjects added yet. Add a course below to generate your study plan.</p>
            </div>
          ` : `
            <div class="table-scroll" tabindex="0" aria-label="Subjects and deadlines table">
              <table class="data-table responsive-table" role="table">
                <thead role="rowgroup">
                  <tr role="row">
                    <th scope="col" role="columnheader">Course</th>
                    <th scope="col" role="columnheader">Exam</th>
                    <th scope="col" role="columnheader">Difficulty</th>
                    <th scope="col" role="columnheader">Progress</th>
                    <th scope="col" role="columnheader">Actions</th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  ${planner.subjects.map((s) => `
                    <tr role="row">
                      <td role="cell" data-label="Course">
                        <span class="ticket-id">${escapeHtml(s.code)}</span>
                        ${s.publishedByAdmin ? `<span class="badge badge-info ml-1">Published by admin</span>` : ''}
                        <br />
                        <span class="small-text">${escapeHtml(s.name)}</span>
                      </td>
                      <td role="cell" data-label="Exam"><span class="mono-ts">${escapeHtml(s.examDate)}</span><br /><span class="field-hint mono-ts">DL: ${escapeHtml(s.deadlineDate)}</span></td>
                      <td role="cell" data-label="Difficulty">${s.difficulty}/5</td>
                      <td role="cell" data-label="Progress">${s.completedHours} / ${s.estimatedHours}h</td>
                      <td role="cell" data-label="Actions">
                        <div class="badge-group">
                          <button type="button" class="btn btn-secondary btn-sm" data-log-id="${escapeHtml(s.id)}"
                            ${s.completedHours >= s.estimatedHours ? 'disabled' : ''}>+1h Done</button>
                          <button type="button" class="btn btn-ghost btn-sm" data-del-id="${escapeHtml(s.id)}">Remove</button>
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}

          <h3 class="section-subhead">Add Subject / Exam Target</h3>
          <form id="planner-add-form" novalidate class="stack-form">
            <div class="inline-grid">
              <div class="field">
                <label for="sub-code">Course Code <span class="required">*</span></label>
                <input id="sub-code" name="code" type="text" maxlength="16" required ${formError ? 'aria-describedby="planner-form-error"' : ''} placeholder="CS306" />
              </div>
              <div class="field">
                <label for="sub-name">Subject Name <span class="required">*</span></label>
                <input id="sub-name" name="name" type="text" maxlength="80" required ${formError ? 'aria-describedby="planner-form-error"' : ''} placeholder="Compiler Design" />
              </div>
            </div>
            <div class="inline-grid">
              <div class="field">
                <label for="sub-exam">Exam Date <span class="required">*</span></label>
                <input id="sub-exam" name="examDate" type="date" required value="${escapeHtml(startDate)}" />
              </div>
              <div class="field">
                <label for="sub-deadline">Assignment Deadline</label>
                <input id="sub-deadline" name="deadlineDate" type="date" value="${escapeHtml(startDate)}" />
              </div>
              <div class="field">
                <label for="sub-diff">Difficulty (1-5)</label>
                <select id="sub-diff" name="difficulty">
                  <option value="1">1 - Easy</option>
                  <option value="2">2 - Moderate</option>
                  <option value="3" selected>3 - Standard</option>
                  <option value="4">4 - Hard</option>
                  <option value="5">5 - Very Hard</option>
                </select>
              </div>
              <div class="field">
                <label for="sub-hours">Est. Hours <span class="required">*</span></label>
                <input id="sub-hours" name="estimatedHours" type="number" min="1" max="200" step="0.5" value="10" required />
              </div>
            </div>
            <div aria-live="assertive">
              ${formError ? `<div id="planner-form-error" class="alert-error" role="alert" tabindex="-1">${ICONS.alert}<span>${escapeHtml(formError)}</span></div>` : ''}
            </div>
            <div class="form-actions">
              <button type="submit" class="btn btn-primary">Add to Planner</button>
            </div>
          </form>
        </section>

        <section class="panel" aria-labelledby="planner-schedule-heading">
          <div class="panel-row-between wrap-gap">
            <h2 id="planner-schedule-heading">Daily Priority Schedule</h2>
            <span class="small-text muted">Marking a day missed automatically re-plans future days</span>
          </div>

          ${plan.unscheduledHoursBySubject.length > 0 ? `
            <div class="alert-error mt-1" role="status">
              ${ICONS.alert}
              <span>Capacity notice: ${plan.unscheduledHoursBySubject.map((u) => `${escapeHtml(u.code)} (${u.unscheduledHours}h)`).join(', ')} could not fit within this 10-day window. Increase daily hours.</span>
            </div>
          ` : ''}

          <div class="queue-list mt-2">
            ${plan.days.map((day) => `
              <article class="ticket-card ${day.isMissed ? 'urgency-bar-critical' : day.blocks.length > 0 ? 'urgency-bar-high' : 'urgency-bar-resolved'}${changedDates.has(day.date) ? ' is-plan-updated' : ''}">
                <div class="ticket-body">
                  <div class="panel-row-between wrap-gap">
                    <div class="badge-group">
                      <span class="ticket-id">${escapeHtml(day.date)}</span>
                      <span class="badge ${day.isMissed ? 'badge-danger' : day.blocks.length > 0 ? 'badge-warn' : 'badge-success'}">
                        ${day.isMissed ? ICONS.alert : ICONS.check}
                        <span>${day.isMissed ? 'Missed (Re-planned)' : `${day.totalAllocatedHours}h Scheduled`}</span>
                      </span>
                    </div>
                    <button type="button" class="btn btn-secondary btn-sm" data-miss-date="${escapeHtml(day.date)}">
                      ${day.isMissed ? 'Restore Day' : 'Mark Day Missed'}
                    </button>
                  </div>

                  ${day.isMissed ? '<p class="small-text muted mt-1">Day skipped — remaining workload shifted deterministically to upcoming days.</p>' :
                    day.blocks.length === 0 ? '<p class="small-text muted mt-1">No remaining study tasks scheduled for this date.</p>' : `
                    <ul class="ticket-list mt-1">
                      ${day.blocks.map((b) => `
                        <li class="ticket-meta">
                          <span><strong>${escapeHtml(b.code)}</strong> · ${escapeHtml(b.name)}</span>
                          <span><strong>${b.hours}h</strong></span>
                          <span class="mono-ts">Exam: ${escapeHtml(b.examDate)}</span>
                        </li>
                      `).join('')}
                    </ul>
                  `}
                </div>
              </article>
            `).join('')}
          </div>
        </section>
      </div>
    `;

    animateKpiCounts(container, 'planner');
    bindEvents();
  }

  function bindEvents() {
    const hoursInput = container.querySelector('#planner-daily-hours');
    if (hoursInput) {
      hoursInput.addEventListener('change', () => {
        const val = Math.min(14, Math.max(1, Number(hoursInput.value) || 4));
        shouldHighlightChanges = true;
        updateStateSlice('planner', (p) => ({ ...p, dailyHours: val }));
        announce(`Daily study capacity updated to ${val} hours.`);
        showToast(`Daily study capacity set to ${val}h.`);
        render();
      });
    }

    const tipBtn = container.querySelector('#planner-ai-tip-btn');
    if (tipBtn) {
      tipBtn.addEventListener('click', async () => {
        if (loadingTip) return;
        loadingTip = true;
        render();
        const state = loadState();
        const summary = state.planner.subjects
          .map((s) => `${s.code} exam ${s.examDate}, diff ${s.difficulty}/5, rem ${Math.max(0, s.estimatedHours - s.completedHours)}h`)
          .join('; ');
        const res = await callSharedAi('study_tip', { summary: summary || 'No active subjects.' });
        aiTip = `${res.explanation} (${res.source === 'gemini' ? 'Gemini AI' : 'Rule Fallback'})`;
        loadingTip = false;
        announce('Study focus recommendation ready.');
        render();
      });
    }

    container.querySelectorAll('[data-log-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-log-id');
        shouldHighlightChanges = true;
        updateStateSlice('planner', (p) => ({
          ...p,
          subjects: logSubjectProgress(p.subjects, id, 1)
        }));
        announce('Logged 1 completed study hour.');
        showToast('Logged 1 study hour.');
        render();
      });
    });

    container.querySelectorAll('[data-del-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-id');
        shouldHighlightChanges = true;
        updateStateSlice('planner', (p) => ({
          ...p,
          subjects: p.subjects.filter((s) => s.id !== id)
        }));
        announce('Removed subject from planner.');
        render();
      });
    });

    container.querySelectorAll('[data-miss-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const date = btn.getAttribute('data-miss-date');
        shouldHighlightChanges = true;
        updateStateSlice('planner', (p) => ({
          ...p,
          missedDates: toggleMissedDate(p.missedDates || [], date)
        }));
        announce(`Updated schedule around ${date}.`);
        showToast(`Schedule re-planned around ${date}.`);
        render();
      });
    });

    const addForm = container.querySelector('#planner-add-form');
    if (addForm) {
      addForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(addForm);
        const check = validateSubjectInput({
          code: String(fd.get('code') || ''),
          name: String(fd.get('name') || ''),
          examDate: String(fd.get('examDate') || ''),
          deadlineDate: String(fd.get('deadlineDate') || ''),
          difficulty: fd.get('difficulty'),
          estimatedHours: fd.get('estimatedHours'),
          completedHours: 0
        });
        if (!check.ok) {
          formError = check.error;
          render();
          return;
        }
        formError = '';
        shouldHighlightChanges = true;
        updateStateSlice('planner', (p) => ({
          ...p,
          subjects: [...p.subjects, { id: generateId('SUB'), ...check.value }]
        }));
        announce(`Added ${check.value.code} to study planner.`);
        showToast(`Added ${check.value.code} to study planner.`);
        render();
      });
    }
  }

  appEventBus.subscribe('calendar:published', (payload) => {
    syncPublishedIfNeeded(payload?.events || []);
    announce('Admin published academic calendar events. Study plan updated.');
    render();
  });

  render();
  return { refresh: render };
}
