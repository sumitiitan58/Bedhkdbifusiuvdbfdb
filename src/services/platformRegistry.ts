import type { ClassGroupRecord, PlatformModuleSpec, StudentCohort } from '../types';

export const STARTER_CLASS_GROUPS: ClassGroupRecord[] = [
  {
    id: 'grp-class-9',
    name: 'Class 9',
    order: 1,
    subClasses: [
      {
        id: 'class-9',
        label: 'Class 9 Foundation',
        shortLabel: 'Class 9',
        stream: 'Foundation',
        focusSummary: '2026–27 NCF-SE & Rationalized NCERT: Maths (Ganita Manjari), Science (Exploration), SST (4 Books), English & Hindi.',
        subjects: ['Mathematics', 'Science', 'Social Science (SST)', 'English', 'Hindi'],
      },
    ],
  },
  {
    id: 'grp-class-10',
    name: 'Class 10',
    order: 2,
    subClasses: [
      {
        id: 'class-10',
        label: 'Class 10 Board + Foundation',
        shortLabel: 'Class 10',
        stream: 'Foundation',
        focusSummary: '2026–27 CBSE Class 10 Board mastery: Maths, Science (PCB), SST (4 Books), English & Hindi (Course A & B).',
        subjects: ['Mathematics', 'Science', 'Social Science (SST)', 'English', 'Hindi'],
      },
    ],
  },
  {
    id: 'grp-class-11',
    name: 'Class 11',
    order: 3,
    subClasses: [
      {
        id: 'class-11-board',
        label: 'Class 11 Board',
        shortLabel: 'Class 11 Board',
        stream: 'Board',
        focusSummary: '2026–27 CBSE Class 11 NCERT: PCMB, English Core (Hornbill + Snapshots), Hindi Core & Elective.',
        subjects: ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English', 'Hindi'],
      },
      {
        id: 'class-11-jee',
        label: 'Class 11 JEE',
        shortLabel: 'Class 11 JEE',
        stream: 'JEE',
        focusSummary: 'Two-year roadmap covering JEE Main & Advanced mechanics, algebra, and physical chemistry.',
        subjects: ['Physics', 'Chemistry', 'Mathematics'],
      },
      {
        id: 'class-11-neet',
        label: 'Class 11 NEET',
        shortLabel: 'Class 11 NEET',
        stream: 'NEET',
        focusSummary: '42-chapter Class 11 NMC/NTA NEET sequence across Physics (P01–P13), Chemistry (C01–C12) & Biology (B01–B17).',
        subjects: ['Physics', 'Chemistry', 'Biology'],
      },
    ],
  },
  {
    id: 'grp-class-12',
    name: 'Class 12',
    order: 4,
    subClasses: [
      {
        id: 'class-12-board',
        label: 'Class 12 Board',
        shortLabel: 'Class 12 Board',
        stream: 'Board',
        focusSummary: '2026–27 CBSE Class 12 NCERT: PCMB, English Core (Flamingo + Vistas), Hindi Core & Elective.',
        subjects: ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English', 'Hindi'],
      },
      {
        id: 'class-12-jee',
        label: 'Class 12 JEE',
        shortLabel: 'Class 12 JEE',
        stream: 'JEE',
        focusSummary: 'Class 12 syllabus completion synchronized with Class 11 revision and NTA CBT mocks.',
        subjects: ['Physics', 'Chemistry', 'Mathematics'],
      },
      {
        id: 'class-12-neet',
        label: 'Class 12 NEET',
        shortLabel: 'Class 12 NEET',
        stream: 'NEET',
        focusSummary: '38-chapter Class 12 NMC/NTA NEET sequence across Physics (P14–P27), Chemistry (C13–C24) & Biology (B18–B29).',
        subjects: ['Physics', 'Chemistry', 'Biology'],
      },
    ],
  },
  {
    id: 'grp-dropper',
    name: 'Droppers',
    order: 5,
    subClasses: [
      {
        id: 'jee-dropper',
        label: 'JEE Droppers',
        shortLabel: 'JEE Droppers',
        stream: 'JEE',
        focusSummary: 'Intensive full-syllabus recovery, timed CBT practice, chapter-wise DPPs, and error analysis.',
        subjects: ['Physics', 'Chemistry', 'Mathematics'],
      },
      {
        id: 'neet-dropper',
        label: 'NEET Droppers',
        shortLabel: 'NEET Droppers',
        stream: 'NEET',
        focusSummary: 'Focused 680+ score strategy with NCERT active recall, daily DPPs, and 180-Q NEET mocks.',
        subjects: ['Physics', 'Chemistry', 'Biology'],
      },
    ],
  },
  {
    id: 'grp-global',
    name: 'Global Exams',
    order: 6,
    subClasses: [
      {
        id: 'sat-digital',
        label: 'Digital SAT (Global)',
        shortLabel: 'Digital SAT',
        stream: 'Global',
        focusSummary: 'Bluebook split-pane adaptive Math & Reading/Writing sprints with Desmos-ready shortcuts.',
        subjects: ['Mathematics', 'Physics', 'Chemistry'],
      },
      {
        id: 'ap-stem',
        label: 'AP STEM (Physics / Calc / Chem)',
        shortLabel: 'AP STEM',
        stream: 'Global',
        focusSummary: 'College Board AP Physics C, AP Calculus BC, and AP Chemistry MCQ + FRQ mastery.',
        subjects: ['Physics', 'Chemistry', 'Mathematics'],
      },
      {
        id: 'ib-diploma',
        label: 'IB Diploma (HL / SL)',
        shortLabel: 'IB Diploma',
        stream: 'Global',
        focusSummary: 'International Baccalaureate HL/SL STEM concept graphs, Paper 1 drills, and derivations.',
        subjects: ['Physics', 'Chemistry', 'Mathematics', 'Biology'],
      },
      {
        id: 'mcat-premed',
        label: 'MCAT Pre-Med',
        shortLabel: 'MCAT',
        stream: 'Global',
        focusSummary: 'AAMC-aligned Chemical/Physical & Biological/Biochemical Foundations passage-style drills.',
        subjects: ['Physics', 'Chemistry', 'Biology'],
      },
      {
        id: 'igcse-olevel',
        label: 'IGCSE / O-Level',
        shortLabel: 'IGCSE',
        stream: 'Global',
        focusSummary: 'Cambridge IGCSE Physics, Chemistry, Biology & Extended Mathematics past-paper drills.',
        subjects: ['Physics', 'Chemistry', 'Mathematics', 'Biology'],
      },
    ],
  },
];

