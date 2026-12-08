import { getRole, setRole, onRoleChange, ROLES } from './shared/role.js';
import { resetDemoData } from './shared/storage.js';
import { checkApiHealth } from './shared/ai-client.js';
import { prefersReducedMotion, showToast } from './shared/ui-motion.js';
import { mountGrievanceModule } from './modules/grievance/ui/grievance-ui.js';
import { mountPlannerModule } from './modules/planner/ui/planner-ui.js';
import { mountAttendanceModule } from './modules/attendance/ui/attendance-ui.js';
import { mountAnalyticsModule } from './modules/analytics/ui/analytics-ui.js';
import { mountCalendarModule } from './modules/calendar/ui/calendar-ui.js';
import { mountAttendanceOverviewModule } from './modules/attendance-overview/ui/attendance-overview-ui.js';

const navTabsEl = document.querySelector('.nav-tabs');
const mainAreaEl = document.getElementById('main-content');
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
const brandSubtitle = document.querySelector('.brand-subtitle');
const resetBtn = document.getElementById('reset-demo-btn');
const aiBadge = document.getElementById('ai-mode-badge');

const mountedModules = {};
let activeTab = 'grievance';
let roleSwapTimer = null;
let navEnterCleanupTimer = null;
let viewEnterCleanupTimer = null;
let activeViewTransition = null;
let transitionSeq = 0;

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
    adminModeBadge.setAttribute('aria-hidden', String(!isAdmin));
  }
  if (brandSubtitle) {
    brandSubtitle.setAttribute('aria-hidden', String(isAdmin));
  }

  let visibleIndex = 0;
  tabButtons.forEach((btn) => {
    const allowedRoles = (btn.dataset.roles || '').split(',');
    const visible = allowedRoles.includes(role);
    btn.hidden = !visible;

    if (visible) {
      btn.setAttribute('data-stagger', String(visibleIndex));
      visibleIndex += 1;
    } else {
      btn.removeAttribute('data-stagger');
    }

    if (btn.dataset.tab === 'grievance') {
      const fullLabel = btn.querySelector('.nav-label-full');
      const shortLabel = btn.querySelector('.nav-label-short');
      if (fullLabel) fullLabel.textContent = isAdmin ? 'Triage Queue' : 'Grievances';
      if (shortLabel) shortLabel.textContent = isAdmin ? 'Triage' : 'Grievances';
      btn.setAttribute('aria-label', isAdmin ? 'Triage Queue' : 'Grievances');
    }
  });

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
      if (!heading.hasAttribute('tabindex')) {
        heading.setAttribute('tabindex', '-1');
      }
      heading.focus({ preventScroll: false });
    }
  });
}

function switchTab(nextTab, { focusHeading = true, announceView = false } = {}) {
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
  if (announceView) {
    const label = targetBtn.getAttribute('aria-label') || nextTab;
    announce(`${label} view opened.`);
  }
  if (focusHeading) {
    focusViewHeading(nextTab);
  }
}

function clearPendingRoleTransitions() {
  if (roleSwapTimer) {
    clearTimeout(roleSwapTimer);
    roleSwapTimer = null;
  }
  if (navEnterCleanupTimer) {
    clearTimeout(navEnterCleanupTimer);
    navEnterCleanupTimer = null;
  }
  if (viewEnterCleanupTimer) {
    clearTimeout(viewEnterCleanupTimer);
    viewEnterCleanupTimer = null;
  }
  if (activeViewTransition && typeof activeViewTransition.skipTransition === 'function') {
    try {
      activeViewTransition.skipTransition();
    } catch {
      // Ignore already-finished transition
    }
    activeViewTransition = null;
  }
  navTabsEl?.classList.remove('is-nav-exiting', 'is-nav-entering');
  mainAreaEl?.classList.remove('is-view-exiting', 'is-view-entering');
}

function runRoleTransition(role) {
  transitionSeq += 1;
  const seq = transitionSeq;
  clearPendingRoleTransitions();

  // Reduced motion or pre-ready boot: instant deterministic DOM switch
  if (prefersReducedMotion() || document.documentElement.getAttribute('data-motion') !== 'ready') {
    applyRoleChrome(role);
    switchTab('grievance', { focusHeading: true });
    return;
  }

  // Start sliding role indicator + theme color transition immediately
  document.documentElement.setAttribute('data-role', role);
  studentBtn.setAttribute('aria-pressed', String(role !== ROLES.ADMIN));
  adminBtn.setAttribute('aria-pressed', String(role === ROLES.ADMIN));
  if (adminModeBadge) {
    adminModeBadge.setAttribute('aria-hidden', String(role !== ROLES.ADMIN));
  }
  if (brandSubtitle) {
    brandSubtitle.setAttribute('aria-hidden', String(role === ROLES.ADMIN));
  }

  const useViewTransition = typeof document.startViewTransition === 'function';
  navTabsEl?.classList.add('is-nav-exiting');
  if (!useViewTransition) {
    mainAreaEl?.classList.add('is-view-exiting');
  }

  roleSwapTimer = setTimeout(() => {
    roleSwapTimer = null;
    if (seq !== transitionSeq) return;

    const commitSwap = () => {
      navTabsEl?.classList.remove('is-nav-exiting');
      applyRoleChrome(role);
      switchTab('grievance', { focusHeading: true });
      navTabsEl?.classList.add('is-nav-entering');
    };

    if (useViewTransition) {
      activeViewTransition = document.startViewTransition(commitSwap);
      activeViewTransition.finished
        .catch(() => {})
        .finally(() => {
          if (seq === transitionSeq) activeViewTransition = null;
        });
    } else {
      mainAreaEl?.classList.remove('is-view-exiting');
      commitSwap();
      mainAreaEl?.classList.add('is-view-entering');
      viewEnterCleanupTimer = setTimeout(() => {
        mainAreaEl?.classList.remove('is-view-entering');
        viewEnterCleanupTimer = null;
      }, 240);
    }

    navEnterCleanupTimer = setTimeout(() => {
      navTabsEl?.classList.remove('is-nav-entering');
      navEnterCleanupTimer = null;
    }, 320);
  }, 120);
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
  runRoleTransition(role);
});

// Keyboard-accessible tab navigation across visible role tabs
tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab, { focusHeading: true, announceView: true }));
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
  showToast('Demo campus data restored.');
});

// Initialize cleanly with zero boot animation
const initialRole = getRole();
applyRoleChrome(initialRole);
switchTab('grievance', { focusHeading: false });

requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    document.documentElement.setAttribute('data-motion', 'ready');
  });
});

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
