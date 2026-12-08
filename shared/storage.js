import { createSeedData } from './seed.js';

const STORAGE_KEY = 'campuspulse_state_v1';

// In-memory fallback so storage helpers work deterministically inside Node tests
// or restricted browser contexts without throwing.
let memoryFallback = null;

function getStorageBackend() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return null;
}

/**
 * Strictly validate persisted localStorage state structure before trusting it.
 * @param {unknown} state
 * @returns {boolean}
 */
export function isValidPersistedState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return false;
  if (state.version !== 1) return false;
  if (!state.profile || typeof state.profile !== 'object') return false;
  if (!Array.isArray(state.grievances)) return false;
  if (!state.planner || !Array.isArray(state.planner.subjects)) return false;
  if (!state.attendance || !Array.isArray(state.attendance.subjects)) return false;
  if (!Array.isArray(state.attendanceCohort)) return false;
  if (!Array.isArray(state.academicCalendar)) return false;
  if (!Array.isArray(state.publishedCalendarEvents)) return false;
  return true;
}

/**
 * Load persisted state or initialize safely from seed data when missing/corrupt.
 * @param {number} [referenceNow]
 * @returns {object}
 */
export function loadState(referenceNow = Date.now()) {
  const storage = getStorageBackend();
  if (storage) {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (isValidPersistedState(parsed)) {
          return parsed;
        }
      }
    } catch {
      // Corrupt JSON falls back cleanly to fresh seed data
    }
  } else if (memoryFallback && isValidPersistedState(memoryFallback)) {
    return structuredClone(memoryFallback);
  }

  const seeded = createSeedData(referenceNow);
  saveState(seeded);
  return seeded;
}

/**
 * Save state object to localStorage (or memory fallback).
 * @param {object} state
 */
export function saveState(state) {
  const storage = getStorageBackend();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
      return;
    } catch {
      // Fall through to memory fallback if quota exceeded
    }
  }
  memoryFallback = structuredClone(state);
}

/**
 * Update a top-level slice of persisted state safely.
 * @param {string} key
 * @param {(currentSlice: any, fullState: object) => any} updater
 * @returns {object}
 */
export function updateStateSlice(key, updater) {
  const state = loadState();
  const nextSlice = updater(state[key], state);
  const nextState = { ...state, [key]: nextSlice };
  saveState(nextState);
  return nextState;
}

/**
 * Reset persisted state back to fresh realistic campus demo data.
 * @param {number} [referenceNow]
 * @returns {object}
 */
export function resetDemoData(referenceNow = Date.now()) {
  const fresh = createSeedData(referenceNow);
  saveState(fresh);
  return fresh;
}

/** Clear Node in-memory storage fallback (used in unit tests). */
export function clearMemoryFallbackForTests() {
  memoryFallback = null;
}
