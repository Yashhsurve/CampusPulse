import { CAMPUS_LOCATIONS } from '../../../shared/seed.js';
import { loadState, updateStateSlice } from '../../../shared/storage.js';
import { getRole, ROLES } from '../../../shared/role.js';
import { callSharedAi } from '../../../shared/ai-client.js';
import { animateKpiCounts, showToast } from '../../../shared/ui-motion.js';
import { escapeHtml, formatDateTime, formatHoursCompact, generateId } from '../../../shared/utils.js';
import {
  GRIEVANCE_STATUSES,
  validateGrievanceInput,
  enrichGrievance,
  sortAdminTriageQueue,
  detectHotspots,
  createGrievanceRecord,
  updateGrievanceStatus,
  computeSlaBurndown,
  predictLocalTriagePreview
} from '../logic/grievance-logic.js';

const ICONS = {
  clock: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  alert: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  check: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
  progress: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  inbox: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>`,
  kpiOpen: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
  kpiBreach: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/></svg>`,
  kpiHotspot: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
  kpiDone: `<svg class="kpi-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`
};

function renderStatusChip(status, animateBadge = false) {
  const extra = animateBadge ? ' is-badge-updated' : '';
  if (status === 'Resolved') {
    return `<span class="badge badge-success${extra}">${ICONS.check}<span>${escapeHtml(status)}</span></span>`;
  }
  if (status === 'In Progress') {
    return `<span class="badge badge-info${extra}">${ICONS.progress}<span>${escapeHtml(status)}</span></span>`;
  }
  return `<span class="badge badge-warn${extra}">${ICONS.clock}<span>${escapeHtml(status)}</span></span>`;
}

function renderSlaChip(sla, pulseOnce = false) {
  const slaStatus = sla.slaStatus;
  const pulseClass = pulseOnce ? ' is-badge-pulse-once' : '';
  if (slaStatus === 'SLA Breached') {
    const overText = formatHoursCompact(sla.remainingHours);
    return `<span class="badge badge-danger${pulseClass}">${ICONS.alert}<span>SLA Breached, ${escapeHtml(overText)} over</span></span>`;
  }
  if (slaStatus === 'Breached (Resolved)') {
    return `<span class="badge badge-danger">${ICONS.alert}<span>${escapeHtml(slaStatus)}</span></span>`;
  }
  if (slaStatus === 'Due Soon') {
    return `<span class="badge badge-warn">${ICONS.clock}<span>${escapeHtml(slaStatus)}</span></span>`;
  }
  if (slaStatus === 'Met SLA') {
    return `<span class="badge badge-success">${ICONS.check}<span>${escapeHtml(slaStatus)}</span></span>`;
  }
  return `<span class="badge badge-neutral">${ICONS.clock}<span>${escapeHtml(slaStatus)}</span></span>`;
}

function getUrgencyBarClass(ticket) {
  if (ticket.status === 'Resolved') return 'urgency-bar-resolved';
  if (ticket.sla?.isBreached || ticket.urgency >= 5) return 'urgency-bar-critical';
  if (ticket.urgency >= 3) return 'urgency-bar-high';
  return 'urgency-bar-medium';
}

function renderPriorityBadge(t) {
  const tipId = `ptip-${escapeHtml(t.id)}`;
  return `
    <span class="priority-tip-wrap">
      <button type="button" class="priority-badge-btn" aria-describedby="${tipId}">
        Priority ${t.priorityScore}
      </button>
      <span id="${tipId}" role="tooltip" class="priority-tooltip">
        Urgency (${t.urgency}) x Safety (${t.safetyRisk}) x Repeat (${t.repeatCount}) = ${t.priorityScore}
      </span>
    </span>
  `;
}

function renderBurndownBar(ticket, nowMs) {
  const burn = computeSlaBurndown({
    createdAt: ticket.createdAt,
    slaHours: ticket.slaHours,
    nowMs,
    status: ticket.status,
    resolvedAt: ticket.resolvedAt
  });

  const isRed = burn.state === 'breached' || burn.state === 'at-deadline';
  const widthPct = isRed ? 100 : burn.percentRemaining;
  const fillClass = isRed
    ? 'sla-fill-breached'
    : burn.state === 'amber'
      ? 'sla-fill-amber'
      : 'sla-fill-green';

  return `
    <div class="sla-burndown" role="img" aria-label="${escapeHtml(burn.label)}" title="${escapeHtml(burn.label)}">
      <svg class="burndown-svg" viewBox="0 0 100 3" preserveAspectRatio="none" aria-hidden="true">
        <rect class="sla-burndown-fill ${fillClass}" x="0" y="0" width="${widthPct}" height="3" />
      </svg>
    </div>
  `;
}

