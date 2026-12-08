/**
 * Admin Attendance Overview Pure Logic Module.
 * Independent module: uses only shared utilities, zero imports from other modules.
 */

import { ATTENDANCE_CONFIG } from '../../../shared/config.js';
import { clamp } from '../../../shared/utils.js';

/**
 * Validate a single student-subject attendance record.
 */
export function isValidAttendanceRecord(rec) {
  if (!rec || typeof rec !== 'object') return false;
  const att = Number(rec.attended);
  const cond = Number(rec.conducted);
  return (
    typeof rec.subjectCode === 'string' &&
    rec.subjectCode.trim().length > 0 &&
    Number.isFinite(att) &&
    Number.isFinite(cond) &&
    cond >= 0 &&
    att >= 0 &&
    att <= cond
  );
}

/**
 * Compute percentage and exact consecutive classes needed to recover to threshold.
 * Returns null for invalid input. Zero conducted classes yields 100% and 0 needed.
 */
export function evaluateCohortRecord(attended, conducted, thresholdPercent = ATTENDANCE_CONFIG.DEFAULT_THRESHOLD) {
  const att = Number(attended);
  const cond = Number(conducted);
  const target = clamp(
    Number(thresholdPercent) || ATTENDANCE_CONFIG.DEFAULT_THRESHOLD,
    ATTENDANCE_CONFIG.MIN_THRESHOLD,
    ATTENDANCE_CONFIG.MAX_THRESHOLD
  );

  if (!Number.isFinite(att) || !Number.isFinite(cond) || cond < 0 || att < 0 || att > cond) {
    return null;
  }

  if (cond === 0) {
    return {
      percent: 100,
      isBelowThreshold: false,
      classesToRecover: 0
    };
  }

  const ratio = target / 100;
  const percent = Number(((att / cond) * 100).toFixed(2));
  const isBelowThreshold = percent < target;

  if (!isBelowThreshold) {
    return {
      percent,
      isBelowThreshold: false,
      classesToRecover: 0
    };
  }

  const classesToRecover = Math.max(
    1,
    Math.ceil((ratio * cond - att) / (1 - ratio) - 1e-9)
  );

  return {
    percent,
    isBelowThreshold: true,
    classesToRecover
  };
}

/**
 * Compute per-subject class averages, below-threshold counts & lists,
 * distribution counts, and rank subjects from lowest average to highest.
 */
export function computeSubjectStats(cohort = [], thresholdPercent = 75) {
  if (!Array.isArray(cohort) || cohort.length === 0) {
    return [];
  }

  const target = clamp(Number(thresholdPercent) || 75, 50, 95);
  const groups = new Map();

  for (const student of cohort) {
    if (!student || !student.rollNumber || !Array.isArray(student.records)) continue;
    for (const rec of student.records) {
      if (!isValidAttendanceRecord(rec)) continue;
      const evalRes = evaluateCohortRecord(rec.attended, rec.conducted, target);
      if (!evalRes) continue;

      const code = rec.subjectCode.trim().toUpperCase();
      if (!groups.has(code)) {
        groups.set(code, {
          subjectCode: code,
          subjectName: rec.subjectName || code,
          studentCount: 0,
          percentSum: 0,
          belowThresholdCount: 0,
          belowThresholdStudents: [],
          highCount: 0,
          midCount: 0,
          lowCount: 0
        });
      }

      const g = groups.get(code);
      g.studentCount += 1;
      g.percentSum += evalRes.percent;

      if (evalRes.isBelowThreshold) {
        g.belowThresholdCount += 1;
        g.lowCount += 1;
        g.belowThresholdStudents.push({
          rollNumber: student.rollNumber,
          attended: Number(rec.attended),
          conducted: Number(rec.conducted),
          percent: evalRes.percent,
          classesToRecover: evalRes.classesToRecover
        });
      } else if (evalRes.percent >= 85) {
        g.highCount += 1;
      } else {
        g.midCount += 1;
      }
    }
  }

  return Array.from(groups.values())
    .map((g) => ({
      subjectCode: g.subjectCode,
      subjectName: g.subjectName,
      studentCount: g.studentCount,
      avgPercent: g.studentCount === 0 ? 0 : Number((g.percentSum / g.studentCount).toFixed(2)),
      belowThresholdCount: g.belowThresholdCount,
      belowThresholdStudents: g.belowThresholdStudents.sort((a, b) => a.percent - b.percent),
      distribution: {
        highCount: g.highCount,
        midCount: g.midCount,
        lowCount: g.lowCount
      }
    }))
    .sort((a, b) => a.avgPercent - b.avgPercent || a.subjectCode.localeCompare(b.subjectCode));
}

