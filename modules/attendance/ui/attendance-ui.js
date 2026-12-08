import { loadState, updateStateSlice } from '../../../shared/storage.js';
import { animateKpiCounts, showToast } from '../../../shared/ui-motion.js';
import { escapeHtml, generateId } from '../../../shared/utils.js';
import {
  validateAttendanceInput,
  summarizeAttendance,
  updateClassAttendance
} from '../logic/attendance-logic.js';

const ICONS = {
  safe: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
  warn: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
  critical: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  kpiPercent: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  kpiClasses: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
  kpiAlert: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`
};

function renderRiskChip(riskLevel) {
  if (riskLevel === 'Critical') {
    return `<span class="badge badge-danger">${ICONS.critical}<span>${escapeHtml(riskLevel)}</span></span>`;
  }
  if (riskLevel === 'At Risk' || riskLevel === 'Borderline') {
    return `<span class="badge badge-warn">${ICONS.warn}<span>${escapeHtml(riskLevel)}</span></span>`;
  }
  return `<span class="badge badge-success">${ICONS.safe}<span>${escapeHtml(riskLevel)}</span></span>`;
}

function getAttendanceBarClass(riskLevel) {
  if (riskLevel === 'Critical') return 'urgency-bar-critical';
  if (riskLevel === 'At Risk' || riskLevel === 'Borderline') return 'urgency-bar-high';
  return 'urgency-bar-resolved';
}

export function mountAttendanceModule(container, { announce }) {
  let formError = '';

  function render() {
    const state = loadState();
    const att = state.attendance;
    const summary = summarizeAttendance(att.subjects, att.targetPercent || 75);

    container.innerHTML = `
      <header class="module-header">
        <div class="module-header-copy">
          <h1 class="page-title" tabindex="-1">Attendance Guard (${summary.targetPercent}% Rule)</h1>
          <p>Monitor per-course attendance margins with exact classes you can safely skip or must attend consecutively to recover.</p>
        </div>
        <div class="header-actions">
          <div class="filter-bar">
            <label for="att-target-input" class="small-text"><strong>Target %:</strong></label>
            <input id="att-target-input" class="compact-number" type="number" min="50" max="95" step="1" value="${summary.targetPercent}" />
          </div>
        </div>
      </header>

      <section class="kpi-grid" aria-label="Attendance summary metrics">
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Overall Attendance</span>${ICONS.kpiPercent}</div>
          <strong class="kpi-value ${summary.overallPercent < summary.targetPercent ? 'text-danger' : 'text-success'}">${summary.overallPercent}%</strong>
          <span class="kpi-micro">Target threshold: ${summary.targetPercent}%</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Classes Attended / Held</span>${ICONS.kpiClasses}</div>
          <strong class="kpi-value">${summary.totalAttended} / ${summary.totalConducted}</strong>
          <span class="kpi-micro">Across ${summary.subjects.length} courses</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Below ${summary.targetPercent}% Threshold</span>${ICONS.kpiAlert}</div>
          <strong class="kpi-value ${summary.belowTargetCount > 0 ? 'text-danger' : ''}">${summary.belowTargetCount}</strong>
          <span class="kpi-micro">${summary.belowTargetCount > 0 ? 'Requires consecutive attendance' : 'All courses compliant'}</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Critical Risk Courses</span>${ICONS.kpiAlert}</div>
          <strong class="kpi-value ${summary.criticalCount > 0 ? 'text-danger' : ''}">${summary.criticalCount}</strong>
          <span class="kpi-micro">${summary.criticalCount > 0 ? 'Immediate recovery needed' : 'No critical deficits'}</span>
        </div>
      </section>

      <div class="two-col-layout">
        <section class="panel" aria-labelledby="att-list-heading">
          <h2 id="att-list-heading">Course Attendance Status (Riskiest First)</h2>
          ${summary.subjects.length === 0 ? `
            <div class="empty-state">
              <p class="small-text">No courses tracked yet. Add a course on the right to monitor your attendance buffer.</p>
            </div>
          ` : `
            <div class="queue-list">
              ${summary.subjects.map((s) => `
                <article class="ticket-card ${getAttendanceBarClass(s.riskLevel)}">
                  <div class="ticket-body">
                    <div class="panel-row-between wrap-gap">
                      <div>
                        <span class="ticket-id">${escapeHtml(s.code)}</span>
                        <h3 class="queue-title">${escapeHtml(s.name)}</h3>
                      </div>
                      <div class="badge-group">
                        <span class="badge badge-neutral">${s.attended} / ${s.conducted} (${s.currentPercent}%)</span>
                        ${renderRiskChip(s.riskLevel)}
                      </div>
                    </div>
                    <p class="small-text mt-1">${escapeHtml(s.guidance)}</p>
                    <div class="form-actions mt-2">
                      <button type="button" class="btn btn-secondary btn-sm" data-att-id="${escapeHtml(s.id)}" data-att-action="attend">+1 Attended</button>
                      <button type="button" class="btn btn-ghost btn-sm" data-att-id="${escapeHtml(s.id)}" data-att-action="miss">+1 Missed</button>
                    </div>
                  </div>
                </article>
              `).join('')}
            </div>
          `}
        </section>

        <section class="panel" aria-labelledby="att-add-heading">
          <h2 id="att-add-heading">Add Course to Track</h2>
          <form id="att-add-form" novalidate class="stack-form">
            <div class="field">
              <label for="att-code">Course Code <span class="required">*</span></label>
              <input id="att-code" name="code" type="text" maxlength="16" required ${formError ? 'aria-describedby="att-form-error"' : ''} placeholder="CS308" />
            </div>
            <div class="field">
              <label for="att-name">Course Name <span class="required">*</span></label>
              <input id="att-name" name="name" type="text" maxlength="80" required ${formError ? 'aria-describedby="att-form-error"' : ''} placeholder="Machine Learning" />
            </div>
            <div class="inline-grid">
              <div class="field">
                <label for="att-attended">Classes Attended <span class="required">*</span></label>
                <input id="att-attended" name="attended" type="number" min="0" max="500" value="15" required />
              </div>
              <div class="field">
                <label for="att-conducted">Classes Conducted <span class="required">*</span></label>
                <input id="att-conducted" name="conducted" type="number" min="0" max="500" value="20" required />
              </div>
            </div>
            <div aria-live="assertive">
              ${formError ? `<div id="att-form-error" class="alert-error" role="alert" tabindex="-1">${ICONS.critical}<span>${escapeHtml(formError)}</span></div>` : ''}
            </div>
            <div class="form-actions">
              <button type="submit" class="btn btn-primary">Add Course</button>
            </div>
          </form>
        </section>
      </div>
    `;

    animateKpiCounts(container, 'attendance');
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
        showToast(`Added ${check.value.code} to Attendance Guard.`);
        render();
      });
    }
  }

  render();
  return { refresh: render };
}
