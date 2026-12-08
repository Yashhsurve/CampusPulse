import { loadState, saveState, updateStateSlice } from '../../../shared/storage.js';
import { appEventBus } from '../../../shared/event-bus.js';
import { animateKpiCounts, showToast } from '../../../shared/ui-motion.js';
import { escapeHtml, generateId, toIsoDate } from '../../../shared/utils.js';
import {
  validateCalendarEventInput,
  findDuplicateCalendarEvent,
  detectExamClashes,
  computeDailyWorkloadScores,
  detectCrunchWeeks
} from '../logic/calendar-logic.js';

const ICONS = {
  cal: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
  clash: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/></svg>`,
  flame: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
  send: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
  alert: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  check: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`
};

export function mountCalendarModule(container, { announce }) {
  let crunchThreshold = 7;
  let editingId = null;
  let formError = '';
  let publishBanner = '';
  let hasAnimatedBars = false;

  function render() {
    const state = loadState();
    const events = [...(state.academicCalendar || [])].sort((a, b) => a.date.localeCompare(b.date));
    const todayIso = toIsoDate();
    const clashes = detectExamClashes(events, todayIso);
    const dailyScores = computeDailyWorkloadScores(events, todayIso, 21);
    const crunchWindows = detectCrunchWeeks(dailyScores, crunchThreshold);
    const publishedCount = (state.publishedCalendarEvents || []).length;
    container.classList.toggle('animate-bars-once', !hasAnimatedBars);

    const editingEvent = editingId ? events.find((e) => e.id === editingId) : null;
    const examCount = events.filter((e) => e.type === 'exam').length;
    const assignmentCount = events.length - examCount;

    container.innerHTML = `
      <header class="module-header">
        <div class="module-header-copy">
          <h1 class="page-title" tabindex="-1">Academic Calendar &amp; Exam Scheduler</h1>
          <p>Manage institutional exam and assignment deadlines, detect class clashes, and publish updates directly to Student Study Planners.</p>
        </div>
        <div class="header-actions">
          <div class="filter-bar">
            <label for="cal-crunch-threshold" class="small-text"><strong>Crunch Threshold:</strong></label>
            <input id="cal-crunch-threshold" class="compact-number" type="number" min="3" max="25" step="1" value="${crunchThreshold}" />
            <button type="button" id="cal-publish-btn" class="btn btn-primary" ${events.length === 0 ? 'disabled' : ''}>
              ${ICONS.send}
              <span>Publish to Student Planner (${events.length})</span>
            </button>
          </div>
        </div>
      </header>

      <section class="kpi-grid" aria-label="Academic calendar metrics">
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Scheduled Events</span>${ICONS.cal}</div>
          <strong class="kpi-value">${events.length}</strong>
          <span class="kpi-micro">${examCount} exams (wt 3) · ${assignmentCount} assignments (wt 1)</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Exam Clashes</span>${ICONS.clash}</div>
          <strong class="kpi-value ${clashes.length > 0 ? 'text-danger' : 'text-success'}">${clashes.length}</strong>
          <span class="kpi-micro">${clashes.length > 0 ? 'Same-class same-day exam overlap' : 'No scheduling clashes'}</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Crunch Days (&gt;${crunchThreshold} pts)</span>${ICONS.flame}</div>
          <strong class="kpi-value ${crunchWindows.length > 0 ? 'text-danger' : ''}">${crunchWindows.length}</strong>
          <span class="kpi-micro">${publishedCount > 0 ? `${publishedCount} events currently published` : 'Not published to students yet'}</span>
        </div>
      </section>

      ${publishBanner ? `
        <div class="panel panel-highlight" role="status" aria-live="polite">
          <div class="panel-row-between wrap-gap">
            <strong>${escapeHtml(publishBanner)}</strong>
            <span class="badge badge-success">${ICONS.check}<span>Synced via Event Bus</span></span>
          </div>
        </div>
      ` : ''}

      ${clashes.length > 0 ? `
        <section class="panel panel-highlight mt-2" aria-labelledby="cal-clash-heading">
          <h2 id="cal-clash-heading">Exam Clash Warnings (${clashes.length})</h2>
          <ul class="ticket-list">
            ${clashes.map((c) => `
              <li class="ticket-card urgency-bar-critical">
                <div class="ticket-body">
                  <div class="panel-row-between wrap-gap">
                    <div>
                      <span class="badge badge-danger">${ICONS.alert}<span>Same-Day Exam Clash</span></span>
                      <div class="ticket-title mt-1">
                        ${escapeHtml(c.className)} on <span class="mono-ts">${escapeHtml(c.date)}</span>:
                        ${c.events.map((e) => escapeHtml(e.subjectCode)).join(' & ')}
                      </div>
                    </div>
                    ${c.suggestedDate ? `
                      <button type="button" class="btn btn-secondary btn-sm"
                        data-fix-clash-id="${escapeHtml(c.movableEventId)}"
                        data-fix-date="${escapeHtml(c.suggestedDate)}">
                        Move ${escapeHtml(c.events[c.events.length - 1].subjectCode)} to ${escapeHtml(c.suggestedDate)}
                      </button>
                    ` : ''}
                  </div>
                </div>
              </li>
            `).join('')}
          </ul>
        </section>
      ` : ''}

      <div class="two-col-layout mt-2">
        <section class="panel" aria-labelledby="cal-form-heading">
          <h2 id="cal-form-heading">${editingEvent ? `Edit Event (${escapeHtml(editingEvent.subjectCode)})` : 'Add Exam or Deadline'}</h2>
          <form id="cal-event-form" novalidate class="stack-form">
            <div class="inline-grid">
              <div class="field">
                <label for="cal-code">Subject Code <span class="required">*</span></label>
                <input id="cal-code" name="subjectCode" type="text" maxlength="16" required
                  ${formError ? 'aria-describedby="cal-form-error"' : ''}
                  value="${escapeHtml(editingEvent ? editingEvent.subjectCode : '')}" placeholder="CS305" />
              </div>
              <div class="field">
                <label for="cal-name">Subject Name <span class="required">*</span></label>
                <input id="cal-name" name="subjectName" type="text" maxlength="80" required
                  ${formError ? 'aria-describedby="cal-form-error"' : ''}
                  value="${escapeHtml(editingEvent ? editingEvent.subjectName : '')}" placeholder="Software Engineering" />
              </div>
            </div>

            <div class="inline-grid">
              <div class="field">
                <label for="cal-class">Class / Cohort <span class="required">*</span></label>
                <input id="cal-class" name="className" type="text" maxlength="60" required
                  value="${escapeHtml(editingEvent ? editingEvent.className : 'B.Tech CSE Sem 5')}" />
              </div>
              <div class="field">
                <label for="cal-date">Event Date <span class="required">*</span></label>
                <input id="cal-date" name="date" type="date" required
                  value="${escapeHtml(editingEvent ? editingEvent.date : todayIso)}" />
              </div>
              <div class="field">
                <label for="cal-type">Event Type <span class="required">*</span></label>
                <select id="cal-type" name="type">
                  <option value="exam" ${!editingEvent || editingEvent.type === 'exam' ? 'selected' : ''}>Exam (Weight 3)</option>
                  <option value="assignment" ${editingEvent && editingEvent.type === 'assignment' ? 'selected' : ''}>Assignment Deadline (Weight 1)</option>
                </select>
              </div>
            </div>

            <div aria-live="assertive">
              ${formError ? `<div id="cal-form-error" class="alert-error" role="alert" tabindex="-1">${ICONS.alert}<span>${escapeHtml(formError)}</span></div>` : ''}
            </div>

            <div class="form-actions">
              <button type="submit" class="btn btn-primary">${editingEvent ? 'Save Changes' : 'Add Event'}</button>
              ${editingEvent ? `<button type="button" id="cal-cancel-edit" class="btn btn-ghost">Cancel Edit</button>` : ''}
            </div>
          </form>

          <h3 class="section-subhead">Scheduled Events (${events.length})</h3>
          ${events.length === 0 ? `
            <div class="empty-state">
              <p class="small-text">No calendar events scheduled yet.</p>
            </div>
          ` : `
            <div class="table-scroll" tabindex="0" aria-label="Scheduled academic calendar events">
              <table class="data-table responsive-table" role="table">
                <thead role="rowgroup">
                  <tr role="row">
                    <th scope="col" role="columnheader">Date</th>
                    <th scope="col" role="columnheader">Subject</th>
                    <th scope="col" role="columnheader">Class</th>
                    <th scope="col" role="columnheader">Type</th>
                    <th scope="col" role="columnheader">Actions</th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  ${events.map((ev) => `
                    <tr role="row">
                      <td role="cell" data-label="Date"><span class="mono-ts">${escapeHtml(ev.date)}</span></td>
                      <td role="cell" data-label="Subject">
                        <span class="ticket-id">${escapeHtml(ev.subjectCode)}</span>
                        <div class="small-text">${escapeHtml(ev.subjectName)}</div>
                      </td>
                      <td role="cell" data-label="Class">${escapeHtml(ev.className)}</td>
                      <td role="cell" data-label="Type">
                        <span class="badge ${ev.type === 'exam' ? 'badge-info' : 'badge-neutral'}">
                          <span>${ev.type === 'exam' ? 'Exam (3)' : 'Assignment (1)'}</span>
                        </span>
                      </td>
                      <td role="cell" data-label="Actions">
                        <div class="badge-group">
                          <button type="button" class="btn btn-secondary btn-sm" data-cal-edit="${escapeHtml(ev.id)}">Edit</button>
                          <button type="button" class="btn btn-ghost btn-sm" data-cal-del="${escapeHtml(ev.id)}">Delete</button>
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </section>

        <section class="panel" aria-labelledby="cal-heat-heading">
          <div class="panel-row-between wrap-gap">
            <h2 id="cal-heat-heading">21-Day Workload Heat Strip</h2>
            <span class="small-text muted">Rolling 7-day score &gt; ${crunchThreshold} = Crunch</span>
          </div>

          <div class="queue-list mt-2">
            ${dailyScores.map((day) => {
              const isCrunch = day.rolling7DayScore > crunchThreshold;
              const isElevated = !isCrunch && day.rolling7DayScore >= Math.ceil(crunchThreshold * 0.6);
              const fillPct = Math.min(100, Math.round((day.rolling7DayScore / Math.max(crunchThreshold + 4, 10)) * 100));
              const stateLabel = isCrunch ? 'Crunch' : isElevated ? 'Elevated' : 'Normal';
              const badgeClass = isCrunch ? 'badge-danger' : isElevated ? 'badge-warn' : 'badge-success';
              const barClass = isCrunch ? 'sla-fill-breached' : isElevated ? 'sla-fill-amber' : 'sla-fill-green';

              return `
                <article class="ticket-card ${isCrunch ? 'urgency-bar-critical' : isElevated ? 'urgency-bar-high' : 'urgency-bar-resolved'}">
                  <div class="ticket-body">
                    <div class="panel-row-between wrap-gap">
                      <span class="ticket-id">${escapeHtml(day.date)}</span>
                      <div class="badge-group">
                        <span class="mono-ts">7d Score: <strong>${day.rolling7DayScore} pts</strong> (Day: ${day.directScore})</span>
                        <span class="badge ${badgeClass}">${escapeHtml(stateLabel)}</span>
                      </div>
                    </div>
                    ${day.eventsOnDay.length > 0 ? `
                      <div class="ticket-meta mt-1">
                        ${day.eventsOnDay.map((e) => `<span><strong>${escapeHtml(e.subjectCode)}</strong> (${escapeHtml(e.type)})</span>`).join('')}
                      </div>
                    ` : ''}
                  </div>
                  <div class="sla-burndown" role="img" aria-label="Workload ${day.rolling7DayScore} points (${stateLabel})">
                    <svg class="burndown-svg" viewBox="0 0 100 3" preserveAspectRatio="none" aria-hidden="true">
                      <rect class="sla-burndown-fill ${barClass}" x="0" y="0" width="${fillPct}" height="3" />
                    </svg>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        </section>
      </div>
    `;

    hasAnimatedBars = true;
    animateKpiCounts(container, 'calendar');
    bindEvents(events, todayIso);
  }

  function bindEvents(events, todayIso) {
    const threshInput = container.querySelector('#cal-crunch-threshold');
    if (threshInput) {
      threshInput.addEventListener('change', () => {
        crunchThreshold = Math.min(25, Math.max(3, Math.round(Number(threshInput.value) || 7)));
        announce(`Crunch threshold updated to ${crunchThreshold} points.`);
        render();
      });
    }

    const publishBtn = container.querySelector('#cal-publish-btn');
    if (publishBtn) {
      publishBtn.addEventListener('click', () => {
        const state = loadState();
        const toPublish = (state.academicCalendar || []).map((ev) => ({
          ...ev,
          source: 'admin',
          publishedAt: new Date().toISOString()
        }));
        const nextState = { ...state, publishedCalendarEvents: toPublish };
        saveState(nextState);
        appEventBus.publish('calendar:published', { events: toPublish });
        publishBanner = `Published ${toPublish.length} calendar events to Student Study Planners.`;
        announce(publishBanner);
        showToast(publishBanner);
        render();
      });
    }

    container.querySelectorAll('[data-fix-clash-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-fix-clash-id');
        const suggested = btn.getAttribute('data-fix-date');
        if (!id || !suggested) return;
        updateStateSlice('academicCalendar', (list) =>
          (list || []).map((ev) => (ev.id === id ? { ...ev, date: suggested } : ev))
        );
        announce(`Rescheduled clashing exam to ${suggested}.`);
        render();
      });
    });

    container.querySelectorAll('[data-cal-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        editingId = btn.getAttribute('data-cal-edit');
        formError = '';
        render();
      });
    });

    container.querySelectorAll('[data-cal-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-cal-del');
        if (editingId === id) editingId = null;
        updateStateSlice('academicCalendar', (list) => (list || []).filter((ev) => ev.id !== id));
        announce('Deleted calendar event.');
        render();
      });
    });

    const cancelBtn = container.querySelector('#cal-cancel-edit');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        editingId = null;
        formError = '';
        render();
      });
    }

    const form = container.querySelector('#cal-event-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const check = validateCalendarEventInput(
          {
            subjectCode: String(fd.get('subjectCode') || ''),
            subjectName: String(fd.get('subjectName') || ''),
            className: String(fd.get('className') || ''),
            date: String(fd.get('date') || ''),
            type: String(fd.get('type') || 'exam')
          },
          { todayIso, allowPast: false }
        );

        if (!check.ok) {
          formError = check.error;
          render();
          return;
        }

        const dup = findDuplicateCalendarEvent(check.value, events, editingId);
        if (dup) {
          formError = `Duplicate ${check.value.type} already exists for ${check.value.subjectCode} on ${check.value.date}.`;
          render();
          return;
        }

        formError = '';
        if (editingId) {
          const targetId = editingId;
          updateStateSlice('academicCalendar', (list) =>
            (list || []).map((ev) => (ev.id === targetId ? { ...ev, ...check.value } : ev))
          );
          editingId = null;
          announce(`Updated ${check.value.subjectCode} event.`);
          showToast(`Updated ${check.value.subjectCode} event.`);
        } else {
          updateStateSlice('academicCalendar', (list) => [
            ...(list || []),
            { id: generateId('CAL'), ...check.value }
          ]);
          announce(`Added ${check.value.subjectCode} ${check.value.type} on ${check.value.date}.`);
          showToast(`Added ${check.value.subjectCode} ${check.value.type}.`);
        }
        render();
      });
    }
  }

  render();
  return { refresh: render };
}
