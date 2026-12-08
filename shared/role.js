/**
 * Role management for Student / Admin perspective switching.
 */

const ROLE_STORAGE_KEY = 'campuspulse_role_v1';
export const ROLES = {
  STUDENT: 'student',
  ADMIN: 'admin'
};

let currentRole = readStoredRole();
const listeners = new Set();

function readStoredRole() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      const saved = globalThis.localStorage.getItem(ROLE_STORAGE_KEY);
      if (saved === ROLES.ADMIN || saved === ROLES.STUDENT) return saved;
    }
  } catch {
    // Ignore storage error
  }
  return ROLES.STUDENT;
}

export function getRole() {
  return currentRole;
}

export function setRole(nextRole) {
  if (nextRole !== ROLES.STUDENT && nextRole !== ROLES.ADMIN) {
    return currentRole;
  }
  currentRole = nextRole;
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      globalThis.localStorage.setItem(ROLE_STORAGE_KEY, nextRole);
    }
  } catch {
    // Ignore storage error
  }
  for (const listener of listeners) {
    listener(currentRole);
  }
  return currentRole;
}

export function onRoleChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
