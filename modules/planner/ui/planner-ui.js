import { loadState, updateStateSlice } from '../../../shared/storage.js';
import { callSharedAi } from '../../../shared/ai-client.js';
import { escapeHtml, generateId, toIsoDate } from '../../../shared/utils.js';
import {
  validateSubjectInput,
  generateStudyPlan,
  toggleMissedDate,
  logSubjectProgress
} from '../logic/planner-logic.js';

export function mountPlannerModule(container, { announce }) {
  let formError = '';
  let aiTip = '';
  let loadingTip = false;

  function render() {
    const state = loadState();
    const planner = state.planner;
    const startDate = planner.startDate || toIsoDate();
    const plan = generateStudyPlan({
      subjects: planner.subjects,
      dailyHours: planner.dailyHours,
      startDate,
      missedDates: planner.missedDates || [],
      horizonDays: 10
    });

    container.innerHTML = `
      <div class="module-header">
        <div>
          <h2>Study &amp; Exam Planner</h2>
          <p class="muted">Priority-weighted daily schedule driven by exam proximity, assignment deadlines, difficulty, and remaining workload.</p>
        </div>
        <div class="filter-bar">
          <label for="planner-daily-hours" class="small-text"><strong>Daily Study Hours:</strong></label>
          <input id="planner-daily-hours" type="number" min="1" max="14" step="0.5" value="${planner.dailyHours}" style="width: 90px;" />
          <button type="button" id="planner-ai-tip-btn" class="btn btn-secondary" ${loadingTip ? 'disabled' : ''}>
            ${loadingTip ? 'Generating Tip...' : 'Get Focus Tip'}
          </button>
        </div>
      </div>

      ${aiTip ? `
        <div class="panel panel-highlight" role="status">
          <strong>Study Focus Recommendation:</strong>
          <p class="small-text mt-1">${escapeHtml(aiTip)}</p>
        </div>
      ` : ''}

      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">Active Subjects</span>
          <strong class="kpi-value">${planner.subjects.length}</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Remaining Workload</span>
          <strong class="kpi-value">${plan.totalRemainingHours}h</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Planned (Next 10 Days)</span>
          <strong class="kpi-value">${plan.totalPlannedHours}h</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Missed Days Marked</span>
          <strong class="kpi-value">${(planner.missedDates || []).length}</strong>
        </div>
      </div>

      <div class="two-col-layout mt-2">
        <section class="panel" aria-labelledby="planner-subjects-heading">
          <h3 id="planner-subjects-heading">Subjects &amp; Deadlines</h3>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th scope="col">Course</th>
                  <th scope="col">Exam</th>
                  <th scope="col">Diff</th>
                  <th scope="col">Progress</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${planner.subjects.map((s) => `
                  <tr>
                    <td>
                      <strong>${escapeHtml(s.code)}</strong><br />
                      <span class="small-text muted">${escapeHtml(s.name)}</span>
                    </td>
                    <td>${escapeHtml(s.examDate)}<br /><span class="field-hint">DL: ${escapeHtml(s.deadlineDate)}</span></td>
                    <td>${s.difficulty}/5</td>
                    <td>${s.completedHours} / ${s.estimatedHours}h</td>
                    <td>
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

          <h4 class="section-subhead mt-3">Add Subject / Exam Target</h4>
          <form id="planner-add-form" novalidate class="stack-form">
            <div class="inline-grid">
              <div class="field">
                <label for="sub-code">Code *</label>
                <input id="sub-code" name="code" type="text" maxlength="16" required placeholder="CS306" />
              </div>
              <div class="field">
                <label for="sub-name">Subject Name *</label>
                <input id="sub-name" name="name" type="text" maxlength="80" required placeholder="Compiler Design" />
              </div>
            </div>
            <div class="inline-grid">
              <div class="field">
                <label for="sub-exam">Exam Date *</label>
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
                <label for="sub-hours">Est. Hours *</label>
                <input id="sub-hours" name="estimatedHours" type="number" min="1" max="200" step="0.5" value="10" required />
              </div>
            </div>
            ${formError ? `<div class="alert-error" role="alert">${escapeHtml(formError)}</div>` : ''}
            <div class="form-actions">
              <button type="submit" class="btn btn-primary">Add to Planner</button>
            </div>
          </form>
        </section>

        <section class="panel" aria-labelledby="planner-schedule-heading">
          <div class="panel-row-between wrap-gap">
            <h3 id="planner-schedule-heading">Daily Priority Schedule</h3>
            <span class="small-text muted">Marking a day missed automatically re-plans future days</span>
          </div>

          ${plan.unscheduledHoursBySubject.length > 0 ? `
            <div class="alert-error mt-1" role="status">
              Capacity notice: ${plan.unscheduledHoursBySubject.map((u) => `${escapeHtml(u.code)} (${u.unscheduledHours}h)`).join(', ')} could not fit within this 10-day window. Increase daily hours.
            </div>
          ` : ''}

          <div class="queue-list mt-2">
            ${plan.days.map((day) => `
              <article class="ticket-card">
                <div class="panel-row-between wrap-gap">
                  <div>
                    <strong>${escapeHtml(day.date)}</strong>
                    <span class="badge ${day.isMissed ? 'badge-danger' : 'badge-neutral'} ml-1">
                      ${day.isMissed ? 'Missed (Re-planned)' : `${day.totalAllocatedHours}h Scheduled`}
                    </span>
                  </div>
                  <button type="button" class="btn btn-ghost btn-sm" data-miss-date="${escapeHtml(day.date)}">
                    ${day.isMissed ? 'Restore Day' : 'Mark Day Missed'}
                  </button>
                </div>

                ${day.isMissed ? '<p class="small-text muted mt-1">Skipped — remaining tasks shifted to subsequent days.</p>' :
                  day.blocks.length === 0 ? '<p class="small-text muted mt-1">No remaining study tasks for this date.</p>' : `
                  <ul class="ticket-list mt-1">
                    ${day.blocks.map((b) => `
                      <li class="ticket-meta">
                        <span><strong>${escapeHtml(b.code)}</strong> (${escapeHtml(b.name)})</span>
                        <span><strong>${b.hours}h</strong></span>
                        <span>Exam: ${escapeHtml(b.examDate)}</span>
                      </li>
                    `).join('')}
                  </ul>
                `}
              </article>
            `).join('')}
          </div>
        </section>
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    const hoursInput = container.querySelector('#planner-daily-hours');
    if (hoursInput) {
      hoursInput.addEventListener('change', () => {
        const val = Math.min(14, Math.max(1, Number(hoursInput.value) || 4));
        updateStateSlice('planner', (p) => ({ ...p, dailyHours: val }));
        announce(`Daily study capacity updated to ${val} hours.`);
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
        render();
      });
    }

    container.querySelectorAll('[data-log-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-log-id');
        updateStateSlice('planner', (p) => ({
          ...p,
          subjects: logSubjectProgress(p.subjects, id, 1)
        }));
        announce('Logged 1 completed study hour.');
        render();
      });
    });

    container.querySelectorAll('[data-del-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-id');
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
        updateStateSlice('planner', (p) => ({
          ...p,
          missedDates: toggleMissedDate(p.missedDates || [], date)
        }));
        announce(`Updated schedule around ${date}.`);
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
        updateStateSlice('planner', (p) => ({
          ...p,
          subjects: [...p.subjects, { id: generateId('SUB'), ...check.value }]
        }));
        announce(`Added ${check.value.code} to study planner.`);
        render();
      });
    }
  }

  render();
  return { refresh: render };
}
