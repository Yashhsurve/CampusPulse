/**
 * Attendance Guard Pure Logic Module.
 * Enforces the 75% (or configurable) attendance rule with deterministic
 * skip-allowance and consecutive-must-attend recovery calculations.
 */

import { ATTENDANCE_CONFIG } from '../../../shared/config.js';
import { clamp } from '../../../shared/utils.js';

/**
 * Validate new attendance subject input.
 */
export function validateAttendanceInput({ code = '', name = '', attended = 0, conducted = 0 } = {}) {
  const cleanCode = String(code).replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 16);
  const cleanName = String(name).replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 80);

  if (cleanCode.length < 2 || cleanName.length < 2) {
    return { ok: false, error: 'Subject code and name must be at least 2 characters.' };
  }

  const att = Number(attended);
  const cond = Number(conducted);
  if (!Number.isInteger(att) || !Number.isInteger(cond) || cond < 0 || att < 0 || att > cond) {
    return { ok: false, error: 'Attended and conducted classes must be valid integers (attended <= conducted).' };
  }

  return {
    ok: true,
    value: {
      code: cleanCode.toUpperCase(),
      name: cleanName,
      attended: att,
      conducted: cond
    }
  };
}

/**
 * Evaluate attendance percentage, safe skip allowance, required recovery classes, and risk level.
 */
export function evaluateSubjectAttendance(subject, targetPercent = ATTENDANCE_CONFIG.DEFAULT_THRESHOLD) {
  const target = clamp(
    Number(targetPercent) || ATTENDANCE_CONFIG.DEFAULT_THRESHOLD,
    ATTENDANCE_CONFIG.MIN_THRESHOLD,
    ATTENDANCE_CONFIG.MAX_THRESHOLD
  );
  const ratio = target / 100;
  const attended = Math.max(0, Number(subject?.attended) || 0);
  const conducted = Math.max(0, Number(subject?.conducted) || 0);

  if (conducted === 0) {
    return {
      ...subject,
      targetPercent: target,
      currentPercent: 100,
      canSkip: 0,
      mustAttend: 0,
      riskLevel: 'Safe',
      guidance: 'No classes conducted yet.'
    };
  }

  const currentPercent = Number(((attended / conducted) * 100).toFixed(2));
  let canSkip = 0;
  let mustAttend = 0;
  let riskLevel = 'Safe';
  let guidance = '';

  if (currentPercent >= target) {
    // attended / (conducted + k) >= ratio  =>  k <= attended/ratio - conducted
    canSkip = Math.max(0, Math.floor(attended / ratio - conducted + 1e-9));
    if (canSkip === 0 || currentPercent < target + 3) {
      riskLevel = 'Borderline';
    } else {
      riskLevel = 'Safe';
    }
    guidance =
      canSkip > 0
        ? `You can miss up to ${canSkip} upcoming ${canSkip === 1 ? 'class' : 'classes'} and stay at or above ${target}%.`
        : `Right at threshold. Attend the next class to avoid dropping below ${target}%.`;
  } else {
    // (attended + m) / (conducted + m) >= ratio  =>  m >= (ratio*conducted - attended) / (1 - ratio)
    mustAttend = Math.max(1, Math.ceil((ratio * conducted - attended) / (1 - ratio) - 1e-9));
    riskLevel = currentPercent < target - 8 || mustAttend >= 6 ? 'Critical' : 'At Risk';
    guidance = `Must attend ${mustAttend} consecutive ${mustAttend === 1 ? 'class' : 'classes'} to reach ${target}%.`;
  }

  return {
    ...subject,
    targetPercent: target,
    currentPercent,
    canSkip,
    mustAttend,
    riskLevel,
    guidance
  };
}

/**
 * Summarize overall attendance across all subjects and rank riskiest first.
 */
export function summarizeAttendance(subjects = [], targetPercent = 75) {
  const evaluated = subjects.map((s) => evaluateSubjectAttendance(s, targetPercent));
  const totalAttended = evaluated.reduce((sum, s) => sum + s.attended, 0);
  const totalConducted = evaluated.reduce((sum, s) => sum + s.conducted, 0);
  const overallPercent =
    totalConducted === 0 ? 100 : Number(((totalAttended / totalConducted) * 100).toFixed(2));

  const belowTargetCount = evaluated.filter((s) => s.currentPercent < s.targetPercent).length;
  const criticalCount = evaluated.filter((s) => s.riskLevel === 'Critical').length;

  const riskRank = { Critical: 0, 'At Risk': 1, Borderline: 2, Safe: 3 };
  const sorted = [...evaluated].sort((a, b) => {
    const rankDiff = (riskRank[a.riskLevel] ?? 9) - (riskRank[b.riskLevel] ?? 9);
    if (rankDiff !== 0) return rankDiff;
    return a.currentPercent - b.currentPercent;
  });

  return {
    targetPercent: clamp(Number(targetPercent) || 75, 50, 95),
    overallPercent,
    totalAttended,
    totalConducted,
    belowTargetCount,
    criticalCount,
    subjects: sorted
  };
}

/**
 * Apply +1 Attended or +1 Missed update cleanly.
 */
export function updateClassAttendance(subjects = [], subjectId, action) {
  return subjects.map((s) => {
    if (s.id !== subjectId) return s;
    if (action === 'attend') {
      return { ...s, attended: s.attended + 1, conducted: s.conducted + 1 };
    }
    if (action === 'miss') {
      return { ...s, conducted: s.conducted + 1 };
    }
    return s;
  });
}
