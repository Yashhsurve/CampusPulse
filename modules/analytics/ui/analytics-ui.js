import { loadState } from '../../../shared/storage.js';
import { getRole, ROLES } from '../../../shared/role.js';
import { callSharedAi } from '../../../shared/ai-client.js';
import { animateKpiCounts } from '../../../shared/ui-motion.js';
import { escapeHtml } from '../../../shared/utils.js';
import {
  computeCampusHealthScore,
  buildDailyTrendSeries,
  buildCategoryBreakdown
} from '../logic/analytics-logic.js';

const ICONS = {
  safe: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
  warn: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
  critical: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  kpiHeart: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
  kpiTickets: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  kpiClock: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  kpiPin: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
  spark: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9 12 2"/></svg>`
};

function renderHealthBadge(grade) {
  if (grade === 'Healthy') {
    return `<span class="badge badge-success">${ICONS.safe}<span>${escapeHtml(grade)}</span></span>`;
  }
  if (grade === 'Moderate') {
    return `<span class="badge badge-warn">${ICONS.warn}<span>${escapeHtml(grade)}</span></span>`;
  }
  return `<span class="badge badge-danger">${ICONS.critical}<span>${escapeHtml(grade)}</span></span>`;
}

function renderTrendSvg(series) {
  const width = 580;
  const height = 225;
  const padLeft = 34;
  const padRight = 16;
  const padTop = 26;
  const padBottom = 36;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxVal = Math.max(2, ...series.map((d) => Math.max(d.opened, d.resolved)));
  const groupW = chartW / series.length;
  const barW = Math.min(20, Math.max(10, Math.floor((groupW - 14) / 2)));

  const bars = series
    .map((d, i) => {
      const gx = padLeft + i * groupW + groupW / 2;
      const openH = Math.round((d.opened / maxVal) * chartH);
      const resH = Math.round((d.resolved / maxVal) * chartH);
      const openY = padTop + chartH - openH;
      const resY = padTop + chartH - resH;
      const openX = gx - barW - 2;
      const resX = gx + 2;

      return `
        <g>
          <rect class="chart-bar-v" x="${openX.toFixed(1)}" y="${openY}" width="${barW}" height="${openH}" rx="2" fill="#141923">
            <title>${escapeHtml(d.date)}: ${d.opened} opened</title>
          </rect>
          <text x="${(openX + barW / 2).toFixed(1)}" y="${Math.max(12, openY - 5)}" text-anchor="middle" font-size="11" font-weight="700" fill="#141923">${d.opened}</text>

          <rect class="chart-bar-v" x="${resX.toFixed(1)}" y="${resY}" width="${barW}" height="${resH}" rx="2" fill="#047857">
            <title>${escapeHtml(d.date)}: ${d.resolved} resolved</title>
          </rect>
          <text x="${(resX + barW / 2).toFixed(1)}" y="${Math.max(12, resY - 5)}" text-anchor="middle" font-size="11" font-weight="700" fill="#047857">${d.resolved}</text>

          <text x="${gx.toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="11" fill="#4B5563">${escapeHtml(d.label)}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img"
      aria-label="7-day complaint trend bar chart comparing opened and resolved tickets per day">
      <line x1="${padLeft}" y1="${padTop + chartH}" x2="${width - padRight}" y2="${padTop + chartH}" stroke="#CBC6BC" stroke-width="1" />
      <line x1="${padLeft}" y1="${padTop}" x2="${padLeft}" y2="${padTop + chartH}" stroke="#CBC6BC" stroke-width="1" />
      <text x="${padLeft - 6}" y="${padTop + 4}" text-anchor="end" font-size="11" fill="#5B6474">${maxVal}</text>
      <text x="${padLeft - 6}" y="${padTop + chartH}" text-anchor="end" font-size="11" fill="#5B6474">0</text>
      ${bars}
    </svg>
    <div class="ticket-meta mt-1">
      <span><strong>Legend:</strong></span>
      <span class="legend-ink">Dark Ink = Opened</span>
      <span class="legend-forest">Forest = Resolved</span>
    </div>
  `;
}

function renderCategorySvg(categories) {
  if (categories.length === 0) {
    return '<p class="small-text muted">No category data available.</p>';
  }

  const rowH = 34;
  const padLeft = 165;
  const padRight = 54;
  const padTop = 10;
  const width = 580;
  const height = padTop + categories.length * rowH + 14;
  const barAreaW = width - padLeft - padRight;
  const maxTotal = Math.max(1, ...categories.map((c) => c.total));

  const rows = categories
    .map((c, idx) => {
      const y = padTop + idx * rowH;
      const totalW = Math.round((c.total / maxTotal) * barAreaW);
      const activeW = Math.round((c.active / maxTotal) * barAreaW);

      return `
        <g>
          <text x="${padLeft - 8}" y="${y + 17}" text-anchor="end" font-size="11" font-weight="600" fill="#141923">${escapeHtml(c.category)}</text>
          <rect class="chart-bar-h" x="${padLeft}" y="${y + 5}" width="${totalW}" height="16" rx="2" fill="#E5E2DC">
            <title>${escapeHtml(c.category)}: ${c.total} total</title>
          </rect>
          <rect class="chart-bar-h" x="${padLeft}" y="${y + 5}" width="${activeW}" height="16" rx="2" fill="#B91C1C">
            <title>${escapeHtml(c.category)}: ${c.active} active</title>
          </rect>
          <text x="${padLeft + totalW + 8}" y="${y + 17}" font-size="11" font-weight="700" fill="#141923">${c.active} / ${c.total}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img"
      aria-label="Horizontal bar chart of total versus active complaints by category">
      ${rows}
    </svg>
    <div class="ticket-meta mt-1">
      <span><strong>Legend:</strong></span>
      <span class="legend-crimson">Crimson = Active Backlog</span>
      <span class="legend-muted">Stone = Total Tickets (Active / Total)</span>
    </div>
  `;
}

export function mountAnalyticsModule(container, { announce }) {
  let showTrendTable = true;
  let showCategoryTable = true;
  let executiveSummary = '';
  let loadingSummary = false;
  let hasAnimatedBars = false;

  function render() {
    const state = loadState();
    const role = getRole();
    const nowMs = Date.now();

    const health = computeCampusHealthScore(state.grievances, nowMs);
    const trend = buildDailyTrendSeries(state.grievances, nowMs, 7);
    const categories = buildCategoryBreakdown(state.grievances, nowMs);
    container.classList.toggle('animate-bars-once', !hasAnimatedBars);

    container.innerHTML = `
      <header class="module-header">
        <div class="module-header-copy">
          <h1 class="page-title" tabindex="-1">Campus Health &amp; Operations Analytics</h1>
          <p>Deterministic Campus Health Score derived from active volume, SLA resolution speed, and recurring hotspots.</p>
        </div>
        <div class="header-actions">
          ${role === ROLES.ADMIN ? `
            <button type="button" id="analytics-ai-btn" class="btn btn-primary" ${loadingSummary ? 'disabled' : ''}>
              ${ICONS.spark}
              <span>${loadingSummary ? 'Summarizing...' : 'Generate Executive Brief'}</span>
            </button>
          ` : `<span class="badge badge-neutral">${ICONS.warn}<span>Read-Only Transparency View</span></span>`}
        </div>
      </header>

      ${loadingSummary ? `
        <div class="panel panel-loading" role="status" aria-live="polite">
          <span class="spinner" aria-hidden="true"></span>
          <div>
            <strong>Generating operations brief...</strong>
            <p class="small-text muted mt-1">Synthesizing current SLA backlogs and hotspot trends.</p>
          </div>
        </div>
      ` : ''}

      ${executiveSummary ? `
        <div class="panel panel-highlight" role="status" aria-live="polite">
          <strong>Operations Brief</strong>
          <p class="small-text mt-1">${escapeHtml(executiveSummary)}</p>
        </div>
      ` : ''}

      <section class="kpi-grid" aria-label="Campus health summary metrics">
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Campus Health Score</span>${ICONS.kpiHeart}</div>
          <div class="panel-row-between">
            <strong class="kpi-value">${health.score} / 100</strong>
            ${renderHealthBadge(health.grade)}
          </div>
          <span class="kpi-micro">Target: 80+ Healthy</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Active / Total Tickets</span>${ICONS.kpiTickets}</div>
          <strong class="kpi-value">${health.metrics.active} / ${health.metrics.total}</strong>
          <span class="kpi-micro">${health.metrics.breachedActive} active SLA breaches</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Avg Resolution Time</span>${ICONS.kpiClock}</div>
          <strong class="kpi-value">${health.metrics.avgResolutionHours}h</strong>
          <span class="kpi-micro">Baseline: 8h before penalty</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Active High Hotspots</span>${ICONS.kpiPin}</div>
          <strong class="kpi-value ${health.metrics.activeHotspots > 0 ? 'text-danger' : ''}">${health.metrics.activeHotspots}</strong>
          <span class="kpi-micro">Clusters with 2+ open tickets</span>
        </div>
      </section>

      <section class="panel mt-2" aria-labelledby="score-breakdown-heading">
        <h2 id="score-breakdown-heading">Health Score Formula Breakdown (Starts at 100)</h2>
        <div class="table-scroll" tabindex="0" aria-label="Health score formula breakdown">
          <table class="data-table responsive-table" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Factor</th>
                <th scope="col" role="columnheader">Observed Metric</th>
                <th scope="col" role="columnheader">Max Penalty</th>
                <th scope="col" role="columnheader">Applied Deduction</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              <tr role="row">
                <td role="cell" data-label="Factor">Active Volume &amp; SLA Breaches</td>
                <td role="cell" data-label="Observed Metric">${health.metrics.active} active, ${health.metrics.breachedActive} breached</td>
                <td role="cell" data-label="Max Penalty">-35 pts</td>
                <td role="cell" data-label="Applied Deduction"><span class="ticket-id">-${health.breakdown.volumePenalty} pts</span></td>
              </tr>
              <tr role="row">
                <td role="cell" data-label="Factor">Resolution Time (Baseline 8h)</td>
                <td role="cell" data-label="Observed Metric">${health.metrics.avgResolutionHours}h average</td>
                <td role="cell" data-label="Max Penalty">-35 pts</td>
                <td role="cell" data-label="Applied Deduction"><span class="ticket-id">-${health.breakdown.resolutionTimePenalty} pts</span></td>
              </tr>
              <tr role="row">
                <td role="cell" data-label="Factor">Location/Category Hotspots</td>
                <td role="cell" data-label="Observed Metric">${health.metrics.activeHotspots} high-severity clusters</td>
                <td role="cell" data-label="Max Penalty">-30 pts</td>
                <td role="cell" data-label="Applied Deduction"><span class="ticket-id">-${health.breakdown.hotspotPenalty} pts</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="two-col-equal mt-2">
        <section class="panel" aria-labelledby="trend-chart-heading">
          <div class="panel-row-between wrap-gap">
            <h2 id="trend-chart-heading">7-Day Ticket Volume Trend</h2>
            <button type="button" id="toggle-trend-table" class="btn btn-secondary btn-sm"
              aria-expanded="${String(showTrendTable)}" aria-controls="trend-table-wrap">
              ${showTrendTable ? 'Hide Data Table' : 'View Data Table'}
            </button>
          </div>

          <div class="chart-box" tabindex="0" aria-label="7-day ticket volume chart container">
            ${renderTrendSvg(trend)}
          </div>

          <div id="trend-table-wrap" class="table-scroll mt-2" ${showTrendTable ? '' : 'hidden'}>
            <table class="data-table responsive-table" role="table">
              <caption>Daily opened and resolved complaints (last 7 days)</caption>
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">Date</th>
                  <th scope="col" role="columnheader">Opened</th>
                  <th scope="col" role="columnheader">Resolved</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                ${trend.map((d) => `
                  <tr role="row">
                    <td role="cell" data-label="Date"><span class="mono-ts">${escapeHtml(d.date)}</span></td>
                    <td role="cell" data-label="Opened">${d.opened}</td>
                    <td role="cell" data-label="Resolved">${d.resolved}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </section>

        <section class="panel" aria-labelledby="cat-chart-heading">
          <div class="panel-row-between wrap-gap">
            <h2 id="cat-chart-heading">Complaints by Category</h2>
            <button type="button" id="toggle-cat-table" class="btn btn-secondary btn-sm"
              aria-expanded="${String(showCategoryTable)}" aria-controls="cat-table-wrap">
              ${showCategoryTable ? 'Hide Data Table' : 'View Data Table'}
            </button>
          </div>

          <div class="chart-box" tabindex="0" aria-label="Category complaints chart container">
            ${renderCategorySvg(categories)}
          </div>

          <div id="cat-table-wrap" class="table-scroll mt-2" ${showCategoryTable ? '' : 'hidden'}>
            <table class="data-table responsive-table" role="table">
              <caption>Complaint counts, backlog, and average priority by category</caption>
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">Category</th>
                  <th scope="col" role="columnheader">Total</th>
                  <th scope="col" role="columnheader">Active</th>
                  <th scope="col" role="columnheader">Breached</th>
                  <th scope="col" role="columnheader">Avg Priority</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                ${categories.map((c) => `
                  <tr role="row">
                    <td role="cell" data-label="Category">${escapeHtml(c.category)}</td>
                    <td role="cell" data-label="Total">${c.total}</td>
                    <td role="cell" data-label="Active">${c.active}</td>
                    <td role="cell" data-label="Breached">${c.breached}</td>
                    <td role="cell" data-label="Avg Priority"><span class="ticket-id">${c.avgPriority}</span></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `;

    hasAnimatedBars = true;
    animateKpiCounts(container, 'analytics');
    bindEvents(health, categories);
  }

  function bindEvents(health, categories) {
    const trendBtn = container.querySelector('#toggle-trend-table');
    if (trendBtn) {
      trendBtn.addEventListener('click', () => {
        showTrendTable = !showTrendTable;
        render();
      });
    }

    const catBtn = container.querySelector('#toggle-cat-table');
    if (catBtn) {
      catBtn.addEventListener('click', () => {
        showCategoryTable = !showCategoryTable;
        render();
      });
    }

    const aiBtn = container.querySelector('#analytics-ai-btn');
    if (aiBtn) {
      aiBtn.addEventListener('click', async () => {
        if (loadingSummary) return;
        loadingSummary = true;
        render();

        const topCats = categories.slice(0, 3).map((c) => `${c.category}: ${c.active} active`).join(', ');
        const summaryInput = `Health Score ${health.score}/100 (${health.grade}); Active ${health.metrics.active}, Breached ${health.metrics.breachedActive}, Avg Resolution ${health.metrics.avgResolutionHours}h, Hotspots ${health.metrics.activeHotspots}. Top backlogs: ${topCats}.`;
        const res = await callSharedAi('analytics_summary', { summary: summaryInput });
        executiveSummary = `${res.explanation} (${res.source === 'gemini' ? 'Gemini AI' : 'Rule Fallback'})`;
        loadingSummary = false;
        announce('Operations brief updated.');
        render();
      });
    }
  }

  render();
  return { refresh: render };
}
