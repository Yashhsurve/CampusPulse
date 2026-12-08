import { CAMPUS_LOCATIONS } from '../../../shared/seed.js';
import { loadState, updateStateSlice } from '../../../shared/storage.js';
import { getRole, ROLES } from '../../../shared/role.js';
import { callSharedAi } from '../../../shared/ai-client.js';
import { escapeHtml, formatDateTime, formatHoursCompact, generateId } from '../../../shared/utils.js';
import {
  GRIEVANCE_STATUSES,
  validateGrievanceInput,
  enrichGrievance,
  sortAdminTriageQueue,
  detectHotspots,
  createGrievanceRecord,
  updateGrievanceStatus
} from '../logic/grievance-logic.js';

function getSlaBadgeClass(slaStatus) {
  if (slaStatus === 'SLA Breached' || slaStatus === 'Breached (Resolved)') return 'badge-danger';
  if (slaStatus === 'Due Soon') return 'badge-warn';
  if (slaStatus === 'Met SLA') return 'badge-success';
  return 'badge-neutral';
}

function getStatusBadgeClass(status) {
  if (status === 'Resolved') return 'badge-success';
  if (status === 'In Progress') return 'badge-info';
  return 'badge-warn';
}

export function mountGrievanceModule(container, { announce }) {
  let statusFilter = 'active';
  let departmentFilter = 'all';
  let lastTriageBanner = null;
  let formError = '';
  let isSubmitting = false;

  function render() {
    const state = loadState();
    const role = getRole();
    const nowMs = Date.now();
    const enriched = state.grievances.map((g) => enrichGrievance(g, state.grievances, nowMs));
    const sorted = sortAdminTriageQueue(enriched);
    const hotspots = detectHotspots(enriched);

    if (role === ROLES.ADMIN) {
      renderAdminView(sorted, hotspots);
    } else {
      renderStudentView(sorted, state.profile);
    }
  }

  function renderStudentView(sorted, profile) {
    const myTickets = sorted.filter((g) => g.submittedBy === profile.rollNumber || g.submittedBy === 'Student');
    const otherActive = sorted.filter((g) => g.submittedBy !== profile.rollNumber && g.status !== 'Resolved').slice(0, 4);

    container.innerHTML = `
      <div class="module-header">
        <div>
          <h2>Grievance Submission & Triage</h2>
          <p class="muted">Report hostel, mess, IT, lab, or campus safety issues. AI classifies urgency; deterministic rules route and compute priority SLA.</p>
        </div>
        <div class="meta-chip">Student ID: ${escapeHtml(profile.rollNumber)}</div>
      </div>

      ${lastTriageBanner ? `
        <div class="panel panel-highlight" role="status">
          <div class="panel-row-between">
            <strong>Ticket ${escapeHtml(lastTriageBanner.id)} Logged & Triaged</strong>
            <span class="badge ${lastTriageBanner.aiSource === 'gemini' ? 'badge-info' : 'badge-neutral'}">
              Classifier: ${lastTriageBanner.aiSource === 'gemini' ? 'Gemini AI' : 'Rule Fallback'}
            </span>
          </div>
          <p class="small-text mt-1">
            Category: <strong>${escapeHtml(lastTriageBanner.category)}</strong> |
            Routed to: <strong>${escapeHtml(lastTriageBanner.department)}</strong> |
            Priority Score: <strong>${lastTriageBanner.priorityScore}</strong>
            (Urgency ${lastTriageBanner.urgency} x Safety ${lastTriageBanner.safetyRisk} x Repeat ${lastTriageBanner.repeatCount}) |
            SLA Target: <strong>${lastTriageBanner.slaHours}h</strong>
          </p>
          ${lastTriageBanner.aiReason ? `<p class="small-text muted mt-1">${escapeHtml(lastTriageBanner.aiReason)}</p>` : ''}
        </div>
      ` : ''}

      <div class="two-col-layout">
        <section class="panel" aria-labelledby="grievance-form-heading">
          <h3 id="grievance-form-heading">Submit New Grievance</h3>
          <form id="grievance-form" novalidate class="stack-form">
            <div class="field">
              <label for="grv-title">Issue Title <span class="required">*</span></label>
              <input id="grv-title" name="title" type="text" maxlength="160" required
                placeholder="e.g., Water cooler leaking on 2nd floor" />
              <span class="field-hint">4 to 160 characters</span>
            </div>

            <div class="field">
              <label for="grv-location">Campus Location <span class="required">*</span></label>
              <select id="grv-location" name="location" required>
                <option value="">Select location...</option>
                ${CAMPUS_LOCATIONS.map((loc) => `<option value="${escapeHtml(loc)}">${escapeHtml(loc)}</option>`).join('')}
              </select>
            </div>

            <div class="field">
              <label for="grv-description">Description <span class="required">*</span></label>
              <textarea id="grv-description" name="description" rows="4" maxlength="1200" required
                placeholder="Describe exact room/wing, since when it has been occurring, and any safety concern."></textarea>
              <span class="field-hint" id="grv-desc-count">0 / 1200 characters</span>
            </div>

            ${formError ? `<div class="alert-error" role="alert">${escapeHtml(formError)}</div>` : ''}

            <div class="form-actions">
              <button type="submit" class="btn btn-primary" ${isSubmitting ? 'disabled' : ''}>
                ${isSubmitting ? 'Classifying & Routing...' : 'Submit Grievance'}
              </button>
            </div>
          </form>
        </section>

        <section class="panel" aria-labelledby="my-tickets-heading">
          <div class="panel-row-between">
            <h3 id="my-tickets-heading">Your Submitted Tickets (${myTickets.length})</h3>
          </div>
          ${myTickets.length === 0 ? '<p class="muted small-text">No tickets submitted by you yet.</p>' : `
            <ul class="ticket-list">
              ${myTickets.map((t) => renderTicketItem(t)).join('')}
            </ul>
          `}

          <h4 class="section-subhead mt-3">Active Campus Tickets (Peer Visibility)</h4>
          ${otherActive.length === 0 ? '<p class="muted small-text">No other active tickets.</p>' : `
            <ul class="ticket-list">
              ${otherActive.map((t) => renderTicketItem(t)).join('')}
            </ul>
          `}
        </section>
      </div>
    `;

    bindStudentEvents();
  }

  function renderTicketItem(t) {
    const remainingText =
      t.status === 'Resolved'
        ? `Resolved in ${formatHoursCompact(t.sla.elapsedHours)}`
        : t.sla.isBreached
          ? `Overdue by ${formatHoursCompact(t.sla.remainingHours)}`
          : `${formatHoursCompact(t.sla.remainingHours)} left`;

    return `
      <li class="ticket-card">
        <div class="panel-row-between">
          <span class="ticket-id">${escapeHtml(t.id)} · ${escapeHtml(t.location)}</span>
          <div class="badge-group">
            <span class="badge ${getStatusBadgeClass(t.status)}">${escapeHtml(t.status)}</span>
            <span class="badge ${getSlaBadgeClass(t.sla.slaStatus)}">${escapeHtml(t.sla.slaStatus)}</span>
          </div>
        </div>
        <div class="ticket-title">${escapeHtml(t.title)}</div>
        <div class="ticket-meta">
          <span>${escapeHtml(t.category)} -> ${escapeHtml(t.department)}</span>
          <span>Priority: <strong>${t.priorityScore}</strong> (${t.urgency}×${t.safetyRisk}×${t.repeatCount})</span>
          <span>${escapeHtml(remainingText)}</span>
        </div>
        ${t.adminNote ? `<div class="ticket-note">Admin note: ${escapeHtml(t.adminNote)}</div>` : ''}
      </li>
    `;
  }

  function renderAdminView(sorted, hotspots) {
    const openCount = sorted.filter((g) => g.status !== 'Resolved').length;
    const breachedCount = sorted.filter((g) => g.status !== 'Resolved' && g.sla.isBreached).length;
    const resolvedCount = sorted.filter((g) => g.status === 'Resolved').length;
    const departments = Array.from(new Set(sorted.map((g) => g.department))).sort();

    const filtered = sorted.filter((g) => {
      if (statusFilter === 'active' && g.status === 'Resolved') return false;
      if (statusFilter === 'breached' && (g.status === 'Resolved' || !g.sla.isBreached)) return false;
      if (statusFilter === 'resolved' && g.status !== 'Resolved') return false;
      if (departmentFilter !== 'all' && g.department !== departmentFilter) return false;
      return true;
    });

    container.innerHTML = `
      <div class="module-header">
        <div>
          <h2>Admin Grievance Triage Queue</h2>
          <p class="muted">Sorted deterministically by SLA breach status, priority score (Urgency x Safety Risk x Repeat Count), and age.</p>
        </div>
      </div>

      <div class="kpi-grid" role="region" aria-label="Grievance KPI summary">
        <div class="kpi-card">
          <span class="kpi-label">Active Tickets</span>
          <strong class="kpi-value">${openCount}</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">SLA Breached (Active)</span>
          <strong class="kpi-value ${breachedCount > 0 ? 'text-danger' : ''}">${breachedCount}</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Active Hotspots</span>
          <strong class="kpi-value">${hotspots.filter((h) => h.activeCount >= 2).length}</strong>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Resolved Tickets</span>
          <strong class="kpi-value">${resolvedCount}</strong>
        </div>
      </div>

      <section class="panel mt-2" aria-labelledby="hotspot-heading">
        <div class="panel-row-between">
          <h3 id="hotspot-heading">Repeat-Issue & Hotspot Detection</h3>
          <span class="small-text muted">Clusters with 2+ complaints at the same location & category</span>
        </div>
        ${hotspots.length === 0 ? '<p class="small-text muted mt-1">No repeat-issue hotspots detected currently.</p>' : `
          <div class="table-scroll mt-1">
            <table class="data-table">
              <thead>
                <tr>
                  <th scope="col">Location</th>
                  <th scope="col">Category</th>
                  <th scope="col">Department</th>
                  <th scope="col">Total</th>
                  <th scope="col">Active</th>
                  <th scope="col">Max Priority</th>
                  <th scope="col">Severity</th>
                </tr>
              </thead>
              <tbody>
                ${hotspots.map((h) => `
                  <tr>
                    <td>${escapeHtml(h.location)}</td>
                    <td>${escapeHtml(h.category)}</td>
                    <td>${escapeHtml(h.department)}</td>
                    <td>${h.totalCount}</td>
                    <td>${h.activeCount}</td>
                    <td>${h.maxPriorityScore}</td>
                    <td><span class="badge ${h.severity === 'High' ? 'badge-danger' : 'badge-warn'}">${escapeHtml(h.severity)}</span></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>

      <section class="panel mt-2" aria-labelledby="queue-heading">
        <div class="panel-row-between wrap-gap">
          <h3 id="queue-heading">Sorted Triage Queue (${filtered.length})</h3>
          <div class="filter-bar">
            <label for="grv-filter-status" class="sr-only">Filter by status</label>
            <select id="grv-filter-status">
              <option value="active" ${statusFilter === 'active' ? 'selected' : ''}>Active (Open / In Progress)</option>
              <option value="breached" ${statusFilter === 'breached' ? 'selected' : ''}>SLA Breached Only</option>
              <option value="resolved" ${statusFilter === 'resolved' ? 'selected' : ''}>Resolved</option>
              <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>All Tickets</option>
            </select>

            <label for="grv-filter-dept" class="sr-only">Filter by department</label>
            <select id="grv-filter-dept">
              <option value="all">All Departments</option>
              ${departments.map((d) => `<option value="${escapeHtml(d)}" ${departmentFilter === d ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('')}
            </select>
          </div>
        </div>

        ${filtered.length === 0 ? '<p class="small-text muted mt-2">No tickets match the selected filters.</p>' : `
          <div class="queue-list mt-2">
            ${filtered.map((t) => renderAdminQueueCard(t)).join('')}
          </div>
        `}
      </section>
    `;

    bindAdminEvents();
  }

  function renderAdminQueueCard(t) {
    const slaTimer =
      t.status === 'Resolved'
        ? `Resolved in ${formatHoursCompact(t.sla.elapsedHours)} (SLA ${t.sla.targetHours}h)`
        : t.sla.isBreached
          ? `Breached by ${formatHoursCompact(t.sla.remainingHours)} (SLA ${t.sla.targetHours}h)`
          : `${formatHoursCompact(t.sla.remainingHours)} remaining (SLA ${t.sla.targetHours}h)`;

    return `
      <article class="queue-card" data-ticket-id="${escapeHtml(t.id)}">
        <div class="panel-row-between wrap-gap">
          <div>
            <span class="ticket-id">${escapeHtml(t.id)} · ${escapeHtml(t.location)} · ${escapeHtml(formatDateTime(t.createdAt))}</span>
            <h4 class="queue-title">${escapeHtml(t.title)}</h4>
          </div>
          <div class="badge-group">
            <span class="badge badge-priority">Priority ${t.priorityScore} (${t.urgency}×${t.safetyRisk}×${t.repeatCount})</span>
            <span class="badge ${getStatusBadgeClass(t.status)}">${escapeHtml(t.status)}</span>
            <span class="badge ${getSlaBadgeClass(t.sla.slaStatus)}">${escapeHtml(t.sla.slaStatus)}</span>
          </div>
        </div>

        <p class="small-text mt-1">${escapeHtml(t.description)}</p>

        <div class="ticket-meta mt-1">
          <span>Category: <strong>${escapeHtml(t.category)}</strong></span>
          <span>Department: <strong>${escapeHtml(t.department)}</strong></span>
          <span>Sentiment: <strong>${escapeHtml(t.sentiment)}</strong></span>
          <span>${escapeHtml(slaTimer)}</span>
        </div>

        <form class="inline-update-form mt-2" data-update-id="${escapeHtml(t.id)}">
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
          <button type="submit" class="btn btn-secondary">Save Update</button>
        </form>
      </article>
    `;
  }

  function bindStudentEvents() {
    const form = container.querySelector('#grievance-form');
    const desc = container.querySelector('#grv-description');
    const counter = container.querySelector('#grv-desc-count');

    if (desc && counter) {
      desc.addEventListener('input', () => {
        counter.textContent = `${desc.value.length} / 1200 characters`;
      });
    }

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
      isSubmitting = false;
      announce(`Grievance ${newRecord.id} submitted and routed to ${newRecord.department}.`);
      render();
    });
  }

  function bindAdminEvents() {
    const statusSel = container.querySelector('#grv-filter-status');
    const deptSel = container.querySelector('#grv-filter-dept');

    if (statusSel) {
      statusSel.addEventListener('change', (e) => {
        statusFilter = e.target.value;
        render();
      });
    }
    if (deptSel) {
      deptSel.addEventListener('change', (e) => {
        departmentFilter = e.target.value;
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
          announce(`Ticket ${id} updated to ${nextStatus}.`);
          render();
        }
      });
    });
  }

  render();
  return { refresh: render };
}
