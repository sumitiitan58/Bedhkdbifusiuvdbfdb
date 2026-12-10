import type { ChapterDifficulty, ChapterRecord, SubjectRecord } from '../types';

export const MASTER_CURRICULUM_BLUEPRINT_PDF_URL =
  '/assets/aistudio/Prepskm_Master_Curriculum_Blueprint_2026_27_3c4f67cf.pdf';

export interface BlueprintSectionSpec {
  index: number;
  id: 'short-notes' | 'formula-sheets' | 'mind-maps' | 'chapter-pyqs' | 'dpp-cbt';
  title: string;
  shortLabel: string;
  format: string;
  description: string;
}

export const MASTER_BLUEPRINT_FIVE_SECTIONS: BlueprintSectionSpec[] = [
  {
    index: 1,
    id: 'short-notes',
    title: 'Notes',
    shortLabel: 'Notes',
    format: 'Multi-Page PDF',
    description:
      'NCERT line-by-line conceptual theory, derivations, labelled diagrams, Golden Shortcuts & Exam Hall Traps.',
  },
  {
    index: 2,
    id: 'formula-sheets',
    title: 'Formula Sheets',
    shortLabel: 'Formula Sheets',
    format: '1-Page A4 Card',
    description:
      'Single-page rapid-revision sheet: formulas, SI units, named reactions, diagram keys, dates & grammar formats.',
  },
  {
    index: 3,
    id: 'mind-maps',
    title: 'Mind Maps',
    shortLabel: 'Mind Maps',
    format: '1-Page Visual Map',
    description:
      'High-DPI visual flowchart/radial tree per chapter for 5-minute pre-test active recall.',
  },
  {
    index: 4,
    id: 'chapter-pyqs',
    title: 'PYQs / DPP',
    shortLabel: 'PYQs / DPP',
    format: 'Practice PDF & Archive',
    description:
      'Chapter-wise Past 10–15 Year Board/NTA/AIPMT PYQs plus structured practice DPP sheets.',
  },
  {
    index: 5,
    id: 'dpp-cbt',
    title: 'DPP (Objective Mock)',
    shortLabel: 'DPP (CBT Mock)',
    format: 'Timed CBT Engine',
    description:
      'Exam-pattern timed objective mock drills (+1/0 Boards, +4/-1 JEE & NEET) with auto-grading & mistake sync.',
  },
];

export const MASTER_2026_27_SUBJECTS: Array<SubjectRecord & { aliases: string[] }> = [
  {
    id: 'subj-physics',
    name: 'Physics',
    code: 'PHY',
    order: 1,
    aliases: ['physics', 'phy'],
    cohorts: [
      'class-11-board',
      'class-12-board',
      'class-11-jee',
      'class-12-jee',
      'jee-dropper',
      'class-11-neet',
      'class-12-neet',
      'neet-dropper',
    ],
  },
  {
    id: 'subj-chemistry',
    name: 'Chemistry',
    code: 'CHEM',
    order: 2,
    aliases: ['chemistry', 'chem'],
    cohorts: [
      'class-11-board',
      'class-12-board',
      'class-11-jee',
      'class-12-jee',
      'jee-dropper',
      'class-11-neet',
      'class-12-neet',
      'neet-dropper',
    ],
  },
  {
    id: 'subj-mathematics',
    name: 'Mathematics',
    code: 'MATH',
    order: 3,
    aliases: ['mathematics', 'maths', 'math'],
    cohorts: [
      'class-9',
      'class-10',
      'class-11-board',
      'class-12-board',
      'class-11-jee',
      'class-12-jee',
      'jee-dropper',
    ],
  },
  {
    id: 'subj-biology',
    name: 'Biology',
    code: 'BIO',
    order: 4,
    aliases: ['biology', 'bio'],
    cohorts: [
      'class-11-board',
      'class-12-board',
      'class-11-neet',
      'class-12-neet',
      'neet-dropper',
    ],
  },
  {
    id: 'subj-science',
    name: 'Science',
    code: 'SCI',
    order: 5,
    aliases: ['science', 'sci'],
    cohorts: ['class-9', 'class-10'],
  },
  {
    id: 'subj-sst',
    name: 'Social Science (SST)',
    code: 'SST',
    order: 6,
    aliases: ['social science', 'social science (sst)', 'sst'],
    cohorts: ['class-9', 'class-10'],
  },
  {
    id: 'subj-english',
    name: 'English',
    code: 'ENG',
    order: 7,
    aliases: ['english', 'english core', 'eng'],
    cohorts: ['class-9', 'class-10', 'class-11-board', 'class-12-board'],
  },
  {
    id: 'subj-hindi',
    name: 'Hindi',
    code: 'HIN',
    order: 8,
    aliases: ['hindi', 'hindi core', 'hin'],
    cohorts: ['class-9', 'class-10', 'class-11-board', 'class-12-board'],
  },
];

interface RawChapterSeed {
  id: string;
  subjectId: string;
  name: string;
  order: number;
  cohorts: string[];
  classChapterLabel?: string;
  branch?: string;
  topicsSummary?: string;
  weightageMarks?: number;
  difficulty?: ChapterDifficulty;
  syllabusNumber?: number;
  classLabel?: '11th' | '12th' | '11th & 12th';
}

function makeChapters(seeds: RawChapterSeed[]): ChapterRecord[] {
  return seeds.map((s) => ({
    id: s.id,
    subjectId: s.subjectId,
    name: s.name,
    order: s.order,
    cohorts: s.cohorts,
    weightageMarks: s.weightageMarks ?? 4,
    difficulty: s.difficulty ?? 'Moderate',
    classChapterNumber: s.order,
    classChapterLabel: s.classChapterLabel ?? `Ch. ${s.order}`,
    branch: s.branch,
    topicsSummary: s.topicsSummary,
    syllabusNumber: s.syllabusNumber,
    classLabel: s.classLabel,
  }));
}

// =============================================================================
// 1. CBSE CLASS 9 COMPLETE SYLLABUS (2026–27)
// =============================================================================
const C9 = ['class-9'];

