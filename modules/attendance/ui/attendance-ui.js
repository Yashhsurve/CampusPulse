import { loadState, updateStateSlice } from '../../../shared/storage.js';
import { escapeHtml, generateId } from '../../../shared/utils.js';
import {
  validateAttendanceInput,
  summarizeAttendance,
  updateClassAttendance
} from '../logic/attendance-logic.js';

function getRiskBadgeClass(riskLevel) {
  if (riskLevel === 'Critical') return 'badge-danger';
  if (riskLevel === 'At Risk' || riskLevel === 'Borderline') return 'badge-warn';
  return 'badge-success';
}

export function mountAttendanceModule(container, { announce }) {
  let formError = '';

  function render() {
    const state = loadState();
    const att = state.attendance;
    const summary = summarizeAttendance(att.subjects, att.targetPercent || 75);

    container.innerHTML = `
      <div class="module-header">
        <div>
          <h2>Attendance Guard (${summary.targetPercent}% Rule)</h2>
          <p class="muted">Track per-subject attendance margins: exact classes you can safely skip or must attend consecutively to recover.</p>
        </div>
        <div class="filter-bar">
          <label for="att-target-input" class="small-text"><strong>Target %:</strong></label>
          <input id="att-target-input" type="number" min="50" max="95" step="1" value="${summary.targetPercent}" style="width: 84px;" />
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">Overall Attendance</span>
          <strong class="kpi-value ${summary.overallPercent < summary.targetPercent ? 'text-danger' : 'text-success'}">${summary.overallPercent}%</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Classes Attended / Held</span>
          <strong class="kpi-value">${summary.totalAttended} / ${summary.totalConducted}</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Subjects Below ${summary.targetPercent}%</span>
          <strong class="kpi-value ${summary.belowTargetCount > 0 ? 'text-danger' : ''}">${summary.belowTargetCount}</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Critical Risk Subjects</span>
          <strong class="kpi-value ${summary.criticalCount > 0 ? 'text-danger' : ''}">${summary.criticalCount}</strong>
        </div>
      </div>

      <div class="two-col-layout mt-2">
        <section class="panel" aria-labelledby="att-list-heading">
          <h3 id="att-list-heading">Course Attendance Status (Riskiest First)</h3>
          <div class="queue-list">
            ${summary.subjects.map((s) => `
              <article class="ticket-card">
                <div class="panel-row-between wrap-gap">
                  <div>
                    <span class="ticket-id">${escapeHtml(s.code)}</span>
                    <h4 class="queue-title">${escapeHtml(s.name)}</h4>
                  </div>
                  <div class="badge-group">
                    <span class="badge badge-neutral">${s.attended} / ${s.conducted} (${s.currentPercent}%)</span>
                    <span class="badge ${getRiskBadgeClass(s.riskLevel)}">${escapeHtml(s.riskLevel)}</span>
                  </div>
                </div>
                <p class="small-text mt-1">${escapeHtml(s.guidance)}</p>
                <div class="form-actions mt-2">
                  <button type="button" class="btn btn-secondary btn-sm" data-att-id="${escapeHtml(s.id)}" data-att-action="attend">+1 Attended</button>
                  <button type="button" class="btn btn-ghost btn-sm" data-att-id="${escapeHtml(s.id)}" data-att-action="miss">+1 Missed</button>
                </div>
              </article>
            `).join('')}
          </div>
        </section>

        <section class="panel" aria-labelledby="att-add-heading">
          <h3 id="att-add-heading">Add Course to Track</h3>
          <form id="att-add-form" novalidate class="stack-form">
            <div class="field">
              <label for="att-code">Course Code *</label>
              <input id="att-code" name="code" type="text" maxlength="16" required placeholder="CS308" />
            </div>
            <div class="field">
              <label for="att-name">Course Name *</label>
              <input id="att-name" name="name" type="text" maxlength="80" required placeholder="Machine Learning" />
            </div>
            <div class="inline-grid">
              <div class="field">
                <label for="att-attended">Classes Attended *</label>
                <input id="att-attended" name="attended" type="number" min="0" max="500" value="15" required />
              </div>
              <div class="field">
                <label for="att-conducted">Classes Conducted *</label>
                <input id="att-conducted" name="conducted" type="number" min="0" max="500" value="20" required />
              </div>
            </div>
            ${formError ? `<div class="alert-error" role="alert">${escapeHtml(formError)}</div>` : ''}
            <div class="form-actions">
              <button type="submit" class="btn btn-primary">Add Course</button>
            </div>
          </form>
        </section>
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    const targetInput = container.querySelector('#att-target-input');
    if (targetInput) {
      targetInput.addEventListener('change', () => {
        const val = Math.min(95, Math.max(50, Math.round(Number(targetInput.value) || 75)));
        updateStateSlice('attendance', (a) => ({ ...a, targetPercent: val }));
        announce(`Attendance threshold updated to ${val}%.`);
        render();
      });
    }

    container.querySelectorAll('[data-att-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-att-id');
        const action = btn.getAttribute('data-att-action');
        updateStateSlice('attendance', (a) => ({
          ...a,
          subjects: updateClassAttendance(a.subjects, id, action)
        }));
        announce(`Recorded ${action === 'attend' ? 'attended' : 'missed'} class.`);
        render();
      });
    });

    const form = container.querySelector('#att-add-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const check = validateAttendanceInput({
          code: String(fd.get('code') || ''),
          name: String(fd.get('name') || ''),
          attended: fd.get('attended'),
          conducted: fd.get('conducted')
        });
        if (!check.ok) {
          formError = check.error;
          render();
          return;
        }
        formError = '';
        updateStateSlice('attendance', (a) => ({
          ...a,
          subjects: [...a.subjects, { id: generateId('ATT'), ...check.value }]
        }));
        announce(`Added ${check.value.code} to Attendance Guard.`);
        render();
      });
    }
  }

  render();
  return { refresh: render };
}
