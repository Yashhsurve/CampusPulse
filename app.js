import { getRole, setRole, onRoleChange, ROLES } from './shared/role.js';
import { resetDemoData } from './shared/storage.js';
import { checkApiHealth } from './shared/ai-client.js';
import { mountGrievanceModule } from './modules/grievance/ui/grievance-ui.js';
import { mountPlannerModule } from './modules/planner/ui/planner-ui.js';
import { mountAttendanceModule } from './modules/attendance/ui/attendance-ui.js';
import { mountAnalyticsModule } from './modules/analytics/ui/analytics-ui.js';
import { mountCalendarModule } from './modules/calendar/ui/calendar-ui.js';
import { mountAttendanceOverviewModule } from './modules/attendance-overview/ui/attendance-overview-ui.js';

const tabButtons = Array.from(document.querySelectorAll('.nav-tab'));
const panels = {
  grievance: document.getElementById('panel-grievance'),
  planner: document.getElementById('panel-planner'),
  attendance: document.getElementById('panel-attendance'),
  calendar: document.getElementById('panel-calendar'),
  'admin-attendance': document.getElementById('panel-admin-attendance'),
  analytics: document.getElementById('panel-analytics')
};

const announcer = document.getElementById('live-announcer');
const studentBtn = document.getElementById('role-student-btn');
const adminBtn = document.getElementById('role-admin-btn');
const adminModeBadge = document.getElementById('admin-mode-badge');
const resetBtn = document.getElementById('reset-demo-btn');
const aiBadge = document.getElementById('ai-mode-badge');

const mountedModules = {};
let activeTab = 'grievance';

function announce(message) {
  if (!announcer) return;
  announcer.textContent = '';
  requestAnimationFrame(() => {
    announcer.textContent = message;
  });
}

function getVisibleTabs() {
  return tabButtons.filter((btn) => !btn.hidden);
}

function applyRoleChrome(role) {
  const isAdmin = role === ROLES.ADMIN;
  document.documentElement.setAttribute('data-role', role);

  studentBtn.setAttribute('aria-pressed', String(!isAdmin));
  adminBtn.setAttribute('aria-pressed', String(isAdmin));

  if (adminModeBadge) {
    adminModeBadge.hidden = !isAdmin;
  }

  // Update nav visibility and role-specific labels
  tabButtons.forEach((btn) => {
    const allowedRoles = (btn.dataset.roles || '').split(',');
    const visible = allowedRoles.includes(role);
    btn.hidden = !visible;

    if (btn.dataset.tab === 'grievance') {
      const label = btn.querySelector('.nav-label');
      if (label) {
        label.textContent = isAdmin ? 'Triage Queue' : 'Grievances';
      }
    }
  });

  // Security & isolation: Student role must never render admin panels
  if (!isAdmin) {
    if (panels.calendar) {
      panels.calendar.innerHTML = '';
      panels.calendar.hidden = true;
    }
    if (panels['admin-attendance']) {
      panels['admin-attendance'].innerHTML = '';
      panels['admin-attendance'].hidden = true;
    }
    delete mountedModules.calendar;
    delete mountedModules['admin-attendance'];
  }
}

function ensureModuleMounted(tabId) {
  const role = getRole();

  // Guard against rendering admin-only panels while in student mode
  if (role !== ROLES.ADMIN && (tabId === 'calendar' || tabId === 'admin-attendance')) {
    return;
  }

  if (mountedModules[tabId]) {
    mountedModules[tabId].refresh();
    return;
  }

  if (tabId === 'grievance') {
    mountedModules.grievance = mountGrievanceModule(panels.grievance, { announce });
    return;
  }
  if (tabId === 'planner') {
    mountedModules.planner = mountPlannerModule(panels.planner, { announce });
    return;
  }
  if (tabId === 'attendance') {
    mountedModules.attendance = mountAttendanceModule(panels.attendance, { announce });
    return;
  }
  if (tabId === 'calendar') {
    mountedModules.calendar = mountCalendarModule(panels.calendar, { announce });
    return;
  }
  if (tabId === 'admin-attendance') {
    mountedModules['admin-attendance'] = mountAttendanceOverviewModule(panels['admin-attendance'], { announce });
    return;
  }
  if (tabId === 'analytics') {
    mountedModules.analytics = mountAnalyticsModule(panels.analytics, { announce });
  }
}

function focusViewHeading(tabId) {
  const panel = panels[tabId];
  if (!panel) return;
  requestAnimationFrame(() => {
    const heading = panel.querySelector('h1');
    if (heading) {
      heading.focus({ preventScroll: false });
    }
  });
}

function switchTab(nextTab, { focusHeading = true } = {}) {
  const targetBtn = tabButtons.find((btn) => btn.dataset.tab === nextTab && !btn.hidden);
  if (!targetBtn || !panels[nextTab]) return;

  activeTab = nextTab;

  tabButtons.forEach((btn) => {
    const isSelected = btn.dataset.tab === nextTab && !btn.hidden;
    btn.setAttribute('aria-selected', String(isSelected));
    btn.setAttribute('tabindex', isSelected ? '0' : '-1');
    if (isSelected) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  Object.entries(panels).forEach(([key, panel]) => {
    if (!panel) return;
    const isVisible = key === nextTab;
    panel.hidden = !isVisible;
    panel.classList.toggle('is-active', isVisible);
  });

  ensureModuleMounted(nextTab);
  if (focusHeading) {
    focusViewHeading(nextTab);
  }
}

// Role switching
studentBtn.addEventListener('click', () => {
  setRole(ROLES.STUDENT);
  announce('Switched to Student View.');
});

adminBtn.addEventListener('click', () => {
  setRole(ROLES.ADMIN);
  announce('Switched to Admin View.');
});

onRoleChange((role) => {
  applyRoleChrome(role);
  // Reset to default module for the selected role (Triage Queue for Admin, Grievances for Student)
  switchTab('grievance', { focusHeading: true });
});

// Keyboard-accessible tab navigation across visible role tabs
tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab, { focusHeading: true }));
  btn.addEventListener('keydown', (e) => {
    const visibleTabs = getVisibleTabs();
    const idx = visibleTabs.indexOf(btn);
    if (idx === -1) return;

    let targetIdx = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      targetIdx = (idx + 1) % visibleTabs.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      targetIdx = (idx - 1 + visibleTabs.length) % visibleTabs.length;
    } else if (e.key === 'Home') {
      targetIdx = 0;
    } else if (e.key === 'End') {
      targetIdx = visibleTabs.length - 1;
    }

    if (targetIdx !== null) {
      e.preventDefault();
      const target = visibleTabs[targetIdx];
      switchTab(target.dataset.tab, { focusHeading: false });
      target.focus();
    }
  });
});

// Reset Demo Data
resetBtn.addEventListener('click', () => {
  resetDemoData();
  mountedModules[activeTab]?.refresh();
  announce('Demo campus data restored.');
});

// Initialize
const initialRole = getRole();
applyRoleChrome(initialRole);
switchTab('grievance', { focusHeading: false });

checkApiHealth().then((health) => {
  if (!aiBadge) return;
  const label = aiBadge.querySelector('.ai-label');
  if (health?.aiMode === 'gemini') {
    if (label) label.textContent = 'AI: Gemini Live';
    else aiBadge.textContent = 'AI: Gemini Live';
    aiBadge.className = 'badge-ai-chip is-live';
  } else {
    if (label) label.textContent = 'AI: Rule Fallback';
    else aiBadge.textContent = 'AI: Rule Fallback';
    aiBadge.className = 'badge-ai-chip is-fallback';
  }
});