export const CBSE_CLASS_9_CHAPTERS: ChapterRecord[] = makeChapters([
  // 2.1 Class 9 Mathematics — Ganita Manjari (14 Chapters)
  { id: 'chap-c9-math-01', subjectId: 'subj-mathematics', name: 'Orienting Yourself: The Use of Coordinates', order: 1, cohorts: C9, branch: 'Part I · Coordinate Geometry', topicsSummary: 'Coordinate Geometry (4M)' },
  { id: 'chap-c9-math-02', subjectId: 'subj-mathematics', name: 'Introduction to Linear Polynomials', order: 2, cohorts: C9, branch: 'Part I · Algebra', topicsSummary: 'Algebra (part of 20M)' },
  { id: 'chap-c9-math-03', subjectId: 'subj-mathematics', name: 'The World of Numbers', order: 3, cohorts: C9, branch: 'Part I · Number System', topicsSummary: 'Number System (7M)' },
  { id: 'chap-c9-math-04', subjectId: 'subj-mathematics', name: 'Exploring Algebraic Identities', order: 4, cohorts: C9, branch: 'Part I · Algebra', topicsSummary: 'Algebra (part of 20M)' },
  { id: 'chap-c9-math-05', subjectId: 'subj-mathematics', name: "I'm Up and Down, and Round and Round", order: 5, cohorts: C9, branch: 'Part I · Circles', topicsSummary: 'Geometry — Circles (part of 25M)' },
  { id: 'chap-c9-math-06', subjectId: 'subj-mathematics', name: 'Measuring Space: Perimeter and Area', order: 6, cohorts: C9, branch: 'Part I · Mensuration', topicsSummary: 'Mensuration (part of 14M)' },
  { id: 'chap-c9-math-07', subjectId: 'subj-mathematics', name: 'The Mathematics of Maybe: Introduction to Probability', order: 7, cohorts: C9, branch: 'Part I · Probability', topicsSummary: 'Statistics & Probability (part of 10M)' },
  { id: 'chap-c9-math-08', subjectId: 'subj-mathematics', name: 'Predicting What Comes Next: Exploring Sequences and Progressions', order: 8, cohorts: C9, branch: 'Part I · Algebra', topicsSummary: 'Algebra (part of 20M)' },
  { id: 'chap-c9-math-09', subjectId: 'subj-mathematics', name: 'Propositions and their Converses', order: 9, cohorts: C9, branch: 'Part II · Geometry Logic', topicsSummary: "Geometry — Logic/Proofs, Euclid's Geometry, Lines & Angles, Triangles" },
  { id: 'chap-c9-math-10', subjectId: 'subj-mathematics', name: 'How Quantities Combine: Understanding Data', order: 10, cohorts: C9, branch: 'Part II · Statistics', topicsSummary: 'Statistics & Probability (part of 10M)' },
  { id: 'chap-c9-math-11', subjectId: 'subj-mathematics', name: 'The World of Algorithms', order: 11, cohorts: C9, branch: 'Part II · Computational Thinking', topicsSummary: 'Computational Thinking (CG-9)' },
  { id: 'chap-c9-math-12', subjectId: 'subj-mathematics', name: 'Quadrilaterals', order: 12, cohorts: C9, branch: 'Part II · Geometry', topicsSummary: 'Geometry — 4-gons (part of 25M)' },
  { id: 'chap-c9-math-13', subjectId: 'subj-mathematics', name: 'Two Variables, One Line', order: 13, cohorts: C9, branch: 'Part II · Algebra', topicsSummary: 'Algebra (part of 20M)' },
  { id: 'chap-c9-math-14', subjectId: 'subj-mathematics', name: 'Math of Space: Surface Area and Volume', order: 14, cohorts: C9, branch: 'Part II · Mensuration', topicsSummary: 'Mensuration (part of 14M)' },

  // 2.2 Class 9 Science — Exploration (Code 086, 13 Chapters)
  { id: 'chap-c9-sci-01', subjectId: 'subj-science', name: 'Exploration: Entering the World of Secondary Science', order: 1, cohorts: C9, branch: 'Intro / Earth Sci.', topicsSummary: 'Scientific Inquiry (Introductory)' },
  { id: 'chap-c9-sci-02', subjectId: 'subj-science', name: 'Cell: The Building Block of Life', order: 2, cohorts: C9, branch: 'Biology', topicsSummary: 'World of Living (27M)' },
  { id: 'chap-c9-sci-03', subjectId: 'subj-science', name: 'Tissues in Action', order: 3, cohorts: C9, branch: 'Biology', topicsSummary: 'World of Living (27M)' },
  { id: 'chap-c9-sci-04', subjectId: 'subj-science', name: 'Describing Motion Around Us', order: 4, cohorts: C9, branch: 'Physics', topicsSummary: 'Motion, Force, Work & Sound (23M)' },
  { id: 'chap-c9-sci-05', subjectId: 'subj-science', name: 'Exploring Mixtures and their Separation', order: 5, cohorts: C9, branch: 'Chemistry', topicsSummary: 'Matter – Nature & Behaviour (25M)' },
  { id: 'chap-c9-sci-06', subjectId: 'subj-science', name: 'How Forces Affect Motion', order: 6, cohorts: C9, branch: 'Physics', topicsSummary: 'Motion, Force, Work & Sound (23M)' },
  { id: 'chap-c9-sci-07', subjectId: 'subj-science', name: 'Work, Energy, and Simple Machines', order: 7, cohorts: C9, branch: 'Physics', topicsSummary: 'Motion, Force, Work & Sound (23M)' },
  { id: 'chap-c9-sci-08', subjectId: 'subj-science', name: 'Journey Inside the Atom', order: 8, cohorts: C9, branch: 'Chemistry', topicsSummary: 'Matter – Nature & Behaviour (25M)' },
  { id: 'chap-c9-sci-09', subjectId: 'subj-science', name: 'Atomic Foundations of Matter', order: 9, cohorts: C9, branch: 'Chemistry', topicsSummary: 'Matter – Nature & Behaviour (25M)' },
  { id: 'chap-c9-sci-10', subjectId: 'subj-science', name: 'Sound Waves: Characteristics and Applications', order: 10, cohorts: C9, branch: 'Physics', topicsSummary: 'Motion, Force, Work & Sound (23M)' },
  { id: 'chap-c9-sci-11', subjectId: 'subj-science', name: 'Reproduction: How Life Continues', order: 11, cohorts: C9, branch: 'Biology', topicsSummary: 'World of Living (27M)' },
  { id: 'chap-c9-sci-12', subjectId: 'subj-science', name: 'Patterns in Life: Diversity and Classification', order: 12, cohorts: C9, branch: 'Biology', topicsSummary: 'World of Living (27M)' },
  { id: 'chap-c9-sci-13', subjectId: 'subj-science', name: 'Earth as a System: Energy, Matter, and Life', order: 13, cohorts: C9, branch: 'Intro / Earth Sci.', topicsSummary: 'Earth as a System (5M)' },

  // 2.3 Class 9 Social Science (SST — Code 087, 4-Book Division: 20 Chapters)
  { id: 'chap-c9-sst-01', subjectId: 'subj-sst', name: 'The French Revolution', order: 1, cohorts: C9, classChapterLabel: 'Hist. Ch. 1', branch: 'History', topicsSummary: 'Annual Exam + Map' },
  { id: 'chap-c9-sst-02', subjectId: 'subj-sst', name: 'Socialism in Europe and the Russian Revolution', order: 2, cohorts: C9, classChapterLabel: 'Hist. Ch. 2', branch: 'History', topicsSummary: 'Annual Exam + Map' },
  { id: 'chap-c9-sst-03', subjectId: 'subj-sst', name: 'Nazism and the Rise of Hitler', order: 3, cohorts: C9, classChapterLabel: 'Hist. Ch. 3', branch: 'History', topicsSummary: 'Annual Exam + Map' },
  { id: 'chap-c9-sst-04', subjectId: 'subj-sst', name: 'Forest Society and Colonialism', order: 4, cohorts: C9, classChapterLabel: 'Hist. Ch. 4', branch: 'History', topicsSummary: 'Interdisciplinary Project (Internal)' },
  { id: 'chap-c9-sst-05', subjectId: 'subj-sst', name: 'Pastoralists in the Modern World', order: 5, cohorts: C9, classChapterLabel: 'Hist. Ch. 5', branch: 'History', topicsSummary: 'Periodic Assessment Only' },
  { id: 'chap-c9-sst-06', subjectId: 'subj-sst', name: 'India – Size and Location', order: 6, cohorts: C9, classChapterLabel: 'Geo. Ch. 1', branch: 'Geography', topicsSummary: 'Annual Exam + Map' },
  { id: 'chap-c9-sst-07', subjectId: 'subj-sst', name: 'Physical Features of India', order: 7, cohorts: C9, classChapterLabel: 'Geo. Ch. 2', branch: 'Geography', topicsSummary: 'Annual Exam + Map' },
  { id: 'chap-c9-sst-08', subjectId: 'subj-sst', name: 'Drainage', order: 8, cohorts: C9, classChapterLabel: 'Geo. Ch. 3', branch: 'Geography', topicsSummary: 'Annual Exam + Map' },
  { id: 'chap-c9-sst-09', subjectId: 'subj-sst', name: 'Climate', order: 9, cohorts: C9, classChapterLabel: 'Geo. Ch. 4', branch: 'Geography', topicsSummary: 'Annual Exam + Map' },
  { id: 'chap-c9-sst-10', subjectId: 'subj-sst', name: 'Natural Vegetation and Wildlife', order: 10, cohorts: C9, classChapterLabel: 'Geo. Ch. 5', branch: 'Geography', topicsSummary: 'Map Only + IDP (with Hist. Ch. 4)' },
  { id: 'chap-c9-sst-11', subjectId: 'subj-sst', name: 'Population', order: 11, cohorts: C9, classChapterLabel: 'Geo. Ch. 6', branch: 'Geography', topicsSummary: 'Annual Exam + Map' },
  { id: 'chap-c9-sst-12', subjectId: 'subj-sst', name: 'What is Democracy? Why Democracy?', order: 12, cohorts: C9, classChapterLabel: 'PolSci Ch. 1', branch: 'Political Science', topicsSummary: 'Annual Exam' },
  { id: 'chap-c9-sst-13', subjectId: 'subj-sst', name: 'Constitutional Design', order: 13, cohorts: C9, classChapterLabel: 'PolSci Ch. 2', branch: 'Political Science', topicsSummary: 'Annual Exam' },
  { id: 'chap-c9-sst-14', subjectId: 'subj-sst', name: 'Electoral Politics', order: 14, cohorts: C9, classChapterLabel: 'PolSci Ch. 3', branch: 'Political Science', topicsSummary: 'Annual Exam' },
  { id: 'chap-c9-sst-15', subjectId: 'subj-sst', name: 'Working of Institutions', order: 15, cohorts: C9, classChapterLabel: 'PolSci Ch. 4', branch: 'Political Science', topicsSummary: 'Annual Exam' },
  { id: 'chap-c9-sst-16', subjectId: 'subj-sst', name: 'Democratic Rights', order: 16, cohorts: C9, classChapterLabel: 'PolSci Ch. 5', branch: 'Political Science', topicsSummary: 'Annual Exam' },
  { id: 'chap-c9-sst-17', subjectId: 'subj-sst', name: 'The Story of Village Palampur', order: 17, cohorts: C9, classChapterLabel: 'Econ. Ch. 1', branch: 'Economics', topicsSummary: 'Periodic Assessment Only' },
  { id: 'chap-c9-sst-18', subjectId: 'subj-sst', name: 'People as Resource', order: 18, cohorts: C9, classChapterLabel: 'Econ. Ch. 2', branch: 'Economics', topicsSummary: 'Annual Exam' },
  { id: 'chap-c9-sst-19', subjectId: 'subj-sst', name: 'Poverty as a Challenge', order: 19, cohorts: C9, classChapterLabel: 'Econ. Ch. 3', branch: 'Economics', topicsSummary: 'Annual Exam' },
  { id: 'chap-c9-sst-20', subjectId: 'subj-sst', name: 'Food Security in India', order: 20, cohorts: C9, classChapterLabel: 'Econ. Ch. 4', branch: 'Economics', topicsSummary: 'Annual Exam' },

  // 2.4 Class 9 English — Book-Wise Division (Code 184 & Kaveri)
  { id: 'chap-c9-eng-01', subjectId: 'subj-english', name: 'Beehive — Prose (9 Chapters)', order: 1, cohorts: C9, classChapterLabel: 'Book 1', branch: 'Beehive Prose', topicsSummary: 'The Fun They Had; The Sound of Music; The Little Girl; A Truly Beautiful Mind; The Snake and the Mirror; My Childhood; Reach for the Top; Kathmandu; If I Were You' },
  { id: 'chap-c9-eng-02', subjectId: 'subj-english', name: 'Beehive — Poems (8 Poems)', order: 2, cohorts: C9, classChapterLabel: 'Book 1', branch: 'Beehive Poems', topicsSummary: 'The Road Not Taken; Wind; Rain on the Roof; The Lake Isle of Innisfree; A Legend of the Northland; No Men Are Foreign; On Killing a Tree; A Slumber Did My Spirit Seal' },
  { id: 'chap-c9-eng-03', subjectId: 'subj-english', name: 'Moments — Supplementary (8 Chapters)', order: 3, cohorts: C9, classChapterLabel: 'Book 2', branch: 'Supplementary', topicsSummary: 'The Lost Child; The Adventures of Toto; Iswaran the Storyteller; In the Kingdom of Fools; The Happy Prince; The Last Leaf; A House Is Not a Home; The Beggar' },
  { id: 'chap-c9-eng-04', subjectId: 'subj-english', name: 'Reading, Grammar & Writing Skills', order: 4, cohorts: C9, classChapterLabel: 'Skills', branch: 'Grammar & Writing', topicsSummary: 'Discursive/Case Passages (20M); Determiners, Tenses, Modals, Subject-Verb Concord, Reported Speech (10M); Descriptive Paragraph, Story/Diary (10M)' },
  { id: 'chap-c9-eng-05', subjectId: 'subj-english', name: '2026–27 NCF-SE Kaveri (8 Units)', order: 5, cohorts: C9, classChapterLabel: 'NCF-SE', branch: 'Kaveri', topicsSummary: 'U1–U8: How I Taught My Grandmother to Read, The Pot Maker, Winds of Change, Vitamin-M, World of Limitless Possibilities, Twin Melodies, Carrier of Words, Follow That Dream' },

  // 2.5 Class 9 Hindi — Course A (002) & Course B (085)
  { id: 'chap-c9-hin-01', subjectId: 'subj-hindi', name: 'Course A — क्षितिज भाग-1 (गद्य खंड — 6 Ch.)', order: 1, cohorts: C9, classChapterLabel: 'Course A', branch: 'Kshitij Gadya', topicsSummary: 'दो बैलों की कथा; ल्हासा की ओर; उपभोक्तावाद की संस्कृति; साँवले सपनों की याद; प्रेमचंद के फटे जूते; मेरे बचपन के दिन' },
  { id: 'chap-c9-hin-02', subjectId: 'subj-hindi', name: 'Course A — क्षितिज भाग-1 (काव्य खंड — 7 Poems)', order: 2, cohorts: C9, classChapterLabel: 'Course A', branch: 'Kshitij Kavya', topicsSummary: 'साखियाँ एवं सबद; वाख; सवैये; कैदी और कोकिला; ग्राम श्री; मेघ आए; बच्चे काम पर जा रहे हैं' },
  { id: 'chap-c9-hin-03', subjectId: 'subj-hindi', name: 'Course A — कृतिका भाग-1 (3 Ch.)', order: 3, cohorts: C9, classChapterLabel: 'Course A', branch: 'Kritika', topicsSummary: 'इस जल प्रलय में; मेरे संग की औरतें; रीढ़ की हड्डी' },
  { id: 'chap-c9-hin-04', subjectId: 'subj-hindi', name: 'Course A — व्याकरण (16M) व लेखन (20M)', order: 4, cohorts: C9, classChapterLabel: 'Course A', branch: 'Vyakaran', topicsSummary: 'उपसर्ग, प्रत्यय, समास, वाक्य भेद, शब्दालंकार; अनुच्छेद, पत्र, ई-मेल/लघुकथा, संवाद/सूचना' },
  { id: 'chap-c9-hin-05', subjectId: 'subj-hindi', name: 'Course B — स्पर्श भाग-1 (गद्य खंड — 5 Ch.)', order: 5, cohorts: C9, classChapterLabel: 'Course B', branch: 'Sparsh Gadya', topicsSummary: 'दुःख का अधिकार; एवरेस्ट: मेरी शिखर यात्रा; तुम कब जाओगे, अतिथि; वैज्ञानिक चेतना के वाहक सी. वी. रामन; शुक्रतारे के समान' },
  { id: 'chap-c9-hin-06', subjectId: 'subj-hindi', name: 'Course B — स्पर्श भाग-1 (काव्य खंड — 5 Units)', order: 6, cohorts: C9, classChapterLabel: 'Course B', branch: 'Sparsh Kavya', topicsSummary: 'पद (रैदास); दोहे (रहीम); गीत-अगीत; अग्नि पथ; नए इलाके में / खुशबू रचते हैं हाथ' },
  { id: 'chap-c9-hin-07', subjectId: 'subj-hindi', name: 'Course B — संचयन भाग-1 (4 Ch.)', order: 7, cohorts: C9, classChapterLabel: 'Course B', branch: 'Sanchayan', topicsSummary: 'गिल्लू; स्मृति; कल्लू कुम्हार की उनाकोटी; मेरा छोटा-सा निजी पुस्तकालय' },
  { id: 'chap-c9-hin-08', subjectId: 'subj-hindi', name: 'Course B — व्याकरण (16M) व लेखन (20M)', order: 8, cohorts: C9, classChapterLabel: 'Course B', branch: 'Vyakaran', topicsSummary: 'शब्द और पद, अनुस्वार-अनुनासिक, उपसर्ग-प्रत्यय, स्वर संधि, विराम चिह्न; अनुच्छेद, पत्र, चित्र-वर्णन, संवाद' },
  { id: 'chap-c9-hin-09', subjectId: 'subj-hindi', name: '2026–27 NCF-SE गंगा (R-1 & R-2)', order: 9, cohorts: C9, classChapterLabel: 'NCF-SE', branch: 'Ganga', topicsSummary: 'गद्य (7) एवं काव्य (5): दो बैलों की कथा, क्या लिखूँ?, रीढ़ की हड्डी, पद (रैदास), झाँसी की रानी, घर की याद' },
]);

