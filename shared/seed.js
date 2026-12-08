import { addDaysIso, toIsoDate } from './utils.js';

/**
 * Realistic Indian campus demo dataset for CampusPulse.
 * Dates are anchored relative to referenceNow so SLA timers and exam schedules
 * remain meaningful whenever the app is opened.
 */

export const CAMPUS_LOCATIONS = [
  'Nilgiri Hostel - Block A',
  'Nilgiri Hostel - Block B',
  'Vindhya Hostel - Wing C',
  'Kaveri Girls Hostel',
  'Central Mess Hall',
  'Aryabhatta CSE Block',
  'Ramanujan ECE Labs',
  'Nalanda Central Library',
  'Sports Complex & Grounds',
  'Main Academic Auditorium'
];

export const CAMPUS_POLICIES = [
  {
    topic: 'Minimum Attendance Policy',
    detail: 'Students must maintain at least 75% attendance in each registered course to sit for end-semester examinations.'
  },
  {
    topic: 'Hostel Curfew & Gate Pass',
    detail: 'Hostel entry closes at 22:30 IST. Late entry requires an approved warden digital pass.'
  },
  {
    topic: 'Grievance SLA Targets',
    detail: 'Critical safety/urgency issues: 4h SLA; High urgency: 12h SLA; Medium: 24h SLA; Low: 48h SLA.'
  },
  {
    topic: 'Library & Lab Hours',
    detail: 'Nalanda Library is open 08:00 to 23:00 IST (Mon-Sat). Aryabhatta CSE Labs operate 08:30 to 20:00 IST.'
  }
];