export function flattenClassGroupsToCohorts(groups: ClassGroupRecord[]): StudentCohort[] {
  const result: StudentCohort[] = [];
  for (const g of groups) {
    for (const sub of g.subClasses ?? []) {
      result.push({
        ...sub,
        classGroupId: g.id,
        classGroupName: g.name,
      });
    }
  }
  return result;
}

export const STUDENT_COHORTS: StudentCohort[] = flattenClassGroupsToCohorts(STARTER_CLASS_GROUPS);

export const PLATFORM_MODULES: PlatformModuleSpec[] = [
  {
    id: 'materials',
    indexLabel: '01',
    title: 'Study Materials & Inline DPPs',
    route: '/materials',
    summary: 'Open any chapter to explore concise PDFs, formula sheets, mind maps, PYQs, and launch timed Chapter DPPs directly inline.',
    plannedCapabilities: [
      'Chapter-first layout with Short Notes, Formulas, Mind Maps & PYQs',
      'Inline Chapter DPP exam runner right inside Study Materials',
      'SEO-structured chapter pages with bookmarks & instant PDF reader',
    ],
    firebaseDependency: 'Cloud Firestore',
  },
  {
    id: 'profile',
    indexLabel: '02',
    title: 'Student Profile & Cloud Sync',
    route: '/profile',
    summary: 'Customize your display name, avatar, active Class/Sub-Class track, and Google account cloud sync across devices.',
    plannedCapabilities: [
      'Streamlined profile with instant avatar upload & account sync',
      'One-tap switching between Class 9–12 Board, JEE & NEET tracks',
      'Weekly study routine & test history synced across devices',
    ],
    firebaseDependency: 'Firebase Auth + Cloud Firestore',
  },
  {
    id: 'cbt-mocks',
    indexLabel: '03',
    title: 'NTA CBT Mock Tests',
    route: '/cbt-mocks',
    summary: 'Exam-grade CBT room with JEE/NEET-specific instructions, Syllabus viewer, Exit Warnings, and graphical reports.',
    plannedCapabilities: [
      'View Syllabus & exam-specific instructions pre-test',
      'Live Exam Room-Exit warning guard & focus score',
      'Interactive post-test Recharts performance graphs',
    ],
    firebaseDependency: 'Cloud Firestore',
  },
  {
    id: 'dpp',
    indexLabel: '04',
    title: 'Chapter-Wise DPPs (Inline)',
    route: '/materials',
    summary: 'Daily Practice Problems calibrated by difficulty tier — embedded directly inside Study Materials for seamless chapter practice.',
    plannedCapabilities: [
      'Launch timed chapter DPPs inline alongside revision notes',
      'Single MCQ, Multi-MCQ, and Integer/Numerical formats',
      'Accuracy & time-per-question pacing diagnostics',
    ],
    firebaseDependency: 'Cloud Firestore',
  },
  {
    id: 'analytics',
    indexLabel: '05',
    title: 'Prep Score (0–100) & Workspace Sync',
    route: '/analytics',
    summary: 'Recalibrated 0–100 Prep Score gauge, subject mastery radar, pacing diagnostics, Google Sheets analytics export, and Google Tasks study manager.',
    plannedCapabilities: [
      'Prep Score (0–100) across Pacing, Weightage, Accuracy & Recovery',
      '3-tab Google Sheets analytics export & Google Tasks study manager',
      'Exam focus integrity & room-exit log tracking',
    ],
    firebaseDependency: 'Cloud Firestore + Google Workspace',
  },
  {
    id: 'admin',
    indexLabel: '06',
    title: 'Admin Content Console',
    route: '/admin',
    summary: 'Manage Classes & Sub-Classes, scoped Chapter Sections, instant PDF/Video uploads, and CBT papers.',
    plannedCapabilities: [
      'Dynamic Class & Sub-Class builder (Board / JEE / NEET)',
      'Scoped Sections across All, Multiple Subjects, or Chapters',
      'Instant non-hanging uploads with full Edit & Delete',
    ],
    firebaseDependency: 'Firebase Auth + Firestore Rules',
  },
];