// =============================================================================
// 2. CBSE CLASS 10 COMPLETE SYLLABUS (2026–27 RATIONALIZED NCERT)
// =============================================================================
const C10 = ['class-10'];

export const CBSE_CLASS_10_CHAPTERS: ChapterRecord[] = makeChapters([
  // 3.1 Class 10 Mathematics (14 Chapters)
  { id: 'chap-c10-math-01', subjectId: 'subj-mathematics', name: 'Real Numbers', order: 1, cohorts: C10, branch: 'Number Systems', topicsSummary: 'Unit I: Number Systems (06M)', weightageMarks: 6 },
  { id: 'chap-c10-math-02', subjectId: 'subj-mathematics', name: 'Polynomials', order: 2, cohorts: C10, branch: 'Algebra', topicsSummary: 'Unit II: Algebra (20M across Ch. 2–5)', weightageMarks: 5 },
  { id: 'chap-c10-math-03', subjectId: 'subj-mathematics', name: 'Pair of Linear Equations in Two Variables', order: 3, cohorts: C10, branch: 'Algebra', topicsSummary: 'Unit II: Algebra', weightageMarks: 5 },
  { id: 'chap-c10-math-04', subjectId: 'subj-mathematics', name: 'Quadratic Equations', order: 4, cohorts: C10, branch: 'Algebra', topicsSummary: 'Unit II: Algebra', weightageMarks: 5 },
  { id: 'chap-c10-math-05', subjectId: 'subj-mathematics', name: 'Arithmetic Progressions', order: 5, cohorts: C10, branch: 'Algebra', topicsSummary: 'Unit II: Algebra', weightageMarks: 5 },
  { id: 'chap-c10-math-06', subjectId: 'subj-mathematics', name: 'Triangles', order: 6, cohorts: C10, branch: 'Geometry', topicsSummary: 'Unit IV: Geometry (15M across Ch. 6, 10)', weightageMarks: 8 },
  { id: 'chap-c10-math-07', subjectId: 'subj-mathematics', name: 'Coordinate Geometry', order: 7, cohorts: C10, branch: 'Coordinate Geometry', topicsSummary: 'Unit III: Coordinate Geometry (06M)', weightageMarks: 6 },
  { id: 'chap-c10-math-08', subjectId: 'subj-mathematics', name: 'Introduction to Trigonometry', order: 8, cohorts: C10, branch: 'Trigonometry', topicsSummary: 'Unit V: Trigonometry (12M across Ch. 8–9)', weightageMarks: 6 },
  { id: 'chap-c10-math-09', subjectId: 'subj-mathematics', name: 'Some Applications of Trigonometry', order: 9, cohorts: C10, branch: 'Trigonometry', topicsSummary: 'Unit V: Trigonometry', weightageMarks: 6 },
  { id: 'chap-c10-math-10', subjectId: 'subj-mathematics', name: 'Circles', order: 10, cohorts: C10, branch: 'Geometry', topicsSummary: 'Unit IV: Geometry', weightageMarks: 7 },
  { id: 'chap-c10-math-11', subjectId: 'subj-mathematics', name: 'Areas Related to Circles', order: 11, cohorts: C10, branch: 'Mensuration', topicsSummary: 'Unit VI: Mensuration (10M across Ch. 11–12)', weightageMarks: 5 },
  { id: 'chap-c10-math-12', subjectId: 'subj-mathematics', name: 'Surface Areas and Volumes', order: 12, cohorts: C10, branch: 'Mensuration', topicsSummary: 'Unit VI: Mensuration', weightageMarks: 5 },
  { id: 'chap-c10-math-13', subjectId: 'subj-mathematics', name: 'Statistics', order: 13, cohorts: C10, branch: 'Statistics & Probability', topicsSummary: 'Unit VII: Statistics & Probability (11M)', weightageMarks: 6 },
  { id: 'chap-c10-math-14', subjectId: 'subj-mathematics', name: 'Probability', order: 14, cohorts: C10, branch: 'Statistics & Probability', topicsSummary: 'Unit VII: Statistics & Probability', weightageMarks: 5 },

  // 3.2 Class 10 Science (Code 086 — 13 Chapters)
  { id: 'chap-c10-sci-01', subjectId: 'subj-science', name: 'Chemical Reactions and Equations', order: 1, cohorts: C10, branch: 'Chemistry', topicsSummary: 'Chemistry — 25 Marks (Ch. 1–4)', weightageMarks: 6 },
  { id: 'chap-c10-sci-02', subjectId: 'subj-science', name: 'Acids, Bases and Salts', order: 2, cohorts: C10, branch: 'Chemistry', topicsSummary: 'Chemistry — Ch. 2', weightageMarks: 6 },
  { id: 'chap-c10-sci-03', subjectId: 'subj-science', name: 'Metals and Non-metals', order: 3, cohorts: C10, branch: 'Chemistry', topicsSummary: 'Chemistry — Ch. 3', weightageMarks: 6 },
  { id: 'chap-c10-sci-04', subjectId: 'subj-science', name: 'Carbon and its Compounds', order: 4, cohorts: C10, branch: 'Chemistry', topicsSummary: 'Chemistry — Ch. 4', weightageMarks: 7 },
  { id: 'chap-c10-sci-05', subjectId: 'subj-science', name: 'Life Processes', order: 5, cohorts: C10, branch: 'Biology', topicsSummary: 'Biology — 30 Marks (Ch. 5–8: 25M; Ch. 13: 5M)', weightageMarks: 8 },
  { id: 'chap-c10-sci-06', subjectId: 'subj-science', name: 'Control and Coordination', order: 6, cohorts: C10, branch: 'Biology', topicsSummary: 'Biology — Ch. 6', weightageMarks: 6 },
  { id: 'chap-c10-sci-07', subjectId: 'subj-science', name: 'How do Organisms Reproduce?', order: 7, cohorts: C10, branch: 'Biology', topicsSummary: 'Biology — Ch. 7', weightageMarks: 6 },
  { id: 'chap-c10-sci-08', subjectId: 'subj-science', name: 'Heredity', order: 8, cohorts: C10, branch: 'Biology', topicsSummary: 'Biology — Ch. 8', weightageMarks: 5 },
  { id: 'chap-c10-sci-09', subjectId: 'subj-science', name: 'Light – Reflection and Refraction', order: 9, cohorts: C10, branch: 'Physics', topicsSummary: 'Physics — 25 Marks (Ch. 9–10: 12M; Ch. 11–12: 13M)', weightageMarks: 8 },
  { id: 'chap-c10-sci-10', subjectId: 'subj-science', name: 'The Human Eye and the Colourful World', order: 10, cohorts: C10, branch: 'Physics', topicsSummary: 'Physics — Ch. 10', weightageMarks: 4 },
  { id: 'chap-c10-sci-11', subjectId: 'subj-science', name: 'Electricity', order: 11, cohorts: C10, branch: 'Physics', topicsSummary: 'Physics — Ch. 11', weightageMarks: 7 },
  { id: 'chap-c10-sci-12', subjectId: 'subj-science', name: 'Magnetic Effects of Electric Current', order: 12, cohorts: C10, branch: 'Physics', topicsSummary: 'Physics — Ch. 12', weightageMarks: 6 },
  { id: 'chap-c10-sci-13', subjectId: 'subj-science', name: 'Our Environment', order: 13, cohorts: C10, branch: 'Biology', topicsSummary: 'Biology — Ch. 13 (5M)', weightageMarks: 5 },

  // 3.3 Class 10 Social Science (SST — Code 087, 4 Books: 22 Chapters)
  { id: 'chap-c10-sst-01', subjectId: 'subj-sst', name: 'The Rise of Nationalism in Europe', order: 1, cohorts: C10, classChapterLabel: 'Hist. Ch. I', branch: 'History', topicsSummary: 'Board Exam (Full)' },
  { id: 'chap-c10-sst-02', subjectId: 'subj-sst', name: 'Nationalism in India', order: 2, cohorts: C10, classChapterLabel: 'Hist. Ch. II', branch: 'History', topicsSummary: 'Board Exam + 2M Map' },
  { id: 'chap-c10-sst-03', subjectId: 'subj-sst', name: 'The Making of a Global World', order: 3, cohorts: C10, classChapterLabel: 'Hist. Ch. III', branch: 'History', topicsSummary: 'Board: Subtopics 1–1.3; IDP: 2–4.4' },
  { id: 'chap-c10-sst-04', subjectId: 'subj-sst', name: 'The Age of Industrialisation', order: 4, cohorts: C10, classChapterLabel: 'Hist. Ch. IV', branch: 'History', topicsSummary: 'Periodic Assessment Only' },
  { id: 'chap-c10-sst-05', subjectId: 'subj-sst', name: 'Print Culture and the Modern World', order: 5, cohorts: C10, classChapterLabel: 'Hist. Ch. V', branch: 'History', topicsSummary: 'Board Exam (Full)' },
  { id: 'chap-c10-sst-06', subjectId: 'subj-sst', name: 'Resources and Development', order: 6, cohorts: C10, classChapterLabel: 'Geo. Ch. 1', branch: 'Geography', topicsSummary: 'Board Theory + Map' },
  { id: 'chap-c10-sst-07', subjectId: 'subj-sst', name: 'Forest and Wildlife Resources', order: 7, cohorts: C10, classChapterLabel: 'Geo. Ch. 2', branch: 'Geography', topicsSummary: 'Board Theory' },
  { id: 'chap-c10-sst-08', subjectId: 'subj-sst', name: 'Water Resources', order: 8, cohorts: C10, classChapterLabel: 'Geo. Ch. 3', branch: 'Geography', topicsSummary: 'Board Theory + Map (Dams)' },
  { id: 'chap-c10-sst-09', subjectId: 'subj-sst', name: 'Agriculture', order: 9, cohorts: C10, classChapterLabel: 'Geo. Ch. 4', branch: 'Geography', topicsSummary: 'Board Theory + Map (Crops)' },
  { id: 'chap-c10-sst-10', subjectId: 'subj-sst', name: 'Minerals and Energy Resources', order: 10, cohorts: C10, classChapterLabel: 'Geo. Ch. 5', branch: 'Geography', topicsSummary: 'Board Theory + Map (Mines/Power)' },
  { id: 'chap-c10-sst-11', subjectId: 'subj-sst', name: 'Manufacturing Industries', order: 11, cohorts: C10, classChapterLabel: 'Geo. Ch. 6', branch: 'Geography', topicsSummary: 'Board Theory + Map (Plants/IT Parks)' },
  { id: 'chap-c10-sst-12', subjectId: 'subj-sst', name: 'Lifelines of National Economy', order: 12, cohorts: C10, classChapterLabel: 'Geo. Ch. 7', branch: 'Geography', topicsSummary: 'Board Map Only (Ports/Airports) + IDP' },
  { id: 'chap-c10-sst-13', subjectId: 'subj-sst', name: 'Power-sharing', order: 13, cohorts: C10, classChapterLabel: 'PolSci Ch. 1', branch: 'Political Science', topicsSummary: 'Board Exam (Full)' },
  { id: 'chap-c10-sst-14', subjectId: 'subj-sst', name: 'Federalism', order: 14, cohorts: C10, classChapterLabel: 'PolSci Ch. 2', branch: 'Political Science', topicsSummary: 'Board Exam (Full)' },
  { id: 'chap-c10-sst-15', subjectId: 'subj-sst', name: 'Gender, Religion and Caste', order: 15, cohorts: C10, classChapterLabel: 'PolSci Ch. 3', branch: 'Political Science', topicsSummary: 'Board Exam (Full)' },
  { id: 'chap-c10-sst-16', subjectId: 'subj-sst', name: 'Political Parties', order: 16, cohorts: C10, classChapterLabel: 'PolSci Ch. 4', branch: 'Political Science', topicsSummary: 'Board Exam (Full)' },
  { id: 'chap-c10-sst-17', subjectId: 'subj-sst', name: 'Outcomes of Democracy', order: 17, cohorts: C10, classChapterLabel: 'PolSci Ch. 5', branch: 'Political Science', topicsSummary: 'Board Exam (Full)' },
  { id: 'chap-c10-sst-18', subjectId: 'subj-sst', name: 'Development', order: 18, cohorts: C10, classChapterLabel: 'Econ. Ch. 1', branch: 'Economics', topicsSummary: 'Board Exam (Full)' },
  { id: 'chap-c10-sst-19', subjectId: 'subj-sst', name: 'Sectors of the Indian Economy', order: 19, cohorts: C10, classChapterLabel: 'Econ. Ch. 2', branch: 'Economics', topicsSummary: 'Board Exam (Full)' },
  { id: 'chap-c10-sst-20', subjectId: 'subj-sst', name: 'Money and Credit', order: 20, cohorts: C10, classChapterLabel: 'Econ. Ch. 3', branch: 'Economics', topicsSummary: 'Board Exam (Full)' },
  { id: 'chap-c10-sst-21', subjectId: 'subj-sst', name: 'Globalisation and the Indian Economy', order: 21, cohorts: C10, classChapterLabel: 'Econ. Ch. 4', branch: 'Economics', topicsSummary: 'Board: Intro + Factors; Rest IDP' },
  { id: 'chap-c10-sst-22', subjectId: 'subj-sst', name: 'Consumer Rights', order: 22, cohorts: C10, classChapterLabel: 'Econ. Ch. 5', branch: 'Economics', topicsSummary: 'Internal Project Work Only' },

  // 3.4 Class 10 English (Code 184)
  { id: 'chap-c10-eng-01', subjectId: 'subj-english', name: 'First Flight — Prose (9 Chapters)', order: 1, cohorts: C10, classChapterLabel: 'Book 1', branch: 'First Flight Prose', topicsSummary: 'A Letter to God; Nelson Mandela; Two Stories about Flying; From the Diary of Anne Frank; Glimpses of India; Mijbil the Otter; Madam Rides the Bus; The Sermon at Benares; The Proposal' },
  { id: 'chap-c10-eng-02', subjectId: 'subj-english', name: 'First Flight — Poems (10 Poems)', order: 2, cohorts: C10, classChapterLabel: 'Book 1', branch: 'First Flight Poems', topicsSummary: 'Dust of Snow; Fire and Ice; A Tiger in the Zoo; How to Tell Wild Animals; The Ball Poem; Amanda!; The Trees; Fog; The Tale of Custard the Dragon; For Anne Gregory' },
  { id: 'chap-c10-eng-03', subjectId: 'subj-english', name: 'Footprints without Feet (9 Chapters)', order: 3, cohorts: C10, classChapterLabel: 'Book 2', branch: 'Supplementary', topicsSummary: 'A Triumph of Surgery; The Thief\'s Story; The Midnight Visitor; A Question of Trust; Footprints without Feet; The Making of a Scientist; The Necklace; Bholi; The Book That Saved the Earth' },
  { id: 'chap-c10-eng-04', subjectId: 'subj-english', name: 'Reading, Grammar & Writing Skills', order: 4, cohorts: C10, classChapterLabel: 'Skills', branch: 'Grammar & Writing', topicsSummary: 'Discursive + Case Passages (20M); Determiners, Tenses, Modals, Concord, Reported Speech (10M); Formal Letter (5M) + Analytical Paragraph (5M)' },

  // 3.5 Class 10 Hindi — Course A (002) & Course B (085)
  { id: 'chap-c10-hin-01', subjectId: 'subj-hindi', name: 'Course A — क्षितिज भाग-2 (काव्य खंड — 6 Ch.)', order: 1, cohorts: C10, classChapterLabel: 'Course A', branch: 'Kshitij Kavya', topicsSummary: 'पद (सूरदास); राम-लक्ष्मण-परशुराम संवाद; आत्मकथ्य; उत्साह/अट नहीं रही है; यह दंतुरित मुसकान/फसल; संगतकार' },
  { id: 'chap-c10-hin-02', subjectId: 'subj-hindi', name: 'Course A — क्षितिज भाग-2 (गद्य खंड — 6 Ch.)', order: 2, cohorts: C10, classChapterLabel: 'Course A', branch: 'Kshitij Gadya', topicsSummary: 'नेताजी का चश्मा; बालगोबिन भगत; लखनवी अंदाज़; एक कहानी यह भी; नौबतखाने में इबादत; संस्कृति' },
  { id: 'chap-c10-hin-03', subjectId: 'subj-hindi', name: 'Course A — कृतिका भाग-2 (3 Ch.)', order: 3, cohorts: C10, classChapterLabel: 'Course A', branch: 'Kritika', topicsSummary: 'माता का अँचल; साना-साना हाथ जोड़ि; मैं क्यों लिखता हूँ?' },
  { id: 'chap-c10-hin-04', subjectId: 'subj-hindi', name: 'Course A — व्याकरण (16M) व लेखन (20M)', order: 4, cohorts: C10, classChapterLabel: 'Course A', branch: 'Vyakaran', topicsSummary: 'वाक्य भेद, वाच्य, पद परिचय, अर्थालंकार; अनुच्छेद, पत्र, स्ववृत्त/ई-मेल, विज्ञापन/संदेश' },
  { id: 'chap-c10-hin-05', subjectId: 'subj-hindi', name: 'Course B — स्पर्श भाग-2 (काव्य खंड — 7 Ch.)', order: 5, cohorts: C10, classChapterLabel: 'Course B', branch: 'Sparsh Kavya', topicsSummary: 'साखी; पद (मीरा); मनुष्यता; पर्वत प्रदेश में पावस; तोप; कर चले हम फ़िदा; आत्मत्राण' },
  { id: 'chap-c10-hin-06', subjectId: 'subj-hindi', name: 'Course B — स्पर्श भाग-2 (गद्य खंड — 7 Ch.)', order: 6, cohorts: C10, classChapterLabel: 'Course B', branch: 'Sparsh Gadya', topicsSummary: 'बड़े भाई साहब; डायरी का एक पन्ना; तताँरा-वामीरो कथा; तीसरी कसम के शिल्पकार शैलेंद्र; अब कहाँ दूसरे के दुख से दुखी होने वाले; पतझर में टूटी पत्तियाँ; कारतूस' },
  { id: 'chap-c10-hin-07', subjectId: 'subj-hindi', name: 'Course B — संचयन भाग-2 (3 Ch.)', order: 7, cohorts: C10, classChapterLabel: 'Course B', branch: 'Sanchayan', topicsSummary: 'हरिहर काका; सपनों के-से दिन; टोपी शुक्ला' },
  { id: 'chap-c10-hin-08', subjectId: 'subj-hindi', name: 'Course B — व्याकरण (16M) व लेखन (20M)', order: 8, cohorts: C10, classChapterLabel: 'Course B', branch: 'Vyakaran', topicsSummary: 'पदबंध, वाक्य रूपांतरण, समास, मुहावरे; अनुच्छेद, औपचारिक पत्र, सूचना, विज्ञापन, ई-मेल/लघुकथा' },
]);