export function createSeedData(referenceNow = Date.now()) {
  const hoursAgo = (h) => new Date(referenceNow - h * 3_600_000).toISOString();
  const today = toIsoDate(referenceNow);

  return {
    version: 1,
    profile: {
      studentName: 'Aarav Sharma',
      rollNumber: '23BCS1042',
      semester: 'B.Tech CSE - Sem 5',
      hostel: 'Nilgiri Hostel - Block A',
      adminName: 'Dr. Meera Iyer (Dean Student Welfare)'
    },
    grievances: [
      {
        id: 'GRV-901',
        title: 'Exposed sparking junction box near Block A stairwell',
        description: 'Main corridor junction box on 2nd floor sparks whenever corridor lights switch on. Smells like burnt insulation.',
        location: 'Nilgiri Hostel - Block A',
        submittedBy: '23BCS1042',
        category: 'Electrical & Safety',
        urgency: 5,
        safetyRisk: 3,
        sentiment: 'Urgent',
        department: 'Estate & Electrical Maintenance',
        slaHours: 4,
        status: 'Open',
        createdAt: hoursAgo(6),
        updatedAt: hoursAgo(6),
        resolvedAt: null,
        aiSource: 'seed',
        aiReason: 'Live electrical spark hazard in residential stairwell.',
        adminNote: ''
      },
      {
        id: 'GRV-902',
        title: 'Water cooler leaking and contaminated taste on Floor 2',
        description: 'Drinking water cooler near Room 214 has been leaking onto the hallway floor for two days and tastes metallic.',
        location: 'Nilgiri Hostel - Block A',
        submittedBy: '23BME0814',
        category: 'Water & Plumbing',
        urgency: 4,
        safetyRisk: 2,
        sentiment: 'Frustrated',
        department: 'Estate & Plumbing Services',
        slaHours: 12,
        status: 'In Progress',
        createdAt: hoursAgo(14),
        updatedAt: hoursAgo(5),
        resolvedAt: null,
        aiSource: 'seed',
        aiReason: 'Potable water contamination and slip hazard.',
        adminNote: 'Plumber assigned; filter cartridge replacement ordered.'
      },
      {
        id: 'GRV-903',
        title: 'Wi-Fi packet loss in Hostel Block A rooms 201-230',
        description: 'CampusNet 5GHz drops every 10 minutes after 20:00 IST, making online coding tests impossible.',
        location: 'Nilgiri Hostel - Block A',
        submittedBy: '23BCS1099',
        category: 'IT & Wi-Fi',
        urgency: 3,
        safetyRisk: 1,
        sentiment: 'Frustrated',
        department: 'Computer Centre & Network',
        slaHours: 24,
        status: 'Open',
        createdAt: hoursAgo(28),
        updatedAt: hoursAgo(28),
        resolvedAt: null,
        aiSource: 'seed',
        aiReason: 'Recurring evening access-point congestion.',
        adminNote: ''
      },
      {
        id: 'GRV-909',
        title: 'Hostel Block A floor 3 Wi-Fi AP blinking red and unreachable',
        description: 'Access point AP-NIL-3B in Block A corridor refuses DHCP leases since morning.',
        location: 'Nilgiri Hostel - Block A',
        submittedBy: '23BCS1042',
        category: 'IT & Wi-Fi',
        urgency: 4,
        safetyRisk: 1,
        sentiment: 'Urgent',
        department: 'Computer Centre & Network',
        slaHours: 12,
        status: 'In Progress',
        createdAt: hoursAgo(9),
        updatedAt: hoursAgo(2),
        resolvedAt: null,
        aiSource: 'seed',
        aiReason: 'Active access-point outage affecting Block A Wing.',
        adminNote: 'Network technician inspecting PoE switch.'
      },
      {
        id: 'GRV-910',
        title: 'Zero Wi-Fi signal in Nilgiri Block A study room',
        description: 'Students cannot access LMS or submit lab uploads from Block A ground floor study lounge.',
        location: 'Nilgiri Hostel - Block A',
        submittedBy: '24BEC0215',
        category: 'IT & Wi-Fi',
        urgency: 3,
        safetyRisk: 1,
        sentiment: 'Frustrated',
        department: 'Computer Centre & Network',
        slaHours: 24,
        status: 'Open',
        createdAt: hoursAgo(11),
        updatedAt: hoursAgo(11),
        resolvedAt: null,
        aiSource: 'seed',
        aiReason: 'Dead zone in Block A ground floor study room.',
        adminNote: ''
      },
      {
        id: 'GRV-904',
        title: 'Undercooked chapatis and missing evening hygiene checks',
        description: 'Evening dinner batch at 20:30 served undercooked chapatis and wet serving trays near counter 2.',
        location: 'Central Mess Hall',
        submittedBy: '24BEC0312',
        category: 'Mess & Food',
        urgency: 4,
        safetyRisk: 2,
        sentiment: 'Frustrated',
        department: 'Hostel Mess Committee',
        slaHours: 12,
        status: 'Open',
        createdAt: hoursAgo(10),
        updatedAt: hoursAgo(10),
        resolvedAt: null,
        aiSource: 'seed',
        aiReason: 'Food quality and serving hygiene issue.',
        adminNote: ''
      },
      {
        id: 'GRV-905',
        title: 'Streetlight out near Kaveri Hostel back gate path',
        description: 'Two consecutive LED poles behind Kaveri Hostel are dark after 18:30 IST; visibility is very poor.',
        location: 'Kaveri Girls Hostel',
        submittedBy: '23BCS0511',
        category: 'Campus Security',
        urgency: 5,
        safetyRisk: 3,
        sentiment: 'Urgent',
        department: 'Campus Security & Estate',
        slaHours: 4,
        status: 'In Progress',
        createdAt: hoursAgo(3),
        updatedAt: hoursAgo(1),
        resolvedAt: null,
        aiSource: 'seed',
        aiReason: 'Dark pedestrian pathway creating security risk.',
        adminNote: 'Security patrol posted; electrician scheduled tonight.'
      },
      {
        id: 'GRV-906',
        title: 'Oscilloscope bench 4 calibration drift in ECE Lab',
        description: 'Bench 4 DSO triggers inaccurately above 10kHz during Signals lab session.',
        location: 'Ramanujan ECE Labs',
        submittedBy: '23BEC0190',
        category: 'Academic & Labs',
        urgency: 2,
        safetyRisk: 1,
        sentiment: 'Neutral',
        department: 'Academic & Lab Operations',
        slaHours: 48,
        status: 'Resolved',
        createdAt: hoursAgo(52),
        updatedAt: hoursAgo(36),
        resolvedAt: hoursAgo(36),
        aiSource: 'seed',
        aiReason: 'Lab instrument calibration request.',
        adminNote: 'Recalibrated by lab technician and verified.'
      },
      {
        id: 'GRV-907',
        title: 'Ceiling fan wobble in Aryabhatta Seminar Hall 202',
        description: 'Front-left ceiling fan makes loud metallic clicking at speed 4.',
        location: 'Aryabhatta CSE Block',
        submittedBy: '22BCS0410',
        category: 'Electrical & Safety',
        urgency: 3,
        safetyRisk: 2,
        sentiment: 'Neutral',
        department: 'Estate & Electrical Maintenance',
        slaHours: 24,
        status: 'Resolved',
        createdAt: hoursAgo(72),
        updatedAt: hoursAgo(54),
        resolvedAt: hoursAgo(54),
        aiSource: 'seed',
        aiReason: 'Mechanical looseness on overhead fan mount.',
        adminNote: 'Mount bolt tightened and balanced.'
      },
      {
        id: 'GRV-908',
        title: 'Library LAN port 12 disconnected on Ground Floor',
        description: 'Ethernet drop at workstation 12 shows no link light.',
        location: 'Nalanda Central Library',
        submittedBy: '23BCS1042',
        category: 'IT & Wi-Fi',
        urgency: 2,
        safetyRisk: 1,
        sentiment: 'Neutral',
        department: 'Computer Centre & Network',
        slaHours: 48,
        status: 'Resolved',
        createdAt: hoursAgo(96),
        updatedAt: hoursAgo(80),
        resolvedAt: hoursAgo(80),
        aiSource: 'seed',
        aiReason: 'Single workstation network patch fault.',
        adminNote: 'Patch cable replaced.'
      }
    ],
    planner: {
      dailyHours: 4,
      startDate: today,
      missedDates: [],
      completedTaskIds: [],
      subjects: [
        {
          id: 'SUB-DBMS',
          code: 'CS301',
          name: 'Database Management Systems',
          examDate: addDaysIso(today, 9),
          deadlineDate: addDaysIso(today, 4),
          difficulty: 4,
          estimatedHours: 14,
          completedHours: 4
        },
        {
          id: 'SUB-OS',
          code: 'CS302',
          name: 'Operating Systems',
          examDate: addDaysIso(today, 6),
          deadlineDate: addDaysIso(today, 5),
          difficulty: 5,
          estimatedHours: 16,
          completedHours: 5
        },
        {
          id: 'SUB-CN',
          code: 'CS303',
          name: 'Computer Networks',
          examDate: addDaysIso(today, 12),
          deadlineDate: addDaysIso(today, 7),
          difficulty: 3,
          estimatedHours: 10,
          completedHours: 3
        },
        {
          id: 'SUB-TOC',
          code: 'CS304',
          name: 'Theory of Computation',
          examDate: addDaysIso(today, 15),
          deadlineDate: addDaysIso(today, 10),
          difficulty: 5,
          estimatedHours: 12,
          completedHours: 2
        }
      ]
    },
    attendance: {
      targetPercent: 75,
      subjects: [
        { id: 'ATT-1', code: 'CS301', name: 'Database Management Systems', attended: 28, conducted: 34 },
        { id: 'ATT-2', code: 'CS302', name: 'Operating Systems', attended: 22, conducted: 32 },
        { id: 'ATT-3', code: 'CS303', name: 'Computer Networks', attended: 25, conducted: 33 },
        { id: 'ATT-4', code: 'CS304', name: 'Theory of Computation', attended: 19, conducted: 30 },
        { id: 'ATT-5', code: 'CS305', name: 'Software Engineering Lab', attended: 14, conducted: 16 }
      ]
    },
    rooms: [
      { id: 'RM-101', name: 'Aryabhatta Lab 1 (60 Seats)', building: 'Aryabhatta CSE Block', type: 'Lab' },
      { id: 'RM-102', name: 'Aryabhatta Seminar Hall 202', building: 'Aryabhatta CSE Block', type: 'Seminar' },
      { id: 'RM-201', name: 'Ramanujan Embedded Lab', building: 'Ramanujan ECE Labs', type: 'Lab' },
      { id: 'RM-301', name: 'Nalanda Discussion Room B', building: 'Nalanda Central Library', type: 'Study Room' }
    ],
    bookings: [
      {
        id: 'BK-401',
        roomId: 'RM-101',
        date: today,
        startHour: 10,
        endHour: 12,
        purpose: 'CS301 DBMS Lab Batch A',
        bookedBy: 'Prof. R. Kulkarni'
      },
      {
        id: 'BK-402',
        roomId: 'RM-102',
        date: today,
        startHour: 14,
        endHour: 16,
        purpose: 'Placement Coding Mock Test',
        bookedBy: '23BCS1042'
      }
    ],
    attendanceCohort: createDeterministicCohortSeed(),
    academicCalendar: [
      {
        id: 'CAL-201',
        subjectCode: 'CS302',
        subjectName: 'Operating Systems',
        className: 'B.Tech CSE Sem 5',
        date: addDaysIso(today, 6),
        type: 'exam',
        weight: 3
      },
      {
        id: 'CAL-202',
        subjectCode: 'CS301',
        subjectName: 'Database Management Systems',
        className: 'B.Tech CSE Sem 5',
        date: addDaysIso(today, 9),
        type: 'exam',
        weight: 3
      },
      {
        id: 'CAL-203',
        subjectCode: 'CS301',
        subjectName: 'Database Management Systems',
        className: 'B.Tech CSE Sem 5',
        date: addDaysIso(today, 4),
        type: 'assignment',
        weight: 1
      },
      {
        id: 'CAL-204',
        subjectCode: 'CS303',
        subjectName: 'Computer Networks',
        className: 'B.Tech CSE Sem 5',
        date: addDaysIso(today, 12),
        type: 'exam',
        weight: 3
      },
      {
        id: 'CAL-205',
        subjectCode: 'CS304',
        subjectName: 'Theory of Computation',
        className: 'B.Tech CSE Sem 5',
        date: addDaysIso(today, 12),
        type: 'exam',
        weight: 3
      }
    ],
    publishedCalendarEvents: []
  };
}

