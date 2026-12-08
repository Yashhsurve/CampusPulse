import { getRole, setRole, onRoleChange, ROLES } from './shared/role.js';
import { resetDemoData } from './shared/storage.js';
import { checkApiHealth } from './shared/ai-client.js';
import { mountGrievanceModule } from './modules/grievance/ui/grievance-ui.js';
import { mountPlannerModule } from './modules/planner/ui/planner-ui.js';
import { mountAttendanceModule } from './modules/attendance/ui/attendance-ui.js';
import { mountAnalyticsModule } from './modules/analytics/ui/analytics-ui.js';

const tabButtons = Array.from(document.querySelectorAll('.nav-tab'));
const panels = {
  grievance: document.getElementById('panel-grievance'),
  planner: document.getElementById('panel-planner'),
  attendance: document.getElementById('panel-attendance'),
  analytics: document.getElementById('panel-analytics')
};

const announcer = document.getElementById('live-announcer');
const studentBtn = document.getElementById('role-student-btn');
const adminBtn = document.getElementById('role-admin-btn');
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

function renderPlaceholder(panel, title, description) {
  if (!panel) return;
  panel.innerHTML = `
    <div class="panel">
      <h2>${title}</h2>
      <p class="muted">${description}</p>
    </div>
  `;
}

function ensureModuleMounted(tabId) {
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
  } else if (tabId === 'attendance') {
    mountedModules.attendance = mountAttendanceModule(panels.attendance, { announce });
    return;
  } else if (tabId === 'analytics') {
    mountedModules.analytics = mountAnalyticsModule(panels.analytics, { announce });
    return;
  }
}

function switchTab(nextTab) {
  if (!panels[nextTab]) return;
  activeTab = nextTab;

  tabButtons.forEach((btn) => {
    const isSelected = btn.dataset.tab === nextTab;
    btn.setAttribute('aria-selected', String(isSelected));
    btn.setAttribute('tabindex', isSelected ? '0' : '-1');
  });

  Object.entries(panels).forEach(([key, panel]) => {
    panel.hidden = key !== nextTab;
  });

  ensureModuleMounted(nextTab);
}

function updateRoleButtons(role) {
  const isStudent = role === ROLES.STUDENT;
  studentBtn.setAttribute('aria-pressed', String(isStudent));
  adminBtn.setAttribute('aria-pressed', String(!isStudent));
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
  updateRoleButtons(role);
  if (role === ROLES.ADMIN && activeTab === 'grievance') {
    mountedModules.grievance?.refresh();
  } else if (role === ROLES.ADMIN && activeTab !== 'analytics' && activeTab !== 'grievance') {
    switchTab('analytics');
  } else {
    mountedModules[activeTab]?.refresh();
  }
});

// Keyboard-accessible tab navigation (ArrowLeft / ArrowRight / Home / End)
tabButtons.forEach((btn, idx) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  btn.addEventListener('keydown', (e) => {
    let targetIdx = null;
    if (e.key === 'ArrowRight') targetIdx = (idx + 1) % tabButtons.length;
    if (e.key === 'ArrowLeft') targetIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
    if (e.key === 'Home') targetIdx = 0;
    if (e.key === 'End') targetIdx = tabButtons.length - 1;

    if (targetIdx !== null) {
      e.preventDefault();
      const target = tabButtons[targetIdx];
      switchTab(target.dataset.tab);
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
updateRoleButtons(getRole());
switchTab('grievance');

checkApiHealth().then((health) => {
  if (!aiBadge) return;
  if (health?.aiMode === 'gemini') {
    aiBadge.textContent = 'AI: Gemini Active';
    aiBadge.className = 'badge badge-info';
  } else {
    aiBadge.textContent = 'AI: Rule Fallback';
    aiBadge.className = 'badge badge-neutral';
  }
});
