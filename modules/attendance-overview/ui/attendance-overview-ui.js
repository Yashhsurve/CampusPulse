import { loadState } from '../../../shared/storage.js';
import { callSharedAi } from '../../../shared/ai-client.js';
import { animateKpiCounts, showToast } from '../../../shared/ui-motion.js';
import { escapeHtml } from '../../../shared/utils.js';
import {
  computeCohortSummary,
  getAtRiskStudents,
  buildAttendanceReminderTemplate,
  exportAtRiskCsv
} from '../logic/attendance-overview-logic.js';

const ICONS = {
  users: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  alert: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/></svg>`,
  percent: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  download: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  mail: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>`,
  badgeWarn: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`
};

function renderDistributionBar(stat) {
  const total = Math.max(1, stat.studentCount);
  const highPct = Math.round((stat.distribution.highCount / total) * 100);
  const midPct = Math.round((stat.distribution.midCount / total) * 100);
  const lowPct = Math.max(0, 100 - highPct - midPct);

  return `
    <div class="dist-cell">
      <div class="dist-bar" role="img"
        aria-label="${escapeHtml(stat.subjectCode)} distribution: ${stat.distribution.highCount} high (>=85%), ${stat.distribution.midCount} mid, ${stat.distribution.lowCount} below threshold">
        <svg class="dist-svg" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
          <rect class="dist-seg dist-high" x="0" y="0" width="${highPct}" height="8" />
          <rect class="dist-seg dist-mid" x="${highPct}" y="0" width="${midPct}" height="8" />
          <rect class="dist-seg dist-low" x="${highPct + midPct}" y="0" width="${lowPct}" height="8" />
        </svg>
      </div>
      <div class="dist-text">
        <span>85%+: ${stat.distribution.highCount}</span>
        <span>Safe: ${stat.distribution.midCount}</span>
        <span class="text-danger">Risk: ${stat.distribution.lowCount}</span>
      </div>
    </div>
  `;
}

export function mountAttendanceOverviewModule(container, { announce }) {
  let thresholdPercent = 75;
  let subjectFilter = 'ALL';
  let sortBy = 'percent_asc';
  let draftPreview = null;
  let draftingKey = '';
  let hasAnimatedBars = false;

  function render() {
    const state = loadState();
    const cohort = state.attendanceCohort || [];
    const summary = computeCohortSummary(cohort, thresholdPercent);
    const atRiskRows = getAtRiskStudents(cohort, {
      thresholdPercent,
      subjectCode: subjectFilter,
      sortBy
    });

    const lowest = summary.lowestSubject;
    container.classList.toggle('animate-bars-once', !hasAnimatedBars);

    container.innerHTML = `
      <header class="module-header">
        <div class="module-header-copy">
          <h1 class="page-title" tabindex="-1">Cohort Attendance Overview</h1>
          <p>Monitor cohort-wide attendance across ${summary.totalStudents} synthetic students, spot low-average courses, and export at-risk rosters.</p>
        </div>
        <div class="header-actions">
          <div class="filter-bar">
            <label for="admin-att-threshold" class="small-text"><strong>Threshold %:</strong></label>
            <input id="admin-att-threshold" class="compact-number" type="number" min="50" max="95" step="1" value="${summary.thresholdPercent}" />
            <button type="button" id="admin-att-export-csv" class="btn btn-primary" ${atRiskRows.length === 0 ? 'disabled' : ''}>
              ${ICONS.download}
              <span>Export At-Risk CSV (${atRiskRows.length})</span>
            </button>
          </div>
        </div>
      </header>

      <section class="kpi-grid" aria-label="Cohort attendance metrics">
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Students Below ${summary.thresholdPercent}%</span>${ICONS.users}</div>
          <strong class="kpi-value ${summary.studentsBelowThresholdCount > 0 ? 'text-danger' : ''}">${summary.studentsBelowThresholdCount} / ${summary.totalStudents}</strong>
          <span class="kpi-micro">${summary.atRiskEnrollmentCount} total subject enrollments at risk</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Lowest-Average Subject</span>${ICONS.alert}</div>
          <strong class="kpi-value">${lowest ? `${escapeHtml(lowest.subjectCode)} (${lowest.avgPercent}%)` : 'N/A'}</strong>
          <span class="kpi-micro">${lowest ? `${lowest.belowThresholdCount} students below threshold` : 'No subjects loaded'}</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Cohort Average</span>${ICONS.percent}</div>
          <strong class="kpi-value ${summary.cohortAveragePercent < summary.thresholdPercent ? 'text-danger' : 'text-success'}">${summary.cohortAveragePercent}%</strong>
          <span class="kpi-micro">Deterministic 48-student cohort (roll IDs only)</span>
        </div>
      </section>

      ${draftingKey ? `
        <div class="panel panel-loading" role="status" aria-live="polite">
          <span class="spinner" aria-hidden="true"></span>
          <div>
            <strong>Drafting attendance reminder...</strong>
            <p class="small-text muted mt-1">Preparing preview message via shared AI service.</p>
          </div>
        </div>
      ` : ''}

      ${draftPreview ? `
        <div class="panel panel-highlight" role="status" aria-live="polite">
          <div class="panel-row-between wrap-gap">
            <strong>Reminder Draft for <span class="ticket-id">${escapeHtml(draftPreview.rollNumber)}</span> (${escapeHtml(draftPreview.subjectCode)})</strong>
            <span class="badge badge-warn">
              ${ICONS.badgeWarn}
              <span>Preview only, nothing is sent · ${draftPreview.source === 'gemini' ? 'Gemini AI' : 'Template Fallback'}</span>
            </span>
          </div>
          <p class="small-text mt-1">${escapeHtml(draftPreview.message)}</p>
        </div>
      ` : ''}

      <section class="panel" aria-labelledby="cohort-subjects-heading">
        <div class="panel-row-between wrap-gap">
          <h2 id="cohort-subjects-heading">Subject Ranking &amp; Attendance Distribution (Lowest Average First)</h2>
          <span class="small-text muted">Ranked ascending by class average</span>
        </div>
        <div class="table-scroll" tabindex="0" aria-label="Subject ranking and distribution table">
          <table class="data-table responsive-table" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Subject</th>
                <th scope="col" role="columnheader">Class Avg</th>
                <th scope="col" role="columnheader">Below ${summary.thresholdPercent}%</th>
                <th scope="col" role="columnheader">Distribution</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              ${summary.subjectStats.map((st) => `
                <tr role="row">
                  <td role="cell" data-label="Subject">
                    <span class="ticket-id">${escapeHtml(st.subjectCode)}</span>
                    <div class="small-text">${escapeHtml(st.subjectName)}</div>
                  </td>
                  <td role="cell" data-label="Class Avg"><strong>${st.avgPercent}%</strong></td>
                  <td role="cell" data-label="Below Threshold">
                    <span class="badge ${st.belowThresholdCount > 0 ? 'badge-danger' : 'badge-success'}">
                      <span>${st.belowThresholdCount} / ${st.studentCount}</span>
                    </span>
                  </td>
                  <td role="cell" data-label="Distribution">${renderDistributionBar(st)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel mt-2" aria-labelledby="cohort-risk-heading">
        <div class="panel-row-between wrap-gap">
          <h2 id="cohort-risk-heading">At-Risk Students Below ${summary.thresholdPercent}% (${atRiskRows.length})</h2>
          <div class="filter-bar">
            <label for="admin-att-subject-filter" class="sr-only">Filter by subject</label>
            <select id="admin-att-subject-filter">
              <option value="ALL" ${subjectFilter === 'ALL' ? 'selected' : ''}>All Subjects</option>
              ${summary.subjectStats.map((st) => `
                <option value="${escapeHtml(st.subjectCode)}" ${subjectFilter === st.subjectCode ? 'selected' : ''}>
                  ${escapeHtml(st.subjectCode)} - ${escapeHtml(st.subjectName)}
                </option>
              `).join('')}
            </select>

            <label for="admin-att-sort" class="sr-only">Sort at-risk list</label>
            <select id="admin-att-sort">
              <option value="percent_asc" ${sortBy === 'percent_asc' ? 'selected' : ''}>Lowest Attendance % First</option>
              <option value="recover_desc" ${sortBy === 'recover_desc' ? 'selected' : ''}>Most Classes to Recover</option>
              <option value="roll_asc" ${sortBy === 'roll_asc' ? 'selected' : ''}>Roll Number (A-Z)</option>
              <option value="percent_desc" ${sortBy === 'percent_desc' ? 'selected' : ''}>Highest Attendance % First</option>
            </select>
          </div>
        </div>

        ${atRiskRows.length === 0 ? `
          <div class="empty-state mt-2">
            <p class="small-text">No students fall below ${summary.thresholdPercent}% for the selected filter.</p>
          </div>
        ` : `
          <div class="table-scroll mt-2" tabindex="0" aria-label="At-risk students table">
            <table class="data-table responsive-table" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">Roll Number</th>
                  <th scope="col" role="columnheader">Subject</th>
                  <th scope="col" role="columnheader">Attended / Held</th>
                  <th scope="col" role="columnheader">Current %</th>
                  <th scope="col" role="columnheader">Must Attend</th>
                  <th scope="col" role="columnheader">Action</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                ${atRiskRows.map((r) => `
                  <tr role="row">
                    <td role="cell" data-label="Roll Number"><span class="ticket-id">${escapeHtml(r.rollNumber)}</span></td>
                    <td role="cell" data-label="Subject"><strong>${escapeHtml(r.subjectCode)}</strong> · ${escapeHtml(r.subjectName)}</td>
                    <td role="cell" data-label="Attended / Held">${r.attended} / ${r.conducted}</td>
                    <td role="cell" data-label="Current %"><span class="badge badge-danger">${r.percent}%</span></td>
                    <td role="cell" data-label="Must Attend">${r.classesToRecover} consecutive</td>
                    <td role="cell" data-label="Action">
                      <button type="button" class="btn btn-secondary btn-sm"
                        data-draft-roll="${escapeHtml(r.rollNumber)}"
                        data-draft-sub="${escapeHtml(r.subjectCode)}">
                        ${ICONS.mail}
                        <span>Draft Reminder</span>
                      </button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>
    `;

    hasAnimatedBars = true;
    animateKpiCounts(container, 'admin-attendance');
    bindEvents(atRiskRows);
  }

  function bindEvents(atRiskRows) {
    const thresholdInput = container.querySelector('#admin-att-threshold');
    if (thresholdInput) {
      thresholdInput.addEventListener('change', () => {
        thresholdPercent = Math.min(95, Math.max(50, Math.round(Number(thresholdInput.value) || 75)));
        announce(`Cohort threshold updated to ${thresholdPercent}%.`);
        render();
      });
    }

    const subSel = container.querySelector('#admin-att-subject-filter');
    if (subSel) {
      subSel.addEventListener('change', (e) => {
        subjectFilter = e.target.value;
        render();
      });
    }

    const sortSel = container.querySelector('#admin-att-sort');
    if (sortSel) {
      sortSel.addEventListener('change', (e) => {
        sortBy = e.target.value;
        render();
      });
    }

    const exportBtn = container.querySelector('#admin-att-export-csv');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const csv = exportAtRiskCsv(atRiskRows);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `campuspulse-at-risk-${thresholdPercent}pct.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        announce(`Exported ${atRiskRows.length} at-risk records as CSV.`);
        showToast(`Exported ${atRiskRows.length} at-risk CSV records.`);
      });
    }

    container.querySelectorAll('[data-draft-roll]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const roll = btn.getAttribute('data-draft-roll');
        const sub = btn.getAttribute('data-draft-sub');
        const row = atRiskRows.find((r) => r.rollNumber === roll && r.subjectCode === sub);
        if (!row) return;

        draftingKey = `${roll}:${sub}`;
        render();

        const promptSummary =
          `Draft a concise, polite 2-sentence attendance warning message for student roll ${row.rollNumber}: ` +
          `currently ${row.percent}% (${row.attended}/${row.conducted}) in ${row.subjectCode} ${row.subjectName}, ` +
          `must attend ${row.classesToRecover} consecutive classes to meet the ${thresholdPercent}% threshold.`;

        const res = await callSharedAi('analytics_summary', { summary: promptSummary });
        const message =
          res.source === 'gemini' && res.explanation
            ? res.explanation
            : buildAttendanceReminderTemplate(row, thresholdPercent);

        draftPreview = {
          rollNumber: row.rollNumber,
          subjectCode: row.subjectCode,
          message,
          source: res.source === 'gemini' ? 'gemini' : 'fallback'
        };
        draftingKey = '';
        announce(`Draft reminder preview generated for ${row.rollNumber}.`);
        render();
      });
    });
  }

  render();
  return { refresh: render };
}