/**
 * Generate a deterministic 48-student synthetic cohort (roll numbers only, no names)
 * across 5 subjects using a fixed-seed linear congruential generator.
 */
export function createDeterministicCohortSeed() {
  const subjects = [
    { code: 'CS301', name: 'Database Management Systems', conducted: 34, baseRate: 0.82 },
    { code: 'CS302', name: 'Operating Systems', conducted: 32, baseRate: 0.72 },
    { code: 'CS303', name: 'Computer Networks', conducted: 33, baseRate: 0.79 },
    { code: 'CS304', name: 'Theory of Computation', conducted: 30, baseRate: 0.69 },
    { code: 'CS305', name: 'Software Engineering Lab', conducted: 16, baseRate: 0.86 }
  ];

  let state = 20261208;
  const nextRand = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };

  const students = [];
  for (let i = 1; i <= 48; i += 1) {
    const rollNumber = `23BCS${String(1000 + i)}`;
    // Designate intentional at-risk cohort slice (every 4th student + low tail)
    const studentBias = i % 5 === 0 ? -0.17 : i % 7 === 0 ? -0.11 : (nextRand() - 0.45) * 0.14;

    const records = subjects.map((subj) => {
      // Ensure one student hits exactly 75% on CS302 (24/32) and CS305 (12/16)
      if (i === 4 && subj.code === 'CS302') {
        return { subjectCode: subj.code, subjectName: subj.name, attended: 24, conducted: 32 };
      }
      if (i === 4 && subj.code === 'CS305') {
        return { subjectCode: subj.code, subjectName: subj.name, attended: 12, conducted: 16 };
      }
      const jitter = (nextRand() - 0.5) * 0.14;
      const rate = Math.min(0.98, Math.max(0.42, subj.baseRate + studentBias + jitter));
      const attended = Math.min(subj.conducted, Math.max(0, Math.round(subj.conducted * rate)));
      return {
        subjectCode: subj.code,
        subjectName: subj.name,
        attended,
        conducted: subj.conducted
      };
    });

    students.push({ rollNumber, records });
  }

  return students;
}