// =============================================================================
// 3. CBSE CLASS 11 BOARD COMPLETE SYLLABUS (2026–27 RATIONALIZED NCERT)
// =============================================================================
const C11B = ['class-11-board'];

export const CBSE_CLASS_11_BOARD_CHAPTERS: ChapterRecord[] = makeChapters([
  // Physics (14 Chapters)
  { id: 'chap-c11b-phy-01', subjectId: 'subj-physics', name: 'Units and Measurements', order: 1, cohorts: C11B, branch: 'Part 1' },
  { id: 'chap-c11b-phy-02', subjectId: 'subj-physics', name: 'Motion in a Straight Line', order: 2, cohorts: C11B, branch: 'Part 1' },
  { id: 'chap-c11b-phy-03', subjectId: 'subj-physics', name: 'Motion in a Plane', order: 3, cohorts: C11B, branch: 'Part 1' },
  { id: 'chap-c11b-phy-04', subjectId: 'subj-physics', name: 'Laws of Motion', order: 4, cohorts: C11B, branch: 'Part 1' },
  { id: 'chap-c11b-phy-05', subjectId: 'subj-physics', name: 'Work, Energy and Power', order: 5, cohorts: C11B, branch: 'Part 1' },
  { id: 'chap-c11b-phy-06', subjectId: 'subj-physics', name: 'System of Particles and Rotational Motion', order: 6, cohorts: C11B, branch: 'Part 1' },
  { id: 'chap-c11b-phy-07', subjectId: 'subj-physics', name: 'Gravitation', order: 7, cohorts: C11B, branch: 'Part 1' },
  { id: 'chap-c11b-phy-08', subjectId: 'subj-physics', name: 'Mechanical Properties of Solids', order: 8, cohorts: C11B, branch: 'Part 2' },
  { id: 'chap-c11b-phy-09', subjectId: 'subj-physics', name: 'Mechanical Properties of Fluids', order: 9, cohorts: C11B, branch: 'Part 2' },
  { id: 'chap-c11b-phy-10', subjectId: 'subj-physics', name: 'Thermal Properties of Matter', order: 10, cohorts: C11B, branch: 'Part 2' },
  { id: 'chap-c11b-phy-11', subjectId: 'subj-physics', name: 'Thermodynamics', order: 11, cohorts: C11B, branch: 'Part 2' },
  { id: 'chap-c11b-phy-12', subjectId: 'subj-physics', name: 'Kinetic Theory', order: 12, cohorts: C11B, branch: 'Part 2' },
  { id: 'chap-c11b-phy-13', subjectId: 'subj-physics', name: 'Oscillations', order: 13, cohorts: C11B, branch: 'Part 2' },
  { id: 'chap-c11b-phy-14', subjectId: 'subj-physics', name: 'Waves', order: 14, cohorts: C11B, branch: 'Part 2' },

  // Chemistry (9 Units)
  { id: 'chap-c11b-chem-01', subjectId: 'subj-chemistry', name: 'Some Basic Concepts of Chemistry', order: 1, cohorts: C11B, classChapterLabel: 'Unit 1', branch: 'Part 1' },
  { id: 'chap-c11b-chem-02', subjectId: 'subj-chemistry', name: 'Structure of Atom', order: 2, cohorts: C11B, classChapterLabel: 'Unit 2', branch: 'Part 1' },
  { id: 'chap-c11b-chem-03', subjectId: 'subj-chemistry', name: 'Classification of Elements and Periodicity in Properties', order: 3, cohorts: C11B, classChapterLabel: 'Unit 3', branch: 'Part 1' },
  { id: 'chap-c11b-chem-04', subjectId: 'subj-chemistry', name: 'Chemical Bonding and Molecular Structure', order: 4, cohorts: C11B, classChapterLabel: 'Unit 4', branch: 'Part 1' },
  { id: 'chap-c11b-chem-05', subjectId: 'subj-chemistry', name: 'Thermodynamics', order: 5, cohorts: C11B, classChapterLabel: 'Unit 5', branch: 'Part 1' },
  { id: 'chap-c11b-chem-06', subjectId: 'subj-chemistry', name: 'Equilibrium', order: 6, cohorts: C11B, classChapterLabel: 'Unit 6', branch: 'Part 1' },
  { id: 'chap-c11b-chem-07', subjectId: 'subj-chemistry', name: 'Redox Reactions', order: 7, cohorts: C11B, classChapterLabel: 'Unit 7', branch: 'Part 2' },
  { id: 'chap-c11b-chem-08', subjectId: 'subj-chemistry', name: 'Organic Chemistry – Some Basic Principles and Techniques', order: 8, cohorts: C11B, classChapterLabel: 'Unit 8', branch: 'Part 2' },
  { id: 'chap-c11b-chem-09', subjectId: 'subj-chemistry', name: 'Hydrocarbons', order: 9, cohorts: C11B, classChapterLabel: 'Unit 9', branch: 'Part 2' },

  // Mathematics (14 Chapters)
  { id: 'chap-c11b-math-01', subjectId: 'subj-mathematics', name: 'Sets', order: 1, cohorts: C11B },
  { id: 'chap-c11b-math-02', subjectId: 'subj-mathematics', name: 'Relations and Functions', order: 2, cohorts: C11B },
  { id: 'chap-c11b-math-03', subjectId: 'subj-mathematics', name: 'Trigonometric Functions', order: 3, cohorts: C11B },
  { id: 'chap-c11b-math-04', subjectId: 'subj-mathematics', name: 'Complex Numbers and Quadratic Equations', order: 4, cohorts: C11B },
  { id: 'chap-c11b-math-05', subjectId: 'subj-mathematics', name: 'Linear Inequalities', order: 5, cohorts: C11B },
  { id: 'chap-c11b-math-06', subjectId: 'subj-mathematics', name: 'Permutations and Combinations', order: 6, cohorts: C11B },
  { id: 'chap-c11b-math-07', subjectId: 'subj-mathematics', name: 'Binomial Theorem', order: 7, cohorts: C11B },
  { id: 'chap-c11b-math-08', subjectId: 'subj-mathematics', name: 'Sequences and Series', order: 8, cohorts: C11B },
  { id: 'chap-c11b-math-09', subjectId: 'subj-mathematics', name: 'Straight Lines', order: 9, cohorts: C11B },
  { id: 'chap-c11b-math-10', subjectId: 'subj-mathematics', name: 'Conic Sections', order: 10, cohorts: C11B },
  { id: 'chap-c11b-math-11', subjectId: 'subj-mathematics', name: 'Introduction to Three Dimensional Geometry', order: 11, cohorts: C11B },
  { id: 'chap-c11b-math-12', subjectId: 'subj-mathematics', name: 'Limits and Derivatives', order: 12, cohorts: C11B },
  { id: 'chap-c11b-math-13', subjectId: 'subj-mathematics', name: 'Statistics', order: 13, cohorts: C11B },
  { id: 'chap-c11b-math-14', subjectId: 'subj-mathematics', name: 'Probability', order: 14, cohorts: C11B },

  // Biology (19 Chapters)
  { id: 'chap-c11b-bio-01', subjectId: 'subj-biology', name: 'The Living World', order: 1, cohorts: C11B },
  { id: 'chap-c11b-bio-02', subjectId: 'subj-biology', name: 'Biological Classification', order: 2, cohorts: C11B },
  { id: 'chap-c11b-bio-03', subjectId: 'subj-biology', name: 'Plant Kingdom', order: 3, cohorts: C11B },
  { id: 'chap-c11b-bio-04', subjectId: 'subj-biology', name: 'Animal Kingdom', order: 4, cohorts: C11B },
  { id: 'chap-c11b-bio-05', subjectId: 'subj-biology', name: 'Morphology of Flowering Plants', order: 5, cohorts: C11B },
  { id: 'chap-c11b-bio-06', subjectId: 'subj-biology', name: 'Anatomy of Flowering Plants', order: 6, cohorts: C11B },
  { id: 'chap-c11b-bio-07', subjectId: 'subj-biology', name: 'Structural Organisation in Animals', order: 7, cohorts: C11B },
  { id: 'chap-c11b-bio-08', subjectId: 'subj-biology', name: 'Cell: The Unit of Life', order: 8, cohorts: C11B },
  { id: 'chap-c11b-bio-09', subjectId: 'subj-biology', name: 'Biomolecules', order: 9, cohorts: C11B },
  { id: 'chap-c11b-bio-10', subjectId: 'subj-biology', name: 'Cell Cycle and Cell Division', order: 10, cohorts: C11B },
  { id: 'chap-c11b-bio-11', subjectId: 'subj-biology', name: 'Photosynthesis in Higher Plants', order: 11, cohorts: C11B },
  { id: 'chap-c11b-bio-12', subjectId: 'subj-biology', name: 'Respiration in Plants', order: 12, cohorts: C11B },
  { id: 'chap-c11b-bio-13', subjectId: 'subj-biology', name: 'Plant Growth and Development', order: 13, cohorts: C11B },
  { id: 'chap-c11b-bio-14', subjectId: 'subj-biology', name: 'Breathing and Exchange of Gases', order: 14, cohorts: C11B },
  { id: 'chap-c11b-bio-15', subjectId: 'subj-biology', name: 'Body Fluids and Circulation', order: 15, cohorts: C11B },
  { id: 'chap-c11b-bio-16', subjectId: 'subj-biology', name: 'Excretory Products and their Elimination', order: 16, cohorts: C11B },
  { id: 'chap-c11b-bio-17', subjectId: 'subj-biology', name: 'Locomotion and Movement', order: 17, cohorts: C11B },
  { id: 'chap-c11b-bio-18', subjectId: 'subj-biology', name: 'Neural Control and Coordination', order: 18, cohorts: C11B },
  { id: 'chap-c11b-bio-19', subjectId: 'subj-biology', name: 'Chemical Coordination and Integration', order: 19, cohorts: C11B },

  // English Core (301)
  { id: 'chap-c11b-eng-01', subjectId: 'subj-english', name: 'Hornbill — Prose (5 Exam Chapters)', order: 1, cohorts: C11B, classChapterLabel: 'Hornbill', topicsSummary: 'The Portrait of a Lady; We\'re Not Afraid to Die...; Discovering Tut; The Adventure; Silk Road' },
  { id: 'chap-c11b-eng-02', subjectId: 'subj-english', name: 'Hornbill — Poems (5 Poems)', order: 2, cohorts: C11B, classChapterLabel: 'Hornbill', topicsSummary: 'A Photograph; The Laburnum Top; The Voice of the Rain; Childhood; Father to Son' },
  { id: 'chap-c11b-eng-03', subjectId: 'subj-english', name: 'Snapshots — Supplementary (5 Chapters)', order: 3, cohorts: C11B, classChapterLabel: 'Snapshots', topicsSummary: 'The Summer of the Beautiful White Horse; The Address; Mother\'s Day; Birth; The Tale of Melon City' },
  { id: 'chap-c11b-eng-04', subjectId: 'subj-english', name: 'Reading, Grammar & Creative Writing', order: 4, cohorts: C11B, classChapterLabel: 'Skills', topicsSummary: 'Unseen Passages + Note Making (26M); Tenses, Clauses, Transformation (7M); Advertisement, Poster, Speech, Debate (16M)' },

  // Hindi (Core 302 & Elective 002)
  { id: 'chap-c11b-hin-01', subjectId: 'subj-hindi', name: 'Hindi Core (302) — आरोह भाग-1 (गद्य — 8 Ch.)', order: 1, cohorts: C11B, classChapterLabel: 'Core 302', topicsSummary: 'नमक का दारोगा; मियाँ नसीरुद्दीन; अपू के साथ ढाई साल; विदाई-संभाषण; गलता लोहा; रजनी; जामुन का पेड़; भारत माता' },
  { id: 'chap-c11b-hin-02', subjectId: 'subj-hindi', name: 'Hindi Core (302) — आरोह भाग-1 (काव्य — 8 Ch.)', order: 2, cohorts: C11B, classChapterLabel: 'Core 302', topicsSummary: 'कबीर; मीरा; घर की याद; चंपा काले-काले अच्छर नहीं चीन्हती; गज़ल; हे भूख! मत मचल; सबसे खतरनाक; आओ, मिलकर बचाएँ' },
  { id: 'chap-c11b-hin-03', subjectId: 'subj-hindi', name: 'Hindi Core (302) — वितान भाग-1 (4 Ch.)', order: 3, cohorts: C11B, classChapterLabel: 'Core 302', topicsSummary: 'लता मंगेशकर; राजस्थान की रजत बूँदें; आलो-आँधारि; भारतीय कलाएँ' },
  { id: 'chap-c11b-hin-04', subjectId: 'subj-hindi', name: 'Hindi Elective (002) — अंतरा भाग-1 (गद्य — 8 Ch.)', order: 4, cohorts: C11B, classChapterLabel: 'Elective 002', topicsSummary: 'ईदगाह; दोपहर का भोजन; टार्च बेचनेवाले; गूँगे; ज्योतिबा फुले; खानाबदोश; उसकी माँ; भारतवर्ष की उन्नति कैसे हो सकती है?' },
  { id: 'chap-c11b-hin-05', subjectId: 'subj-hindi', name: 'Hindi Elective (002) — अंतरा भाग-1 (काव्य — 8 Ch.)', order: 5, cohorts: C11B, classChapterLabel: 'Elective 002', topicsSummary: 'कबीर; सूरदास; देव; संध्या के बाद; जाग तुझको दूर जाना; बादल को घिरते देखा है; हस्तक्षेप; घर में वापसी' },
  { id: 'chap-c11b-hin-06', subjectId: 'subj-hindi', name: 'Hindi Elective (002) — अंतराल भाग-1 (2 Ch.)', order: 6, cohorts: C11B, classChapterLabel: 'Elective 002', topicsSummary: 'हुसैन की कहानी अपनी ज़बानी; आवारा मसीहा (दिशाहारा)' },
  { id: 'chap-c11b-hin-07', subjectId: 'subj-hindi', name: 'Common Hindi — अभिव्यक्ति और माध्यम (7 Ch.)', order: 7, cohorts: C11B, classChapterLabel: 'Common', topicsSummary: 'जनसंचार माध्यम; पत्रकारिता; डायरी लिखने की कला; कथा-पटकथा; कार्यालयी लेखन; स्ववृत्त लेखन; कोश — एक परिचय' },
]);

