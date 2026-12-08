import { loadState } from '../../../shared/storage.js';
import { getRole, ROLES } from '../../../shared/role.js';
import { callSharedAi } from '../../../shared/ai-client.js';
import { escapeHtml } from '../../../shared/utils.js';
import {
  computeCampusHealthScore,
  buildDailyTrendSeries,
  buildCategoryBreakdown
} from '../logic/analytics-logic.js';

function getHealthBadgeClass(grade) {
  if (grade === 'Healthy') return 'badge-success';
  if (grade === 'Moderate') return 'badge-warn';
  return 'badge-danger';
}

function renderTrendSvg(series) {
  const width = 560;
  const height = 210;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxVal = Math.max(2, ...series.map((d) => Math.max(d.opened, d.resolved)));
  const groupW = chartW / series.length;
  const barW = Math.min(18, Math.max(8, Math.floor((groupW - 12) / 2)));

  const bars = series
    .map((d, i) => {
      const gx = padLeft + i * groupW + groupW / 2;
      const openH = Math.round((d.opened / maxVal) * chartH);
      const resH = Math.round((d.resolved / maxVal) * chartH);
      const openY = padTop + chartH - openH;
      const resY = padTop + chartH - resH;

      return `
        <g>
          <rect x="${(gx - barW - 2).toFixed(1)}" y="${openY}" width="${barW}" height="${openH}" fill="#1d4ed8">
            <title>${escapeHtml(d.date)}: ${d.opened} opened</title>
          </rect>
          <rect x="${(gx + 2).toFixed(1)}" y="${resY}" width="${barW}" height="${resH}" fill="#166534">
            <title>${escapeHtml(d.date)}: ${d.resolved} resolved</title>
          </rect>
          <text x="${gx.toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="11" fill="#475569">${escapeHtml(d.label)}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img"
      aria-label="7-day complaint trend bar chart comparing opened and resolved tickets per day">
      <line x1="${padLeft}" y1="${padTop + chartH}" x2="${width - padRight}" y2="${padTop + chartH}" stroke="#94a3b8" stroke-width="1" />
      <line x1="${padLeft}" y1="${padTop}" x2="${padLeft}" y2="${padTop + chartH}" stroke="#94a3b8" stroke-width="1" />
      <text x="${padLeft - 6}" y="${padTop + 4}" text-anchor="end" font-size="11" fill="#475569">${maxVal}</text>
      <text x="${padLeft - 6}" y="${padTop + chartH}" text-anchor="end" font-size="11" fill="#475569">0</text>
      ${bars}
    </svg>
    <div class="ticket-meta mt-1">
      <span><strong>Legend:</strong></span>
      <span style="color:#1d4ed8;">Solid Blue = Opened</span>
      <span style="color:#166534;">Solid Green = Resolved</span>
    </div>
  `;
}

function renderCategorySvg(categories) {
  if (categories.length === 0) {
    return '<p class="small-text muted">No category data available.</p>';
  }

  const rowH = 30;
  const padLeft = 165;
  const padRight = 34;
  const padTop = 10;
  const width = 560;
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
          <text x="${padLeft - 8}" y="${y + 15}" text-anchor="end" font-size="11" fill="#0f172a">${escapeHtml(c.category)}</text>
          <rect x="${padLeft}" y="${y + 4}" width="${totalW}" height="14" fill="#cbd5e1">
            <title>${escapeHtml(c.category)}: ${c.total} total</title>
          </rect>
          <rect x="${padLeft}" y="${y + 4}" width="${activeW}" height="14" fill="#b91c1c">
            <title>${escapeHtml(c.category)}: ${c.active} active</title>
          </rect>
          <text x="${padLeft + totalW + 6}" y="${y + 15}" font-size="11" fill="#475569">${c.active}/${c.total}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img"
      aria-label="Horizontal bar chart of total vs active complaints by category">
      ${rows}
    </svg>
    <div class="ticket-meta mt-1">
      <span><strong>Legend:</strong></span>
      <span style="color:#b91c1c;">Red = Active Backlog</span>
      <span style="color:#475569;">Gray = Total Tickets (Active/Total)</span>
    </div>
  `;
}

export function mountAnalyticsModule(container, { announce }) {
  let showTrendTable = true;
  let showCategoryTable = true;
  let executiveSummary = '';
  let loadingSummary = false;

  function render() {
    const state = loadState();
    const role = getRole();
    const nowMs = Date.now();

    const health = computeCampusHealthScore(state.grievances, nowMs);
    const trend = buildDailyTrendSeries(state.grievances, nowMs, 7);
    const categories = buildCategoryBreakdown(state.grievances, nowMs);

    container.innerHTML = `
      <div class="module-header">
        <div>
          <h2>Campus Health &amp; Operations Analytics</h2>
          <p class="muted">Deterministic Campus Health Score derived from active volume, SLA resolution speed, and recurring hotspots.</p>
        </div>
        <div class="filter-bar">
          ${role === ROLES.ADMIN ? `
            <button type="button" id="analytics-ai-btn" class="btn btn-secondary" ${loadingSummary ? 'disabled' : ''}>
              ${loadingSummary ? 'Summarizing...' : 'Generate Executive Brief'}
            </button>
          ` : `<span class="badge badge-neutral">Read-Only Transparency View</span>`}
        </div>
      </div>

      ${executiveSummary ? `
        <div class="panel panel-highlight" role="status">
          <strong>Operations Brief:</strong>
          <p class="small-text mt-1">${escapeHtml(executiveSummary)}</p>
        </div>
      ` : ''}

      <div class="kpi-grid" role="region" aria-label="Campus health summary metrics">
        <div class="kpi-card">
          <span class="kpi-label">Campus Health Score</span>
          <div class="panel-row-between">
            <strong class="kpi-value">${health.score} / 100</strong>
            <span class="badge ${getHealthBadgeClass(health.grade)}">${escapeHtml(health.grade)}</span>
          </div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Active / Total Tickets</span>
          <strong class="kpi-value">${health.metrics.active} / ${health.metrics.total}</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Avg Resolution Time</span>
          <strong class="kpi-value">${health.metrics.avgResolutionHours}h</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Active High Hotspots</span>
          <strong class="kpi-value ${health.metrics.activeHotspots > 0 ? 'text-danger' : ''}">${health.metrics.activeHotspots}</strong>
        </div>
      </div>

      <section class="panel mt-2" aria-labelledby="score-breakdown-heading">
        <h3 id="score-breakdown-heading">Health Score Formula Breakdown (Starts at 100)</h3>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">Factor</th>
                <th scope="col">Observed Metric</th>
                <th scope="col">Max Penalty</th>
                <th scope="col">Applied Deduction</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Active Volume &amp; SLA Breaches</td>
                <td>${health.metrics.active} active, ${health.metrics.breachedActive} breached</td>
                <td>-35 pts</td>
                <td>-${health.breakdown.volumePenalty} pts</td>
              </tr>
              <tr>
                <td>Resolution Time (Baseline 8h)</td>
                <td>${health.metrics.avgResolutionHours}h average</td>
                <td>-35 pts</td>
                <td>-${health.breakdown.resolutionTimePenalty} pts</td>
              </tr>
              <tr>
                <td>Location/Category Hotspots</td>
                <td>${health.metrics.activeHotspots} high-severity clusters</td>
                <td>-30 pts</td>
                <td>-${health.breakdown.hotspotPenalty} pts</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="two-col-layout mt-2">
        <section class="panel" aria-labelledby="trend-chart-heading">
          <div class="panel-row-between wrap-gap">
            <h3 id="trend-chart-heading">7-Day Ticket Volume Trend</h3>
            <button type="button" id="toggle-trend-table" class="btn btn-ghost btn-sm"
              aria-expanded="${String(showTrendTable)}" aria-controls="trend-table-wrap">
              ${showTrendTable ? 'Hide Data Table' : 'View Data Table'}
            </button>
          </div>

          <div class="chart-box">
            ${renderTrendSvg(trend)}
          </div>

          <div id="trend-table-wrap" class="table-scroll mt-2" ${showTrendTable ? '' : 'hidden'}>
            <table class="data-table">
              <caption>Daily opened and resolved complaints (last 7 days)</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Opened</th>
                  <th scope="col">Resolved</th>
                </tr>
              </thead>
              <tbody>
                ${trend.map((d) => `
                  <tr>
                    <td>${escapeHtml(d.date)}</td>
                    <td>${d.opened}</td>
                    <td>${d.resolved}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </section>

        <section class="panel" aria-labelledby="cat-chart-heading">
          <div class="panel-row-between wrap-gap">
            <h3 id="cat-chart-heading">Complaints by Category</h3>
            <button type="button" id="toggle-cat-table" class="btn btn-ghost btn-sm"
              aria-expanded="${String(showCategoryTable)}" aria-controls="cat-table-wrap">
              ${showCategoryTable ? 'Hide Data Table' : 'View Data Table'}
            </button>
          </div>

          <div class="chart-box">
            ${renderCategorySvg(categories)}
          </div>

          <div id="cat-table-wrap" class="table-scroll mt-2" ${showCategoryTable ? '' : 'hidden'}>
            <table class="data-table">
              <caption>Complaint counts, backlog, and average priority by category</caption>
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Total</th>
                  <th scope="col">Active</th>
                  <th scope="col">Breached</th>
                  <th scope="col">Avg Priority</th>
                </tr>
              </thead>
              <tbody>
                ${categories.map((c) => `
                  <tr>
                    <td>${escapeHtml(c.category)}</td>
                    <td>${c.total}</td>
                    <td>${c.active}</td>
                    <td>${c.breached}</td>
                    <td>${c.avgPriority}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `;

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