/**
 * Return flat filterable & sortable list of at-risk (student, subject) entries below threshold.
 */
export function getAtRiskStudents(
  cohort = [],
  { thresholdPercent = 75, subjectCode = 'all', sortBy = 'percent_asc' } = {}
) {
  if (!Array.isArray(cohort) || cohort.length === 0) return [];
  const target = clamp(Number(thresholdPercent) || 75, 50, 95);
  const filterCode = String(subjectCode || 'all').trim().toUpperCase();
  const rows = [];

  for (const student of cohort) {
    if (!student || !student.rollNumber || !Array.isArray(student.records)) continue;
    for (const rec of student.records) {
      if (!isValidAttendanceRecord(rec)) continue;
      const code = rec.subjectCode.trim().toUpperCase();
      if (filterCode !== 'ALL' && code !== filterCode) continue;

      const evalRes = evaluateCohortRecord(rec.attended, rec.conducted, target);
      if (!evalRes || !evalRes.isBelowThreshold) continue;

      rows.push({
        rollNumber: student.rollNumber,
        subjectCode: code,
        subjectName: rec.subjectName || code,
        attended: Number(rec.attended),
        conducted: Number(rec.conducted),
        percent: evalRes.percent,
        classesToRecover: evalRes.classesToRecover
      });
    }
  }

  return rows.sort((a, b) => {
    if (sortBy === 'percent_desc') return b.percent - a.percent;
    if (sortBy === 'recover_desc') return b.classesToRecover - a.classesToRecover || a.percent - b.percent;
    if (sortBy === 'roll_asc') return a.rollNumber.localeCompare(b.rollNumber) || a.percent - b.percent;
    return a.percent - b.percent || b.classesToRecover - a.classesToRecover;
  });
}

/**
 * Summarize overall cohort attendance metrics and rankings.
 */
export function computeCohortSummary(cohort = [], thresholdPercent = 75) {
  const target = clamp(Number(thresholdPercent) || 75, 50, 95);
  const validStudents = Array.isArray(cohort)
    ? cohort.filter((s) => s && s.rollNumber && Array.isArray(s.records))
    : [];

  const subjectStats = computeSubjectStats(validStudents, target);
  const atRiskRecords = getAtRiskStudents(validStudents, { thresholdPercent: target });
  const uniqueAtRiskRolls = new Set(atRiskRecords.map((r) => r.rollNumber));

  let totalAttended = 0;
  let totalConducted = 0;
  for (const student of validStudents) {
    for (const rec of student.records) {
      if (!isValidAttendanceRecord(rec)) continue;
      totalAttended += Number(rec.attended);
      totalConducted += Number(rec.conducted);
    }
  }

  const cohortAveragePercent =
    totalConducted === 0 ? 100 : Number(((totalAttended / totalConducted) * 100).toFixed(2));

  return {
    thresholdPercent: target,
    totalStudents: validStudents.length,
    studentsBelowThresholdCount: uniqueAtRiskRolls.size,
    atRiskEnrollmentCount: atRiskRecords.length,
    cohortAveragePercent,
    lowestSubject: subjectStats[0] || null,
    subjectStats
  };
}

/**
 * Deterministic rule-based template for student attendance reminder preview.
 */
export function buildAttendanceReminderTemplate(record, thresholdPercent = 75) {
  if (!record) return '';
  return (
    `Attendance Notice (${record.rollNumber}): Your attendance in ${record.subjectCode} ` +
    `(${record.subjectName}) is currently ${record.percent}% (${record.attended}/${record.conducted} classes), ` +
    `below the ${thresholdPercent}% requirement. Attend the next ${record.classesToRecover} consecutive ` +
    `${record.classesToRecover === 1 ? 'class' : 'classes'} to recover eligibility.`
  );
}

/**
 * Sanitize a single CSV cell against spreadsheet formula injection (=, +, -, @)
 * and apply RFC-4180 CSV escaping.
 */
export function sanitizeCsvCell(value) {
  let str = String(value ?? '');
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Export filtered at-risk student list as safe CSV string.
 */
export function exportAtRiskCsv(rows = []) {
  const headers = [
    'Roll Number',
    'Subject Code',
    'Subject Name',
    'Attended',
    'Conducted',
    'Attendance %',
    'Classes Needed to Recover'
  ];

  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.rollNumber,
        r.subjectCode,
        r.subjectName,
        r.attended,
        r.conducted,
        `${r.percent}%`,
        r.classesToRecover
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}