// =============================================================================
// 4. CBSE CLASS 12 BOARD COMPLETE SYLLABUS (2026–27 RATIONALIZED NCERT)
// =============================================================================
const C12B = ['class-12-board'];

export const CBSE_CLASS_12_BOARD_CHAPTERS: ChapterRecord[] = makeChapters([
  // Physics (14 Chapters)
  { id: 'chap-c12b-phy-01', subjectId: 'subj-physics', name: 'Electric Charges and Fields', order: 1, cohorts: C12B, branch: 'Part I' },
  { id: 'chap-c12b-phy-02', subjectId: 'subj-physics', name: 'Electrostatic Potential and Capacitance', order: 2, cohorts: C12B, branch: 'Part I' },
  { id: 'chap-c12b-phy-03', subjectId: 'subj-physics', name: 'Current Electricity', order: 3, cohorts: C12B, branch: 'Part I' },
  { id: 'chap-c12b-phy-04', subjectId: 'subj-physics', name: 'Moving Charges and Magnetism', order: 4, cohorts: C12B, branch: 'Part I' },
  { id: 'chap-c12b-phy-05', subjectId: 'subj-physics', name: 'Magnetism and Matter', order: 5, cohorts: C12B, branch: 'Part I' },
  { id: 'chap-c12b-phy-06', subjectId: 'subj-physics', name: 'Electromagnetic Induction', order: 6, cohorts: C12B, branch: 'Part I' },
  { id: 'chap-c12b-phy-07', subjectId: 'subj-physics', name: 'Alternating Current', order: 7, cohorts: C12B, branch: 'Part I' },
  { id: 'chap-c12b-phy-08', subjectId: 'subj-physics', name: 'Electromagnetic Waves', order: 8, cohorts: C12B, branch: 'Part I' },
  { id: 'chap-c12b-phy-09', subjectId: 'subj-physics', name: 'Ray Optics and Optical Instruments', order: 9, cohorts: C12B, branch: 'Part II' },
  { id: 'chap-c12b-phy-10', subjectId: 'subj-physics', name: 'Wave Optics', order: 10, cohorts: C12B, branch: 'Part II' },
  { id: 'chap-c12b-phy-11', subjectId: 'subj-physics', name: 'Dual Nature of Radiation and Matter', order: 11, cohorts: C12B, branch: 'Part II' },
  { id: 'chap-c12b-phy-12', subjectId: 'subj-physics', name: 'Atoms', order: 12, cohorts: C12B, branch: 'Part II' },
  { id: 'chap-c12b-phy-13', subjectId: 'subj-physics', name: 'Nuclei', order: 13, cohorts: C12B, branch: 'Part II' },
  { id: 'chap-c12b-phy-14', subjectId: 'subj-physics', name: 'Semiconductor Electronics: Materials, Devices and Simple Circuits', order: 14, cohorts: C12B, branch: 'Part II' },

  // Chemistry (10 Units)
  { id: 'chap-c12b-chem-01', subjectId: 'subj-chemistry', name: 'Solutions', order: 1, cohorts: C12B, classChapterLabel: 'Unit 1', branch: 'Part I', weightageMarks: 7 },
  { id: 'chap-c12b-chem-02', subjectId: 'subj-chemistry', name: 'Electrochemistry', order: 2, cohorts: C12B, classChapterLabel: 'Unit 2', branch: 'Part I', weightageMarks: 9 },
  { id: 'chap-c12b-chem-03', subjectId: 'subj-chemistry', name: 'Chemical Kinetics', order: 3, cohorts: C12B, classChapterLabel: 'Unit 3', branch: 'Part I', weightageMarks: 7 },
  { id: 'chap-c12b-chem-04', subjectId: 'subj-chemistry', name: 'The d- and f-Block Elements', order: 4, cohorts: C12B, classChapterLabel: 'Unit 4', branch: 'Part I', weightageMarks: 7 },
  { id: 'chap-c12b-chem-05', subjectId: 'subj-chemistry', name: 'Coordination Compounds', order: 5, cohorts: C12B, classChapterLabel: 'Unit 5', branch: 'Part I', weightageMarks: 7 },
  { id: 'chap-c12b-chem-06', subjectId: 'subj-chemistry', name: 'Haloalkanes and Haloarenes', order: 6, cohorts: C12B, classChapterLabel: 'Unit 6', branch: 'Part II', weightageMarks: 6 },
  { id: 'chap-c12b-chem-07', subjectId: 'subj-chemistry', name: 'Alcohols, Phenols and Ethers', order: 7, cohorts: C12B, classChapterLabel: 'Unit 7', branch: 'Part II', weightageMarks: 6 },
  { id: 'chap-c12b-chem-08', subjectId: 'subj-chemistry', name: 'Aldehydes, Ketones and Carboxylic Acids', order: 8, cohorts: C12B, classChapterLabel: 'Unit 8', branch: 'Part II', weightageMarks: 8 },
  { id: 'chap-c12b-chem-09', subjectId: 'subj-chemistry', name: 'Amines', order: 9, cohorts: C12B, classChapterLabel: 'Unit 9', branch: 'Part II', weightageMarks: 6 },
  { id: 'chap-c12b-chem-10', subjectId: 'subj-chemistry', name: 'Biomolecules', order: 10, cohorts: C12B, classChapterLabel: 'Unit 10', branch: 'Part II', weightageMarks: 7 },

  // Mathematics (13 Chapters)
  { id: 'chap-c12b-math-01', subjectId: 'subj-mathematics', name: 'Relations and Functions', order: 1, cohorts: C12B, branch: 'Part I' },
  { id: 'chap-c12b-math-02', subjectId: 'subj-mathematics', name: 'Inverse Trigonometric Functions', order: 2, cohorts: C12B, branch: 'Part I' },
  { id: 'chap-c12b-math-03', subjectId: 'subj-mathematics', name: 'Matrices', order: 3, cohorts: C12B, branch: 'Part I' },
  { id: 'chap-c12b-math-04', subjectId: 'subj-mathematics', name: 'Determinants', order: 4, cohorts: C12B, branch: 'Part I' },
  { id: 'chap-c12b-math-05', subjectId: 'subj-mathematics', name: 'Continuity and Differentiability', order: 5, cohorts: C12B, branch: 'Part I' },
  { id: 'chap-c12b-math-06', subjectId: 'subj-mathematics', name: 'Application of Derivatives', order: 6, cohorts: C12B, branch: 'Part I' },
  { id: 'chap-c12b-math-07', subjectId: 'subj-mathematics', name: 'Integrals', order: 7, cohorts: C12B, branch: 'Part II' },
  { id: 'chap-c12b-math-08', subjectId: 'subj-mathematics', name: 'Application of Integrals', order: 8, cohorts: C12B, branch: 'Part II' },
  { id: 'chap-c12b-math-09', subjectId: 'subj-mathematics', name: 'Differential Equations', order: 9, cohorts: C12B, branch: 'Part II' },
  { id: 'chap-c12b-math-10', subjectId: 'subj-mathematics', name: 'Vector Algebra', order: 10, cohorts: C12B, branch: 'Part II' },
  { id: 'chap-c12b-math-11', subjectId: 'subj-mathematics', name: 'Three Dimensional Geometry', order: 11, cohorts: C12B, branch: 'Part II' },
  { id: 'chap-c12b-math-12', subjectId: 'subj-mathematics', name: 'Linear Programming', order: 12, cohorts: C12B, branch: 'Part II' },
  { id: 'chap-c12b-math-13', subjectId: 'subj-mathematics', name: 'Probability', order: 13, cohorts: C12B, branch: 'Part II' },

  // Biology (13 Chapters)
  { id: 'chap-c12b-bio-01', subjectId: 'subj-biology', name: 'Sexual Reproduction in Flowering Plants', order: 1, cohorts: C12B },
  { id: 'chap-c12b-bio-02', subjectId: 'subj-biology', name: 'Human Reproduction', order: 2, cohorts: C12B },
  { id: 'chap-c12b-bio-03', subjectId: 'subj-biology', name: 'Reproductive Health', order: 3, cohorts: C12B },
  { id: 'chap-c12b-bio-04', subjectId: 'subj-biology', name: 'Principles of Inheritance and Variation', order: 4, cohorts: C12B },
  { id: 'chap-c12b-bio-05', subjectId: 'subj-biology', name: 'Molecular Basis of Inheritance', order: 5, cohorts: C12B },
  { id: 'chap-c12b-bio-06', subjectId: 'subj-biology', name: 'Evolution', order: 6, cohorts: C12B },
  { id: 'chap-c12b-bio-07', subjectId: 'subj-biology', name: 'Human Health and Disease', order: 7, cohorts: C12B },
  { id: 'chap-c12b-bio-08', subjectId: 'subj-biology', name: 'Microbes in Human Welfare', order: 8, cohorts: C12B },
  { id: 'chap-c12b-bio-09', subjectId: 'subj-biology', name: 'Biotechnology: Principles and Processes', order: 9, cohorts: C12B },
  { id: 'chap-c12b-bio-10', subjectId: 'subj-biology', name: 'Biotechnology and its Applications', order: 10, cohorts: C12B },
  { id: 'chap-c12b-bio-11', subjectId: 'subj-biology', name: 'Organisms and Populations', order: 11, cohorts: C12B },
  { id: 'chap-c12b-bio-12', subjectId: 'subj-biology', name: 'Ecosystem', order: 12, cohorts: C12B },
  { id: 'chap-c12b-bio-13', subjectId: 'subj-biology', name: 'Biodiversity and Conservation', order: 13, cohorts: C12B },

  // English Core (301)
  { id: 'chap-c12b-eng-01', subjectId: 'subj-english', name: 'Flamingo — Prose (8 Chapters)', order: 1, cohorts: C12B, classChapterLabel: 'Flamingo', topicsSummary: 'The Last Lesson; Lost Spring; Deep Water; The Rattrap; Indigo; Poets and Pancakes; The Interview; Going Places' },
  { id: 'chap-c12b-eng-02', subjectId: 'subj-english', name: 'Flamingo — Poems (5 Poems)', order: 2, cohorts: C12B, classChapterLabel: 'Flamingo', topicsSummary: 'My Mother at Sixty-Six; Keeping Quiet; A Thing of Beauty; A Roadside Stand; Aunt Jennifer\'s Tigers' },
  { id: 'chap-c12b-eng-03', subjectId: 'subj-english', name: 'Vistas — Supplementary (6 Chapters)', order: 3, cohorts: C12B, classChapterLabel: 'Vistas', topicsSummary: 'The Third Level; The Tiger King; Journey to the End of the Earth; The Enemy; On the Face of It; Memories of Childhood' },
  { id: 'chap-c12b-eng-04', subjectId: 'subj-english', name: 'Creative Writing (18M) & Reading (22M)', order: 4, cohorts: C12B, classChapterLabel: 'Skills', topicsSummary: 'Notice Writing (4M), Invitation & Reply (4M), Job Application / Letter to Editor (5M), Article / Report Writing (5M)' },

  // Hindi (Core 302 & Elective 002)
  { id: 'chap-c12b-hin-01', subjectId: 'subj-hindi', name: 'Hindi Core (302) — आरोह भाग-2 (काव्य — 9 Ch.)', order: 1, cohorts: C12B, classChapterLabel: 'Core 302', topicsSummary: 'आत्मपरिचय/एक गीत; पतंग; कविता के बहाने; कैमरे में बंद अपाहिज; उषा; बादल राग; कवितावली/लक्ष्मण-मूर्च्छा; रुबाइयाँ; छोटा मेरा खेत' },
  { id: 'chap-c12b-hin-02', subjectId: 'subj-hindi', name: 'Hindi Core (302) — आरोह भाग-2 (गद्य — 6 Ch.)', order: 2, cohorts: C12B, classChapterLabel: 'Core 302', topicsSummary: 'भक्तिन; बाज़ार दर्शन; काले मेघा पानी दे; पहलवान की ढोलक; शिरीष के फूल; श्रम विभाजन और जाति-प्रथा' },
  { id: 'chap-c12b-hin-03', subjectId: 'subj-hindi', name: 'Hindi Core (302) — वितान भाग-2 (3 Ch.)', order: 3, cohorts: C12B, classChapterLabel: 'Core 302', topicsSummary: 'सिल्वर वैडिंग; जूझ; अतीत में दबे पाँव' },
  { id: 'chap-c12b-hin-04', subjectId: 'subj-hindi', name: 'Hindi Elective (002) — अंतरा भाग-2 (काव्य — 9 Ch.)', order: 4, cohorts: C12B, classChapterLabel: 'Elective 002', topicsSummary: 'देवसेना/कार्नेलिया का गीत; सरोज स्मृति; यह दीप अकेला; बनारस/दिशा; वसंत आया/तोड़ो; भरत-राम का प्रेम; बारहमासा; पद; कवित्त' },
  { id: 'chap-c12b-hin-05', subjectId: 'subj-hindi', name: 'Hindi Elective (002) — अंतरा भाग-2 (गद्य — 8 Ch.)', order: 5, cohorts: C12B, classChapterLabel: 'Elective 002', topicsSummary: 'प्रेमघन की छाया-स्मृति; सुमिरिनी के मनके; संवदिया; गांधी, नेहरू और यास्सेर अराफ़ात; शेर/पहचान/चार हाथ/साझा; जहाँ कोई वापसी नहीं; दूसरा देवदास; कुटज' },
  { id: 'chap-c12b-hin-06', subjectId: 'subj-hindi', name: 'Hindi Elective (002) — अंतराल भाग-2 (3 Ch.)', order: 6, cohorts: C12B, classChapterLabel: 'Elective 002', topicsSummary: 'सूरदास की झोंपड़ी; बिस्कोहर की माटी; अपना मालवा — खाऊ-उजाड़ू सभ्यता में' },
  { id: 'chap-c12b-hin-07', subjectId: 'subj-hindi', name: 'Common Hindi — अभिव्यक्ति और माध्यम (22M)', order: 7, cohorts: C12B, classChapterLabel: 'Common', topicsSummary: 'विभिन्न माध्यमों के लिए लेखन; पत्रकारीय लेखन; विशेष लेखन; अप्रत्याशित विषय; कहानी का नाट्य रूपांतरण; रेडियो नाटक; कविता/नाटक/कहानी लेखन' },
]);