function computeAverageResolution(sorted) {
  const resolved = sorted.filter((g) => g.status === 'Resolved');
  if (resolved.length === 0) return '0h';
  const avg = resolved.reduce((sum, g) => sum + (g.sla?.elapsedHours || 0), 0) / resolved.length;
  return formatHoursCompact(avg);
}

function getTopLocation(items) {
  if (!items || items.length === 0) return '';
  const counts = new Map();
  for (const item of items) {
    counts.set(item.location, (counts.get(item.location) || 0) + 1);
  }
  const top = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0];
  if (!top) return '';
  const shortLoc = top[0].split(' - ')[0];
  return `${top[1]} in ${shortLoc}`;
}

function getTopQuickLocations(grievances, limit = 5) {
  const counts = new Map();
  for (const loc of CAMPUS_LOCATIONS) {
    counts.set(loc, 0);
  }
  for (const g of grievances) {
    if (counts.has(g.location)) {
      counts.set(g.location, counts.get(g.location) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([loc]) => loc);
}

function formatPreviewHtml(preview) {
  const similarWord = preview.similarCount === 1 ? 'similar open ticket' : 'similar open tickets';
  return `
    <div class="triage-preview-main">
      Predicted route: <strong>${escapeHtml(preview.department)}</strong> |
      Est. SLA: <strong>${preview.slaHours}h</strong> |
      <strong>${preview.similarCount}</strong> ${similarWord} found
    </div>
    <div class="triage-preview-note">Preview. Final classification by AI on submit.</div>
  `;
}

export function mountGrievanceModule(container, { announce }) {
  let statusFilter = 'active';
  let departmentFilter = 'all';
  let adminKpiFilter = null;
  let studentKpiFilter = null;
  let lastTriageBanner = null;
  let formError = '';
  let isSubmitting = false;
  let draftInput = { title: '', location: '', description: '' };
  let previewDebounceTimer = null;

  // Micro-interaction state (never runs on initial restored load)
  let hasInitialized = false;
  let hasAnimatedBars = false;
  let lastSubmittedTicketId = null;
  let lastUpdatedTicketId = null;
  let justFiltered = false;
  const seenBreachIds = new Set();
  const seenHotspotKeys = new Set();

  function render() {
    const state = loadState();
    const role = getRole();
    const nowMs = Date.now();
    const enriched = state.grievances.map((g) => enrichGrievance(g, state.grievances, nowMs));
    const sorted = sortAdminTriageQueue(enriched);
    const hotspots = detectHotspots(enriched);

    const newBreachIds = new Set();
    const newHotspotKeys = new Set();

    if (!hasInitialized) {
      for (const g of sorted) {
        if (g.sla?.isBreached && g.status !== 'Resolved') seenBreachIds.add(g.id);
      }
      for (const h of hotspots) {
        seenHotspotKeys.add(`${h.location}::${h.category}`);
      }
    } else {
      for (const g of sorted) {
        if (g.sla?.isBreached && g.status !== 'Resolved' && !seenBreachIds.has(g.id)) {
          newBreachIds.add(g.id);
          seenBreachIds.add(g.id);
        }
      }
      for (const h of hotspots) {
        const hk = `${h.location}::${h.category}`;
        if (!seenHotspotKeys.has(hk)) {
          newHotspotKeys.add(hk);
          seenHotspotKeys.add(hk);
        }
      }
    }

    container.classList.toggle('animate-bars-once', !hasAnimatedBars);

    if (role === ROLES.ADMIN) {
      renderAdminView(sorted, hotspots, nowMs, newBreachIds, newHotspotKeys);
      animateKpiCounts(container, 'grv-admin');
    } else {
      renderStudentView(sorted, state.profile, state.grievances, nowMs, newBreachIds);
      animateKpiCounts(container, 'grv-student');
    }

    hasInitialized = true;
    hasAnimatedBars = true;
    lastSubmittedTicketId = null;
    lastUpdatedTicketId = null;
    justFiltered = false;
  }

  function renderStudentView(sorted, profile, rawGrievances, nowMs, newBreachIds) {
    const myTickets = sorted.filter((g) => g.submittedBy === profile.rollNumber || g.submittedBy === 'Student');
    const otherActive = sorted.filter((g) => g.submittedBy !== profile.rollNumber && g.status !== 'Resolved').slice(0, 4);
    const openItems = sorted.filter((g) => g.status !== 'Resolved');
    const breachedItems = openItems.filter((g) => g.sla.isBreached);
    const resolvedItems = sorted.filter((g) => g.status === 'Resolved');
    const avgResolution = computeAverageResolution(sorted);

    const breachMicro = breachedItems.length > 0 ? getTopLocation(breachedItems) : 'No active breaches';
    const openMicro = openItems.length > 0 ? getTopLocation(openItems) : 'Queue clear';
    const myActiveCount = myTickets.filter((t) => t.status !== 'Resolved').length;
    const quickLocations = getTopQuickLocations(rawGrievances, 5);
    const initialPreview = predictLocalTriagePreview(draftInput, rawGrievances);

    let filteredList = null;
    let filteredHeading = '';
    if (studentKpiFilter === 'mine') {
      filteredList = myTickets;
      filteredHeading = `Filtered: Your Tickets (${filteredList.length})`;
    } else if (studentKpiFilter === 'open') {
      filteredList = openItems;
      filteredHeading = `Filtered: Campus Open Issues (${filteredList.length})`;
    } else if (studentKpiFilter === 'breached') {
      filteredList = breachedItems;
      filteredHeading = `Filtered: SLA Breached Tickets (${filteredList.length})`;
    } else if (studentKpiFilter === 'resolved') {
      filteredList = resolvedItems;
      filteredHeading = `Filtered: Resolved Tickets (${filteredList.length})`;
    }

    const listFadeClass = justFiltered ? ' is-list-fading' : '';

    container.innerHTML = `
      <header class="module-header">
        <div class="module-header-copy">
          <h1 class="page-title" tabindex="-1">Grievance Submission &amp; Triage</h1>
          <p>Report hostel, mess, IT, lab, or campus safety issues. Gemini classifies urgency while deterministic rules route departments and enforce SLAs.</p>
        </div>
        <div class="header-actions">
          <div class="meta-chip">Student ID: ${escapeHtml(profile.rollNumber)}</div>
        </div>
      </header>

      <section class="kpi-grid" aria-label="Grievance summary filters">
        <button type="button" class="kpi-card kpi-btn" data-student-kpi="mine" aria-pressed="${String(studentKpiFilter === 'mine')}">
          <div class="kpi-head"><span class="kpi-label">Your Tickets</span>${ICONS.kpiDone}</div>
          <strong class="kpi-value" data-kpi-key="mine">${myTickets.length}</strong>
          <span class="kpi-micro">${myActiveCount} currently active</span>
        </button>

        <button type="button" class="kpi-card kpi-btn" data-student-kpi="open" aria-pressed="${String(studentKpiFilter === 'open')}">
          <div class="kpi-head"><span class="kpi-label">Campus Open Issues</span>${ICONS.kpiOpen}</div>
          <strong class="kpi-value" data-kpi-key="open">${openItems.length}</strong>
          <span class="kpi-micro">${escapeHtml(openMicro)}</span>
        </button>

        <button type="button" class="kpi-card kpi-btn" data-student-kpi="breached" aria-pressed="${String(studentKpiFilter === 'breached')}">
          <div class="kpi-head"><span class="kpi-label">SLA Breached</span>${ICONS.kpiBreach}</div>
          <strong class="kpi-value ${breachedItems.length > 0 ? 'text-danger' : ''}" data-kpi-key="breached">${breachedItems.length}</strong>
          <span class="kpi-micro">${escapeHtml(breachMicro)}</span>
        </button>

        <button type="button" class="kpi-card kpi-btn" data-student-kpi="resolved" aria-pressed="${String(studentKpiFilter === 'resolved')}">
          <div class="kpi-head"><span class="kpi-label">Avg Resolution</span>${ICONS.kpiHotspot}</div>
          <strong class="kpi-value" data-kpi-key="avg-res">${escapeHtml(avgResolution)}</strong>
          <span class="kpi-micro">Target: under 12h · ${resolvedItems.length} resolved</span>
        </button>
      </section>

      ${lastTriageBanner ? `
        <div class="panel panel-highlight" role="status" aria-live="polite">
          <div class="panel-row-between wrap-gap">
            <strong>Ticket <span class="ticket-id">${escapeHtml(lastTriageBanner.id)}</span> Logged &amp; Triaged</strong>
            <span class="badge ${lastTriageBanner.aiSource === 'gemini' ? 'badge-success' : 'badge-neutral'}">
              ${ICONS.check}
              <span>Classifier: ${lastTriageBanner.aiSource === 'gemini' ? 'Gemini AI' : 'Rule Fallback'}</span>
            </span>
          </div>
          <p class="small-text mt-1">
            Category: <strong>${escapeHtml(lastTriageBanner.category)}</strong> |
            Routed Department: <strong>${escapeHtml(lastTriageBanner.department)}</strong> |
            Priority Score: <span class="ticket-id">${lastTriageBanner.priorityScore}</span>
            | SLA Target: <strong>${lastTriageBanner.slaHours}h</strong>
          </p>
          ${lastTriageBanner.aiReason ? `<p class="small-text muted mt-1">${escapeHtml(lastTriageBanner.aiReason)}</p>` : ''}
        </div>
      ` : ''}

      <div class="two-col-layout">
        <section class="panel" aria-labelledby="grievance-form-heading">
          <h2 id="grievance-form-heading">Submit New Grievance</h2>
          <form id="grievance-form" novalidate class="stack-form">
            <div class="field">
              <label for="grv-title">Issue Title <span class="required">*</span></label>
              <input id="grv-title" name="title" type="text" maxlength="160" required
                aria-describedby="grv-title-hint${formError ? ' grv-form-error' : ''}"
                value="${escapeHtml(draftInput.title)}"
                placeholder="e.g., Water cooler leaking on 2nd floor" />
              <span id="grv-title-hint" class="field-hint">4 to 160 characters summarizing the issue</span>
            </div>

            <div class="field">
              <label for="grv-location">Campus Location <span class="required">*</span></label>
              <select id="grv-location" name="location" required ${formError ? 'aria-describedby="grv-form-error"' : ''}>
                <option value="">Select location...</option>
                ${CAMPUS_LOCATIONS.map((loc) => `<option value="${escapeHtml(loc)}" ${draftInput.location === loc ? 'selected' : ''}>${escapeHtml(loc)}</option>`).join('')}
              </select>
              <div class="chip-row" role="group" aria-label="Quick location select">
                ${quickLocations.map((loc) => `
                  <button type="button" class="quick-chip" data-quick-location="${escapeHtml(loc)}"
                    aria-pressed="${String(draftInput.location === loc)}">${escapeHtml(loc.split(' - ')[0])}</button>
                `).join('')}
              </div>
            </div>

            <div class="field">
              <label for="grv-description">Description <span class="required">*</span></label>
              <textarea id="grv-description" name="description" rows="4" maxlength="1200" required
                aria-describedby="grv-desc-hint grv-desc-count${formError ? ' grv-form-error' : ''}"
                placeholder="Describe exact room/wing, since when it has been occurring, and any safety concern.">${escapeHtml(draftInput.description)}</textarea>
              <div class="field-hint-row">
                <span id="grv-desc-hint" class="field-hint">Minimum 10 characters</span>
                <span class="field-hint mono-ts" id="grv-desc-count">${draftInput.description.length} / 1200 characters</span>
              </div>
            </div>

            <div id="grv-live-preview" class="triage-preview-strip" aria-live="polite" aria-atomic="true">
              ${formatPreviewHtml(initialPreview)}
            </div>

            <div aria-live="assertive">
              ${formError ? `<div id="grv-form-error" class="alert-error" role="alert" tabindex="-1">${ICONS.alert}<span>${escapeHtml(formError)}</span></div>` : ''}
            </div>

            <div class="form-actions">
              <button type="submit" id="grv-submit-btn" class="btn btn-primary" aria-busy="${String(isSubmitting)}" ${isSubmitting ? 'disabled' : ''}>
                ${isSubmitting ? '<span class="btn-spinner" aria-hidden="true"></span><span>AI is triaging...</span>' : '<span>Submit Grievance</span>'}
              </button>
            </div>
          </form>
        </section>

        <section class="panel" aria-labelledby="my-tickets-heading">
          ${filteredList !== null ? `
            <div class="panel-row-between wrap-gap">
              <h2 id="my-tickets-heading">${escapeHtml(filteredHeading)}</h2>
              <button type="button" class="btn btn-ghost btn-sm" id="student-clear-kpi">Clear Filter</button>
            </div>
            ${filteredList.length === 0 ? `
              <div class="empty-state${listFadeClass}">
                ${ICONS.inbox}
                <p class="small-text">No tickets match this KPI filter.</p>
              </div>
            ` : `
              <ul class="ticket-list${listFadeClass}">
                ${filteredList.map((t) => renderTicketItem(t, nowMs, newBreachIds)).join('')}
              </ul>
            `}
          ` : `
            <div class="panel-row-between">
              <h2 id="my-tickets-heading">Your Submitted Tickets (${myTickets.length})</h2>
            </div>
            ${myTickets.length === 0 ? `
              <div class="empty-state${listFadeClass}">
                ${ICONS.inbox}
                <p class="small-text">You have not submitted any tickets yet. Use the form to report an issue.</p>
              </div>
            ` : `
              <ul class="ticket-list${listFadeClass}">
                ${myTickets.map((t) => renderTicketItem(t, nowMs, newBreachIds)).join('')}
              </ul>
            `}

            <h3 class="section-subhead">Active Campus Tickets (Peer Visibility)</h3>
            ${otherActive.length === 0 ? `
              <div class="empty-state">
                ${ICONS.inbox}
                <p class="small-text">No other active campus tickets right now.</p>
              </div>
            ` : `
              <ul class="ticket-list">
                ${otherActive.map((t) => renderTicketItem(t, nowMs, newBreachIds)).join('')}
              </ul>
            `}
          `}
        </section>
      </div>
    `;

    bindStudentEvents();
  }

  function renderTicketItem(t, nowMs, newBreachIds) {
    const remainingText =
      t.status === 'Resolved'
        ? `Resolved in ${formatHoursCompact(t.sla.elapsedHours)}`
        : t.sla.isBreached
          ? `Overdue by ${formatHoursCompact(t.sla.remainingHours)}`
          : `${formatHoursCompact(t.sla.remainingHours)} left`;

    const enterClass = lastSubmittedTicketId === t.id ? ' is-ticket-entering' : '';
    const pulseBreach = newBreachIds.has(t.id);

    return `
      <li class="ticket-card ${getUrgencyBarClass(t)}${enterClass}">
        <div class="ticket-body">
          <div class="panel-row-between wrap-gap">
            <span class="ticket-id">${escapeHtml(t.id)} · ${escapeHtml(t.location)}</span>
            <div class="badge-group">
              ${renderPriorityBadge(t)}
              ${renderStatusChip(t.status)}
              ${renderSlaChip(t.sla, pulseBreach)}
            </div>
          </div>
          <div class="ticket-title">${escapeHtml(t.title)}</div>
          <div class="ticket-meta">
            <span class="mono-ts">${escapeHtml(formatDateTime(t.createdAt))}</span>
            <span>${escapeHtml(remainingText)}</span>
          </div>
          ${t.adminNote ? `<div class="ticket-note"><strong>Admin note:</strong> ${escapeHtml(t.adminNote)}</div>` : ''}
        </div>
        <div class="ticket-spec-strip">
          <span>Dept: <strong>${escapeHtml(t.department)}</strong> · ${escapeHtml(t.category)}</span>
          <span class="ticket-spec-scores">Urgency ${t.urgency}/5 | Safety ${t.safetyRisk}x | Repeat ${t.repeatCount}x</span>
        </div>
        ${renderBurndownBar(t, nowMs)}
      </li>
    `;
  }

  function renderAdminView(sorted, hotspots, nowMs, newBreachIds, newHotspotKeys) {
    const activeItems = sorted.filter((g) => g.status !== 'Resolved');
    const breachedItems = activeItems.filter((g) => g.sla.isBreached);
    const resolvedItems = sorted.filter((g) => g.status === 'Resolved');
    const highHotspots = hotspots.filter((h) => h.activeCount >= 2);
    const hotspotKeys = new Set(highHotspots.map((h) => `${h.location}::${h.category}`));
    const avgResolution = computeAverageResolution(sorted);
    const departments = Array.from(new Set(sorted.map((g) => g.department))).sort();

    const activeMicro = activeItems.length > 0 ? getTopLocation(activeItems) : 'Queue clear';
    const breachMicro = breachedItems.length > 0 ? getTopLocation(breachedItems) : 'No active breaches';
    const hotspotMicro =
      highHotspots.length > 0 ? `Top: ${highHotspots[0].location.split(' - ')[0]}` : 'No repeat clusters';

    const effectiveStatus = adminKpiFilter || statusFilter;
    const filtered = sorted.filter((g) => {
      if (effectiveStatus === 'active' && g.status === 'Resolved') return false;
      if (effectiveStatus === 'breached' && (g.status === 'Resolved' || !g.sla.isBreached)) return false;
      if (effectiveStatus === 'hotspots' && !hotspotKeys.has(`${g.location}::${g.category}`)) return false;
      if (effectiveStatus === 'resolved' && g.status !== 'Resolved') return false;
      if (departmentFilter !== 'all' && g.department !== departmentFilter) return false;
      return true;
    });

    const listFadeClass = justFiltered ? ' is-list-fading' : '';

    container.innerHTML = `
      <header class="module-header">
        <div class="module-header-copy">
          <h1 class="page-title" tabindex="-1">Admin Grievance Triage Queue</h1>
          <p>Sorted deterministically by SLA breach state, priority score (Urgency x Safety Risk x Repeat Count), and ticket age.</p>
        </div>
        <div class="header-actions">
          <div class="meta-chip">${resolvedItems.length} Resolved · Avg ${escapeHtml(avgResolution)}</div>
        </div>
      </header>

      <section class="kpi-grid" aria-label="Grievance KPI summary filters">
        <button type="button" class="kpi-card kpi-btn" data-admin-kpi="active" aria-pressed="${String(adminKpiFilter === 'active')}">
          <div class="kpi-head"><span class="kpi-label">Active Tickets</span>${ICONS.kpiOpen}</div>
          <strong class="kpi-value" data-kpi-key="active">${activeItems.length}</strong>
          <span class="kpi-micro">${escapeHtml(activeMicro)}</span>
        </button>

        <button type="button" class="kpi-card kpi-btn" data-admin-kpi="breached" aria-pressed="${String(adminKpiFilter === 'breached')}">
          <div class="kpi-head"><span class="kpi-label">SLA Breached (Active)</span>${ICONS.kpiBreach}</div>
          <strong class="kpi-value ${breachedItems.length > 0 ? 'text-danger' : ''}" data-kpi-key="breached">${breachedItems.length}</strong>
          <span class="kpi-micro">${escapeHtml(breachMicro)}</span>
        </button>

        <button type="button" class="kpi-card kpi-btn" data-admin-kpi="hotspots" aria-pressed="${String(adminKpiFilter === 'hotspots')}">
          <div class="kpi-head"><span class="kpi-label">Active Hotspots</span>${ICONS.kpiHotspot}</div>
          <strong class="kpi-value" data-kpi-key="hotspots">${highHotspots.length}</strong>
          <span class="kpi-micro">${escapeHtml(hotspotMicro)}</span>
        </button>

        <button type="button" class="kpi-card kpi-btn" data-admin-kpi="resolved" aria-pressed="${String(adminKpiFilter === 'resolved')}">
          <div class="kpi-head"><span class="kpi-label">Avg Resolution Time</span>${ICONS.kpiDone}</div>
          <strong class="kpi-value" data-kpi-key="avg-res">${escapeHtml(avgResolution)}</strong>
          <span class="kpi-micro">Target: under 12h · ${resolvedItems.length} resolved</span>
        </button>
      </section>

      <section class="panel mt-2" aria-labelledby="hotspot-heading">
        <div class="panel-row-between wrap-gap">
          <h2 id="hotspot-heading">Repeat-Issue &amp; Hotspot Detection</h2>
          <span class="small-text muted">Clusters with 2+ complaints at the same location &amp; category</span>
        </div>
        ${hotspots.length === 0 ? `
          <div class="empty-state mt-1">
            ${ICONS.inbox}
            <p class="small-text">No repeat-issue hotspots detected currently.</p>
          </div>
        ` : `
          <div class="table-scroll mt-1" tabindex="0" aria-label="Repeat-issue hotspot table">
            <table class="data-table responsive-table" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">Location</th>
                  <th scope="col" role="columnheader">Category</th>
                  <th scope="col" role="columnheader">Department</th>
                  <th scope="col" role="columnheader">Total</th>
                  <th scope="col" role="columnheader">Active</th>
                  <th scope="col" role="columnheader">Max Priority</th>
                  <th scope="col" role="columnheader">Severity</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                ${hotspots.map((h) => {
                  const isNewHotspot = newHotspotKeys.has(`${h.location}::${h.category}`);
                  return `
                  <tr role="row">
                    <td role="cell" data-label="Location">${escapeHtml(h.location)}</td>
                    <td role="cell" data-label="Category">${escapeHtml(h.category)}</td>
                    <td role="cell" data-label="Department">${escapeHtml(h.department)}</td>
                    <td role="cell" data-label="Total">${h.totalCount}</td>
                    <td role="cell" data-label="Active">${h.activeCount}</td>
                    <td role="cell" data-label="Max Priority"><span class="ticket-id">${h.maxPriorityScore}</span></td>
                    <td role="cell" data-label="Severity">
                      <span class="badge ${h.severity === 'High' ? 'badge-danger' : 'badge-warn'}${isNewHotspot ? ' is-badge-pulse-once' : ''}">
                        ${h.severity === 'High' ? ICONS.alert : ICONS.clock}
                        <span>${escapeHtml(h.severity)}</span>
                      </span>
                    </td>
                  </tr>
                `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>

      <section class="panel mt-2" aria-labelledby="queue-heading">
        <div class="panel-row-between wrap-gap">
          <h2 id="queue-heading">Sorted Triage Queue (${filtered.length})</h2>
          <div class="filter-bar">
            <label for="grv-filter-status" class="sr-only">Filter by status</label>
            <select id="grv-filter-status">
              <option value="active" ${effectiveStatus === 'active' ? 'selected' : ''}>Active (Open / In Progress)</option>
              <option value="breached" ${effectiveStatus === 'breached' ? 'selected' : ''}>SLA Breached Only</option>
              <option value="hotspots" ${effectiveStatus === 'hotspots' ? 'selected' : ''}>Hotspot Tickets Only</option>
              <option value="resolved" ${effectiveStatus === 'resolved' ? 'selected' : ''}>Resolved</option>
              <option value="all" ${effectiveStatus === 'all' ? 'selected' : ''}>All Tickets</option>
            </select>

            <label for="grv-filter-dept" class="sr-only">Filter by department</label>
            <select id="grv-filter-dept">
              <option value="all">All Departments</option>
              ${departments.map((d) => `<option value="${escapeHtml(d)}" ${departmentFilter === d ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('')}
            </select>
          </div>
        </div>

        ${filtered.length === 0 ? `
          <div class="empty-state mt-2${listFadeClass}">
            ${ICONS.inbox}
            <p class="small-text">No tickets match the selected status or department filters.</p>
          </div>
        ` : `
          <div class="queue-list mt-2${listFadeClass}">
            ${filtered.map((t) => renderAdminQueueCard(t, nowMs, newBreachIds)).join('')}
          </div>
        `}
      </section>
    `;

    bindAdminEvents();
  }

  function renderAdminQueueCard(t, nowMs, newBreachIds) {
    const slaTimer =
      t.status === 'Resolved'
        ? `Resolved in ${formatHoursCompact(t.sla.elapsedHours)} (SLA ${t.sla.targetHours}h)`
        : t.sla.isBreached
          ? `Breached by ${formatHoursCompact(t.sla.remainingHours)} (SLA ${t.sla.targetHours}h)`
          : `${formatHoursCompact(t.sla.remainingHours)} remaining (SLA ${t.sla.targetHours}h)`;

    const wasUpdated = lastUpdatedTicketId === t.id;
    const pulseBreach = newBreachIds.has(t.id);

    return `
      <article class="queue-card ${getUrgencyBarClass(t)}${wasUpdated ? ' is-ticket-updated' : ''}" data-ticket-id="${escapeHtml(t.id)}">
        <div class="ticket-body">
          <div class="panel-row-between wrap-gap">
            <div>
              <span class="ticket-id">${escapeHtml(t.id)}</span>
              <span class="mono-ts"> · ${escapeHtml(t.location)} · ${escapeHtml(formatDateTime(t.createdAt))}</span>
              <h3 class="queue-title">${escapeHtml(t.title)}</h3>
            </div>
            <div class="badge-group">
              ${renderPriorityBadge(t)}
              ${renderStatusChip(t.status, wasUpdated)}
              ${renderSlaChip(t.sla, pulseBreach)}
            </div>
          </div>

          <p class="small-text mt-1">${escapeHtml(t.description)}</p>

          <div class="ticket-meta mt-1">
            <span>Sentiment: <strong>${escapeHtml(t.sentiment)}</strong></span>
            <span>${escapeHtml(slaTimer)}</span>
            <span>Classifier: ${t.aiSource === 'gemini' ? 'Gemini AI' : escapeHtml(t.aiSource || 'fallback')}</span>
          </div>

          <form class="inline-update-form" data-update-id="${escapeHtml(t.id)}">
            <div class="inline-field">
              <label for="status-${escapeHtml(t.id)}">Status</label>
              <select id="status-${escapeHtml(t.id)}" name="status">
                ${GRIEVANCE_STATUSES.map((s) => `<option value="${s}" ${t.status === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
            <div class="inline-field grow">
              <label for="note-${escapeHtml(t.id)}">Resolution / Action Note</label>
              <input id="note-${escapeHtml(t.id)}" name="adminNote" type="text" maxlength="300"
                value="${escapeHtml(t.adminNote || '')}" placeholder="Action taken or assignment note" />
            </div>
            <button type="submit" class="btn btn-primary">Save Update</button>
          </form>
        </div>
        <div class="ticket-spec-strip">
          <span>Dept: <strong>${escapeHtml(t.department)}</strong> · ${escapeHtml(t.category)}</span>
          <span class="ticket-spec-scores">Urgency ${t.urgency}/5 | Safety ${t.safetyRisk}x | Repeat ${t.repeatCount}x</span>
        </div>
        ${renderBurndownBar(t, nowMs)}
      </article>
    `;
  }

  function updateLivePreviewDom() {
    const previewEl = container.querySelector('#grv-live-preview');
    if (!previewEl) return;
    const state = loadState();
    const preview = predictLocalTriagePreview(draftInput, state.grievances);
    previewEl.innerHTML = formatPreviewHtml(preview);
  }

  function bindStudentEvents() {
    const form = container.querySelector('#grievance-form');
    const titleEl = container.querySelector('#grv-title');
    const locEl = container.querySelector('#grv-location');
    const descEl = container.querySelector('#grv-description');
    const counter = container.querySelector('#grv-desc-count');
    const quickChips = container.querySelectorAll('[data-quick-location]');

    container.querySelectorAll('[data-student-kpi]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-student-kpi');
        studentKpiFilter = studentKpiFilter === next ? null : next;
        justFiltered = true;
        announce(studentKpiFilter ? `Filtered tickets by ${next}.` : 'Cleared ticket filter.');
        render();
      });
    });

    const clearBtn = container.querySelector('#student-clear-kpi');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        studentKpiFilter = null;
        justFiltered = true;
        announce('Cleared ticket filter.');
        render();
      });
    }

    const schedulePreviewUpdate = () => {
      clearTimeout(previewDebounceTimer);
      previewDebounceTimer = setTimeout(() => {
        updateLivePreviewDom();
      }, 300);
    };

    if (titleEl) {
      titleEl.addEventListener('input', () => {
        draftInput.title = titleEl.value;
        schedulePreviewUpdate();
      });
    }

    if (descEl) {
      descEl.addEventListener('input', () => {
        draftInput.description = descEl.value;
        if (counter) counter.textContent = `${descEl.value.length} / 1200 characters`;
        schedulePreviewUpdate();
      });
    }

    const syncQuickChipPressed = (selectedVal) => {
      quickChips.forEach((chip) => {
        chip.setAttribute('aria-pressed', String(chip.getAttribute('data-quick-location') === selectedVal));
      });
    };

    if (locEl) {
      locEl.addEventListener('change', () => {
        draftInput.location = locEl.value;
        syncQuickChipPressed(locEl.value);
        clearTimeout(previewDebounceTimer);
        updateLivePreviewDom();
      });
    }

    quickChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const loc = chip.getAttribute('data-quick-location') || '';
        if (locEl) {
          locEl.value = loc;
          locEl.dispatchEvent(new Event('change', { bubbles: true }));
          announce(`Selected location ${loc}.`);
        }
      });
    });

    if (!form) return;
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (isSubmitting) return;

      const formData = new FormData(form);
      const rawInput = {
        title: String(formData.get('title') || ''),
        location: String(formData.get('location') || ''),
        description: String(formData.get('description') || '')
      };

      const check = validateGrievanceInput(rawInput);
      if (!check.ok) {
        formError = check.error;
        render();
        return;
      }

      formError = '';
      isSubmitting = true;
      render();

      const aiResult = await callSharedAi('grievance_triage', check.value);
      const state = loadState();
      const newRecord = createGrievanceRecord({
        id: generateId('GRV'),
        input: check.value,
        aiResult,
        submittedBy: state.profile.rollNumber
      });

      const nextState = updateStateSlice('grievances', (list) => [newRecord, ...list]);
      const enrichedNew = enrichGrievance(newRecord, nextState.grievances, Date.now());
      lastTriageBanner = enrichedNew;
      lastSubmittedTicketId = newRecord.id;
      draftInput = { title: '', location: '', description: '' };
      isSubmitting = false;
      announce(`Grievance ${newRecord.id} submitted and routed to ${newRecord.department}.`);
      showToast(`Ticket ${newRecord.id} routed to ${newRecord.department}.`);
      render();
    });
  }

  function bindAdminEvents() {
    container.querySelectorAll('[data-admin-kpi]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-admin-kpi');
        adminKpiFilter = adminKpiFilter === next ? null : next;
        statusFilter = adminKpiFilter || 'active';
        justFiltered = true;
        announce(adminKpiFilter ? `Filtered queue to ${adminKpiFilter}.` : 'Cleared KPI filter.');
        render();
      });
    });

    const statusSel = container.querySelector('#grv-filter-status');
    const deptSel = container.querySelector('#grv-filter-dept');

    if (statusSel) {
      statusSel.addEventListener('change', (e) => {
        statusFilter = e.target.value;
        adminKpiFilter = ['active', 'breached', 'hotspots', 'resolved'].includes(statusFilter)
          ? statusFilter
          : null;
        justFiltered = true;
        render();
      });
    }
    if (deptSel) {
      deptSel.addEventListener('change', (e) => {
        departmentFilter = e.target.value;
        justFiltered = true;
        render();
      });
    }

    const updateForms = container.querySelectorAll('.inline-update-form');
    updateForms.forEach((form) => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const id = form.getAttribute('data-update-id');
        const fd = new FormData(form);
        const nextStatus = String(fd.get('status') || '');
        const adminNote = String(fd.get('adminNote') || '');

        let updatedOk = false;
        updateStateSlice('grievances', (list) => {
          const res = updateGrievanceStatus(list, id, nextStatus, adminNote);
          updatedOk = res.ok;
          return res.grievances;
        });

        if (updatedOk) {
          lastUpdatedTicketId = id;
          announce(`Ticket ${id} updated to ${nextStatus}.`);
          showToast(`Ticket ${id} marked ${nextStatus}.`);
          render();
        }
      });
    });
  }

  render();
  return { refresh: render };
}