// =============================================================================
// 5. NEET UG 2026–27 MASTER SYLLABUS — 80-CHAPTER UNIFIED NMC/NTA SEQUENCE
//    Class 11 NEET: 42 Chapters (Physics 13, Chemistry 12, Biology 17)
//    Class 12 NEET: 38 Chapters (Physics 14, Chemistry 12, Biology 12)
//    NEET Droppers: 80 Chapters (Physics 27, Chemistry 24, Biology 29)
// =============================================================================
const N11 = ['class-11-neet', 'neet-dropper'];
const N12 = ['class-12-neet', 'neet-dropper'];

export const NEET_2026_27_80_CHAPTERS: ChapterRecord[] = makeChapters([
  // Physics P01–P13 (Class 11 NEET)
  { id: 'chap-neet27-p01', subjectId: 'subj-physics', name: 'Units, Dimensions & Errors', order: 1, cohorts: N11, classChapterLabel: 'P01', classLabel: '11th', branch: 'NMC Unit 1 & 20', syllabusNumber: 1 },
  { id: 'chap-neet27-p02', subjectId: 'subj-physics', name: 'Vectors & Kinematics (1D & 2D)', order: 2, cohorts: N11, classChapterLabel: 'P02', classLabel: '11th', branch: 'NMC Unit 2', syllabusNumber: 2 },
  { id: 'chap-neet27-p03', subjectId: 'subj-physics', name: 'Laws of Motion & Friction', order: 3, cohorts: N11, classChapterLabel: 'P03', classLabel: '11th', branch: 'NMC Unit 3', syllabusNumber: 3 },
  { id: 'chap-neet27-p04', subjectId: 'subj-physics', name: 'Work, Energy & Power', order: 4, cohorts: N11, classChapterLabel: 'P04', classLabel: '11th', branch: 'NMC Unit 4', syllabusNumber: 4 },
  { id: 'chap-neet27-p05', subjectId: 'subj-physics', name: 'Centre of Mass & Collisions', order: 5, cohorts: N11, classChapterLabel: 'P05', classLabel: '11th', branch: 'NMC Unit 4 & 5', syllabusNumber: 5 },
  { id: 'chap-neet27-p06', subjectId: 'subj-physics', name: 'Rotational Motion (RBD)', order: 6, cohorts: N11, classChapterLabel: 'P06', classLabel: '11th', branch: 'NMC Unit 5 & 20', syllabusNumber: 6 },
  { id: 'chap-neet27-p07', subjectId: 'subj-physics', name: 'Gravitation', order: 7, cohorts: N11, classChapterLabel: 'P07', classLabel: '11th', branch: 'NMC Unit 6', syllabusNumber: 7 },
  { id: 'chap-neet27-p08', subjectId: 'subj-physics', name: 'Mechanical Properties of Solids', order: 8, cohorts: N11, classChapterLabel: 'P08', classLabel: '11th', branch: 'NMC Unit 7 & 20', syllabusNumber: 8 },
  { id: 'chap-neet27-p09', subjectId: 'subj-physics', name: 'Fluid Mechanics', order: 9, cohorts: N11, classChapterLabel: 'P09', classLabel: '11th', branch: 'NMC Unit 7 & 20', syllabusNumber: 9 },
  { id: 'chap-neet27-p10', subjectId: 'subj-physics', name: 'Thermal Properties & Heat Transfer', order: 10, cohorts: N11, classChapterLabel: 'P10', classLabel: '11th', branch: 'NMC Unit 7 & 20', syllabusNumber: 10 },
  { id: 'chap-neet27-p11', subjectId: 'subj-physics', name: 'KTG & Thermodynamics', order: 11, cohorts: N11, classChapterLabel: 'P11', classLabel: '11th', branch: 'NMC Unit 8 & 9', syllabusNumber: 11 },
  { id: 'chap-neet27-p12', subjectId: 'subj-physics', name: 'Simple Harmonic Motion (SHM)', order: 12, cohorts: N11, classChapterLabel: 'P12', classLabel: '11th', branch: 'NMC Unit 10 & 20', syllabusNumber: 12 },
  { id: 'chap-neet27-p13', subjectId: 'subj-physics', name: 'Waves & Sound', order: 13, cohorts: N11, classChapterLabel: 'P13', classLabel: '11th', branch: 'NMC Unit 10 & 20', syllabusNumber: 13 },

  // Physics P14–P27 (Class 12 NEET)
  { id: 'chap-neet27-p14', subjectId: 'subj-physics', name: 'Electric Charges and Fields', order: 14, cohorts: N12, classChapterLabel: 'P14', classLabel: '12th', branch: 'NMC Unit 11', syllabusNumber: 14 },
  { id: 'chap-neet27-p15', subjectId: 'subj-physics', name: 'Electrostatic Potential and Capacitance', order: 15, cohorts: N12, classChapterLabel: 'P15', classLabel: '12th', branch: 'NMC Unit 11', syllabusNumber: 15 },
  { id: 'chap-neet27-p16', subjectId: 'subj-physics', name: 'Current Electricity', order: 16, cohorts: N12, classChapterLabel: 'P16', classLabel: '12th', branch: 'NMC Unit 12 & 20', syllabusNumber: 16 },
  { id: 'chap-neet27-p17', subjectId: 'subj-physics', name: 'Moving Charges and Magnetism', order: 17, cohorts: N12, classChapterLabel: 'P17', classLabel: '12th', branch: 'NMC Unit 13', syllabusNumber: 17 },
  { id: 'chap-neet27-p18', subjectId: 'subj-physics', name: 'Magnetism and Matter', order: 18, cohorts: N12, classChapterLabel: 'P18', classLabel: '12th', branch: 'NMC Unit 13', syllabusNumber: 18 },
  { id: 'chap-neet27-p19', subjectId: 'subj-physics', name: 'Electromagnetic Induction', order: 19, cohorts: N12, classChapterLabel: 'P19', classLabel: '12th', branch: 'NMC Unit 14', syllabusNumber: 19 },
  { id: 'chap-neet27-p20', subjectId: 'subj-physics', name: 'Alternating Current', order: 20, cohorts: N12, classChapterLabel: 'P20', classLabel: '12th', branch: 'NMC Unit 14', syllabusNumber: 20 },
  { id: 'chap-neet27-p21', subjectId: 'subj-physics', name: 'Electromagnetic Waves', order: 21, cohorts: N12, classChapterLabel: 'P21', classLabel: '12th', branch: 'NMC Unit 15', syllabusNumber: 21 },
  { id: 'chap-neet27-p22', subjectId: 'subj-physics', name: 'Ray Optics and Optical Instruments', order: 22, cohorts: N12, classChapterLabel: 'P22', classLabel: '12th', branch: 'NMC Unit 16 & 20', syllabusNumber: 22 },
  { id: 'chap-neet27-p23', subjectId: 'subj-physics', name: 'Wave Optics', order: 23, cohorts: N12, classChapterLabel: 'P23', classLabel: '12th', branch: 'NMC Unit 16', syllabusNumber: 23 },
  { id: 'chap-neet27-p24', subjectId: 'subj-physics', name: 'Dual Nature of Radiation and Matter', order: 24, cohorts: N12, classChapterLabel: 'P24', classLabel: '12th', branch: 'NMC Unit 17', syllabusNumber: 24 },
  { id: 'chap-neet27-p25', subjectId: 'subj-physics', name: 'Atoms', order: 25, cohorts: N12, classChapterLabel: 'P25', classLabel: '12th', branch: 'NMC Unit 18', syllabusNumber: 25 },
  { id: 'chap-neet27-p26', subjectId: 'subj-physics', name: 'Nuclei', order: 26, cohorts: N12, classChapterLabel: 'P26', classLabel: '12th', branch: 'NMC Unit 18', syllabusNumber: 26 },
  { id: 'chap-neet27-p27', subjectId: 'subj-physics', name: 'Semiconductor Electronics & Experimental Skills', order: 27, cohorts: N12, classChapterLabel: 'P27', classLabel: '12th', branch: 'NMC Unit 19 & 20', syllabusNumber: 27 },

  // Chemistry C01–C12 (Class 11 NEET)
  { id: 'chap-neet27-c01', subjectId: 'subj-chemistry', name: 'Some Basic Concepts of Chemistry (Mole Concept)', order: 1, cohorts: N11, classChapterLabel: 'C01', classLabel: '11th', branch: 'Physical · Unit 1', syllabusNumber: 28 },
  { id: 'chap-neet27-c02', subjectId: 'subj-chemistry', name: 'Structure of Atom', order: 2, cohorts: N11, classChapterLabel: 'C02', classLabel: '11th', branch: 'Physical · Unit 2', syllabusNumber: 29 },
  { id: 'chap-neet27-c03', subjectId: 'subj-chemistry', name: 'Classification of Elements & Periodicity in Properties', order: 3, cohorts: N11, classChapterLabel: 'C03', classLabel: '11th', branch: 'Inorganic · Unit 9', syllabusNumber: 30 },
  { id: 'chap-neet27-c04', subjectId: 'subj-chemistry', name: 'Chemical Bonding & Molecular Structure', order: 4, cohorts: N11, classChapterLabel: 'C04', classLabel: '11th', branch: 'Physical/Inorg · Unit 3', syllabusNumber: 31 },
  { id: 'chap-neet27-c05', subjectId: 'subj-chemistry', name: 'Chemical Thermodynamics', order: 5, cohorts: N11, classChapterLabel: 'C05', classLabel: '11th', branch: 'Physical · Unit 4', syllabusNumber: 32 },
  { id: 'chap-neet27-c06', subjectId: 'subj-chemistry', name: 'Chemical Equilibrium', order: 6, cohorts: N11, classChapterLabel: 'C06', classLabel: '11th', branch: 'Physical · Unit 6A', syllabusNumber: 33 },
  { id: 'chap-neet27-c07', subjectId: 'subj-chemistry', name: 'Ionic Equilibrium', order: 7, cohorts: N11, classChapterLabel: 'C07', classLabel: '11th', branch: 'Physical · Unit 6B', syllabusNumber: 34 },
  { id: 'chap-neet27-c08', subjectId: 'subj-chemistry', name: 'Redox Reactions', order: 8, cohorts: N11, classChapterLabel: 'C08', classLabel: '11th', branch: 'Physical · Unit 7A', syllabusNumber: 35 },
  { id: 'chap-neet27-c09', subjectId: 'subj-chemistry', name: 'p-Block Elements (Groups 13 & 14: Trends & Anomalies)', order: 9, cohorts: N11, classChapterLabel: 'C09', classLabel: '11th', branch: 'Inorganic · Unit 10A', syllabusNumber: 36 },
  { id: 'chap-neet27-c10', subjectId: 'subj-chemistry', name: 'General Organic Chemistry (Basic Principles & Effects)', order: 10, cohorts: N11, classChapterLabel: 'C10', classLabel: '11th', branch: 'Organic · Unit 14', syllabusNumber: 37 },
  { id: 'chap-neet27-c11', subjectId: 'subj-chemistry', name: 'Purification & Characterisation of Organic Compounds', order: 11, cohorts: N11, classChapterLabel: 'C11', classLabel: '11th', branch: 'Organic · Unit 13', syllabusNumber: 38 },
  { id: 'chap-neet27-c12', subjectId: 'subj-chemistry', name: 'Hydrocarbons (Alkanes, Alkenes, Alkynes & Benzene)', order: 12, cohorts: N11, classChapterLabel: 'C12', classLabel: '11th', branch: 'Organic · Unit 15', syllabusNumber: 39 },

  // Chemistry C13–C24 (Class 12 NEET)
  { id: 'chap-neet27-c13', subjectId: 'subj-chemistry', name: 'Solutions', order: 13, cohorts: N12, classChapterLabel: 'C13', classLabel: '12th', branch: 'Physical · Unit 5', syllabusNumber: 40 },
  { id: 'chap-neet27-c14', subjectId: 'subj-chemistry', name: 'Electrochemistry', order: 14, cohorts: N12, classChapterLabel: 'C14', classLabel: '12th', branch: 'Physical · Unit 7B', syllabusNumber: 41 },
  { id: 'chap-neet27-c15', subjectId: 'subj-chemistry', name: 'Chemical Kinetics', order: 15, cohorts: N12, classChapterLabel: 'C15', classLabel: '12th', branch: 'Physical · Unit 8', syllabusNumber: 42 },
  { id: 'chap-neet27-c16', subjectId: 'subj-chemistry', name: 'p-Block Elements (Groups 15–18: Trends & Anomalies)', order: 16, cohorts: N12, classChapterLabel: 'C16', classLabel: '12th', branch: 'Inorganic · Unit 10B', syllabusNumber: 43 },
  { id: 'chap-neet27-c17', subjectId: 'subj-chemistry', name: 'd- and f-Block Elements', order: 17, cohorts: N12, classChapterLabel: 'C17', classLabel: '12th', branch: 'Inorganic · Unit 11', syllabusNumber: 44 },
  { id: 'chap-neet27-c18', subjectId: 'subj-chemistry', name: 'Coordination Compounds', order: 18, cohorts: N12, classChapterLabel: 'C18', classLabel: '12th', branch: 'Inorganic · Unit 12', syllabusNumber: 45 },
  { id: 'chap-neet27-c19', subjectId: 'subj-chemistry', name: 'Haloalkanes and Haloarenes', order: 19, cohorts: N12, classChapterLabel: 'C19', classLabel: '12th', branch: 'Organic · Unit 16', syllabusNumber: 46 },
  { id: 'chap-neet27-c20', subjectId: 'subj-chemistry', name: 'Alcohols, Phenols and Ethers', order: 20, cohorts: N12, classChapterLabel: 'C20', classLabel: '12th', branch: 'Organic · Unit 17A', syllabusNumber: 47 },
  { id: 'chap-neet27-c21', subjectId: 'subj-chemistry', name: 'Aldehydes, Ketones and Carboxylic Acids', order: 21, cohorts: N12, classChapterLabel: 'C21', classLabel: '12th', branch: 'Organic · Unit 17B', syllabusNumber: 48 },
  { id: 'chap-neet27-c22', subjectId: 'subj-chemistry', name: 'Amines & Diazonium Salts', order: 22, cohorts: N12, classChapterLabel: 'C22', classLabel: '12th', branch: 'Organic · Unit 18', syllabusNumber: 49 },
  { id: 'chap-neet27-c23', subjectId: 'subj-chemistry', name: 'Biomolecules', order: 23, cohorts: N12, classChapterLabel: 'C23', classLabel: '12th', branch: 'Organic · Unit 19', syllabusNumber: 50 },
  { id: 'chap-neet27-c24', subjectId: 'subj-chemistry', name: 'Principles Related to Practical Chemistry', order: 24, cohorts: N12, classChapterLabel: 'C24', classLabel: '12th', branch: 'Practical · Unit 20', syllabusNumber: 51 },

  // Biology B01–B17 (Class 11 NEET: 8 Botany + 9 Zoology)
  { id: 'chap-neet27-b01', subjectId: 'subj-biology', name: 'The Living World & Biological Classification', order: 1, cohorts: N11, classChapterLabel: 'B01', classLabel: '11th', branch: 'Botany', syllabusNumber: 52 },
  { id: 'chap-neet27-b02', subjectId: 'subj-biology', name: 'Plant Kingdom', order: 2, cohorts: N11, classChapterLabel: 'B02', classLabel: '11th', branch: 'Botany', syllabusNumber: 53 },
  { id: 'chap-neet27-b03', subjectId: 'subj-biology', name: 'Morphology of Flowering Plants', order: 3, cohorts: N11, classChapterLabel: 'B03', classLabel: '11th', branch: 'Botany', syllabusNumber: 54 },
  { id: 'chap-neet27-b04', subjectId: 'subj-biology', name: 'Anatomy of Flowering Plants', order: 4, cohorts: N11, classChapterLabel: 'B04', classLabel: '11th', branch: 'Botany', syllabusNumber: 55 },
  { id: 'chap-neet27-b05', subjectId: 'subj-biology', name: 'Cell: The Unit of Life & Cell Cycle / Cell Division', order: 5, cohorts: N11, classChapterLabel: 'B05', classLabel: '11th', branch: 'Botany', syllabusNumber: 56 },
  { id: 'chap-neet27-b06', subjectId: 'subj-biology', name: 'Photosynthesis in Higher Plants', order: 6, cohorts: N11, classChapterLabel: 'B06', classLabel: '11th', branch: 'Botany', syllabusNumber: 57 },
  { id: 'chap-neet27-b07', subjectId: 'subj-biology', name: 'Respiration in Plants', order: 7, cohorts: N11, classChapterLabel: 'B07', classLabel: '11th', branch: 'Botany', syllabusNumber: 58 },
  { id: 'chap-neet27-b08', subjectId: 'subj-biology', name: 'Plant Growth and Development', order: 8, cohorts: N11, classChapterLabel: 'B08', classLabel: '11th', branch: 'Botany', syllabusNumber: 59 },
  { id: 'chap-neet27-b09', subjectId: 'subj-biology', name: 'Animal Kingdom', order: 9, cohorts: N11, classChapterLabel: 'B09', classLabel: '11th', branch: 'Zoology', syllabusNumber: 60 },
  { id: 'chap-neet27-b10', subjectId: 'subj-biology', name: 'Structural Organisation in Animals (Tissues, Cockroach & Frog)', order: 10, cohorts: N11, classChapterLabel: 'B10', classLabel: '11th', branch: 'Zoology', syllabusNumber: 61 },
  { id: 'chap-neet27-b11', subjectId: 'subj-biology', name: 'Biomolecules', order: 11, cohorts: N11, classChapterLabel: 'B11', classLabel: '11th', branch: 'Zoology', syllabusNumber: 62 },
  { id: 'chap-neet27-b12', subjectId: 'subj-biology', name: 'Breathing and Exchange of Gases', order: 12, cohorts: N11, classChapterLabel: 'B12', classLabel: '11th', branch: 'Zoology', syllabusNumber: 63 },
  { id: 'chap-neet27-b13', subjectId: 'subj-biology', name: 'Body Fluids and Circulation', order: 13, cohorts: N11, classChapterLabel: 'B13', classLabel: '11th', branch: 'Zoology', syllabusNumber: 64 },
  { id: 'chap-neet27-b14', subjectId: 'subj-biology', name: 'Excretory Products and Their Elimination', order: 14, cohorts: N11, classChapterLabel: 'B14', classLabel: '11th', branch: 'Zoology', syllabusNumber: 65 },
  { id: 'chap-neet27-b15', subjectId: 'subj-biology', name: 'Locomotion and Movement', order: 15, cohorts: N11, classChapterLabel: 'B15', classLabel: '11th', branch: 'Zoology', syllabusNumber: 66 },
  { id: 'chap-neet27-b16', subjectId: 'subj-biology', name: 'Neural Control and Coordination', order: 16, cohorts: N11, classChapterLabel: 'B16', classLabel: '11th', branch: 'Zoology', syllabusNumber: 67 },
  { id: 'chap-neet27-b17', subjectId: 'subj-biology', name: 'Chemical Coordination and Integration', order: 17, cohorts: N11, classChapterLabel: 'B17', classLabel: '11th', branch: 'Zoology', syllabusNumber: 68 },

  // Biology B18–B29 (Class 12 NEET: 7 Botany + 5 Zoology)
  { id: 'chap-neet27-b18', subjectId: 'subj-biology', name: 'Sexual Reproduction in Flowering Plants', order: 18, cohorts: N12, classChapterLabel: 'B18', classLabel: '12th', branch: 'Botany', syllabusNumber: 69 },
  { id: 'chap-neet27-b19', subjectId: 'subj-biology', name: 'Principles of Inheritance and Variation', order: 19, cohorts: N12, classChapterLabel: 'B19', classLabel: '12th', branch: 'Botany', syllabusNumber: 70 },
  { id: 'chap-neet27-b20', subjectId: 'subj-biology', name: 'Molecular Basis of Inheritance', order: 20, cohorts: N12, classChapterLabel: 'B20', classLabel: '12th', branch: 'Botany', syllabusNumber: 71 },
  { id: 'chap-neet27-b21', subjectId: 'subj-biology', name: 'Microbes in Human Welfare', order: 21, cohorts: N12, classChapterLabel: 'B21', classLabel: '12th', branch: 'Botany', syllabusNumber: 72 },
  { id: 'chap-neet27-b22', subjectId: 'subj-biology', name: 'Organisms and Populations', order: 22, cohorts: N12, classChapterLabel: 'B22', classLabel: '12th', branch: 'Botany', syllabusNumber: 73 },
  { id: 'chap-neet27-b23', subjectId: 'subj-biology', name: 'Ecosystem', order: 23, cohorts: N12, classChapterLabel: 'B23', classLabel: '12th', branch: 'Botany', syllabusNumber: 74 },
  { id: 'chap-neet27-b24', subjectId: 'subj-biology', name: 'Biodiversity and Conservation', order: 24, cohorts: N12, classChapterLabel: 'B24', classLabel: '12th', branch: 'Botany', syllabusNumber: 75 },
  { id: 'chap-neet27-b25', subjectId: 'subj-biology', name: 'Human Reproduction', order: 25, cohorts: N12, classChapterLabel: 'B25', classLabel: '12th', branch: 'Zoology', syllabusNumber: 76 },
  { id: 'chap-neet27-b26', subjectId: 'subj-biology', name: 'Reproductive Health', order: 26, cohorts: N12, classChapterLabel: 'B26', classLabel: '12th', branch: 'Zoology', syllabusNumber: 77 },
  { id: 'chap-neet27-b27', subjectId: 'subj-biology', name: 'Evolution', order: 27, cohorts: N12, classChapterLabel: 'B27', classLabel: '12th', branch: 'Zoology', syllabusNumber: 78 },
  { id: 'chap-neet27-b28', subjectId: 'subj-biology', name: 'Human Health and Disease', order: 28, cohorts: N12, classChapterLabel: 'B28', classLabel: '12th', branch: 'Zoology', syllabusNumber: 79 },
  { id: 'chap-neet27-b29', subjectId: 'subj-biology', name: 'Biotechnology: Principles, Processes & Applications', order: 29, cohorts: N12, classChapterLabel: 'B29', classLabel: '12th', branch: 'Zoology', syllabusNumber: 80 },
]);

export const ALL_MASTER_2026_27_NON_JEE_CHAPTERS: ChapterRecord[] = [
  ...CBSE_CLASS_9_CHAPTERS,
  ...CBSE_CLASS_10_CHAPTERS,
  ...CBSE_CLASS_11_BOARD_CHAPTERS,
  ...CBSE_CLASS_12_BOARD_CHAPTERS,
  ...NEET_2026_27_80_CHAPTERS,
];

export const NEET_COHORT_IDS = new Set(['class-11-neet', 'class-12-neet', 'neet-dropper']);
export const CBSE_BOARD_COHORT_IDS = new Set([
  'class-9',
  'class-10',
  'class-11-board',
  'class-12-board',
]);
