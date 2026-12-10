import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterRootZipObjects,
  isEligibleRootZipPath,
  inferZipArchiveTrack,
  planRootZipArchiveMapping,
} from './storageRootZipMapper';
import {
  ALL_MASTER_2026_27_NON_JEE_CHAPTERS,
  MASTER_2026_27_SUBJECTS,
} from '../data/masterCurriculum2026_27';
import { JEE_2027_PCM_CHAPTERS } from '../data/jee2027PcmSyllabus';

const catalog = {
  subjects: MASTER_2026_27_SUBJECTS,
  chapters: [...ALL_MASTER_2026_27_NON_JEE_CHAPTERS, ...JEE_2027_PCM_CHAPTERS],
};

test('Rule 1 & Rule 2: strictly processes ONLY root .zip files and completely ignores materials/ and nested folders', () => {
  assert.equal(isEligibleRootZipPath('Prepskm_NEET_UG_Complete_80Chapters_Master.zip'), true);
  assert.equal(isEligibleRootZipPath('untitled folder 2.zip'), true);
  assert.equal(isEligibleRootZipPath('materials/archive.zip'), false);
  assert.equal(isEligibleRootZipPath('materials/subj-physics/chap-1/file.pdf'), false);
  assert.equal(isEligibleRootZipPath('materials'), false);
  assert.equal(isEligibleRootZipPath('nested/folder/pack.zip'), false);
  assert.equal(isEligibleRootZipPath('Prepskm_Blueprint.pdf'), false);
  assert.equal(isEligibleRootZipPath('.DS_Store.zip'), false);

  const filtered = filterRootZipObjects([
    { name: 'CBSE_Class11_Board.zip', fullPath: 'CBSE_Class11_Board.zip' },
    { name: 'archive.zip', fullPath: 'materials/archive.zip' },
    { name: 'notes.pdf', fullPath: 'materials/subj-physics/notes.pdf' },
    { name: 'sub.zip', fullPath: 'backups/sub.zip' },
    { name: 'untitled folder 2.zip', fullPath: 'untitled folder 2.zip' },
  ]);

  assert.deepEqual(
    filtered.map((f) => f.fullPath),
    ['CBSE_Class11_Board.zip', 'untitled folder 2.zip']
  );
});

test('maps CBSE Class 9, Class 10, Class 11 Board, Class 12 Board, NEET 80-Ch, and JEE 96-Ch root ZIP PDFs to exact 2026-27 Blueprint folders & unique serial codes', () => {
  // 1. Class 9 CBSE (Science/Physics -> subj-science, Mathematics -> Ganita Manjari, English Kaveri -> subj-english, skips Master Blueprint cover)
  const c9 = planRootZipArchiveMapping({
    zipName: 'Prepskm_Class9_CBSE_2026_27_ALL_5_SUBJECTS_INDIVIDUAL_CHAPTERS_401_PDFs_MASTER_ZIP.zip',
    entryPaths: [
      'Master_Curriculum_Blueprint/Prepskm_Master_Curriculum_Blueprint_2026_27.pdf',
      'Science/Physics/Describing Motion Around Us/Prepskm_Class9_CBSE_Physics_Describing_Motion_Around_Us_Notes.pdf',
      'Mathematics/Orienting Yourself - The Use of Coordinates/Prepskm_Class9_Maths_Coordinates_MindMap.pdf',
      'Social_Science/History/The French Revolution/Prepskm_Class9_SST_French_Revolution_DPP1.pdf',
      'English_Kaveri/A_Friend_Found_in_Music/Prepskm_Class9_English_Kaveri_Notes.pdf',
      '__MACOSX/._junk.pdf',
    ],
    subjects: catalog.subjects,
    chapters: catalog.chapters,
  });

  assert.equal(c9.detectedTrack, 'cbse-9');
  assert.equal(c9.skippedCount, 2);
  assert.equal(c9.mappedCount, 4);
  assert.equal(c9.plans[0].subjectId, 'subj-science');
  assert.equal(c9.plans[0].chapterId, 'chap-c9-sci-04');
  assert.deepEqual(c9.plans[0].cohorts, ['class-9']);
  assert.ok(c9.plans[0].targetStoragePath.startsWith('materials/subj-science/chap-c9-sci-04/'));
  assert.equal(c9.plans[1].subjectId, 'subj-mathematics');
  assert.equal(c9.plans[1].chapterId, 'chap-c9-math-01');
  assert.equal(c9.plans[2].subjectId, 'subj-sst');
  assert.equal(c9.plans[2].chapterId, 'chap-c9-sst-01');
  assert.equal(c9.plans[2].resourceType, 'DPPs');
  assert.equal(c9.plans[3].subjectId, 'subj-english');
  assert.equal(c9.plans[3].chapterId, 'chap-c9-eng-05');

  // 2. Class 10 CBSE (Science Chemistry -> subj-science, Hindi Course A Kshitij -> subj-hindi)
  const c10 = planRootZipArchiveMapping({
    zipName: 'Prepskm_CBSE_Class_10_Complete_A_to_Z_Master_Pack_107_Chapters_535_PDFs_2026_27.zip',
    entryPaths: [
      'Prepskm_CBSE_Class_10_Master_Pack_2026_27/01_Science/CBSE_Class10_Science_Chemistry/Acids_Bases_and_Salts/CBSE_Class10_Science_Chemistry_Acids_Bases_and_Salts_DPP1.pdf',
      'Prepskm_CBSE_Class_10_Master_Pack_2026_27/05_Hindi_CourseA_Code002/Kshitij_Gadya/Netaji_Ka_Chashma_Notes.pdf',
    ],
    subjects: catalog.subjects,
    chapters: catalog.chapters,
  });
  assert.equal(c10.detectedTrack, 'cbse-10');
  assert.equal(c10.plans[0].subjectId, 'subj-science');
  assert.equal(c10.plans[0].chapterId, 'chap-c10-sci-02');
  assert.equal(c10.plans[1].subjectId, 'subj-hindi');
  assert.equal(c10.plans[1].chapterId, 'chap-c10-hin-02');

  // 3. NEET UG 80-Chapter Master Pack
  const neet = planRootZipArchiveMapping({
    zipName: 'Prepskm_NEET_UG_Complete_80Chapters_Master.zip',
    entryPaths: [
      'Class_11_Physics/Units_Dimensions_and_Errors/Units_Dimensions_and_Errors_Formula_Sheet.pdf',
      'Class_12_Physics/Electric_Charges_and_Fields/Electric_Charges_and_Fields_NEET_DPP_1.pdf',
    ],
    subjects: catalog.subjects,
    chapters: catalog.chapters,
  });
  assert.equal(neet.detectedTrack, 'neet');
  assert.equal(neet.plans[0].chapterId, 'chap-neet27-p01');
  assert.equal(neet.plans[0].resourceType, 'Formula Sheets');
  assert.deepEqual(neet.plans[0].cohorts.sort(), ['class-11-neet', 'neet-dropper']);
  assert.equal(neet.plans[1].chapterId, 'chap-neet27-p14');
  assert.deepEqual(neet.plans[1].cohorts.sort(), ['class-12-neet', 'neet-dropper']);

  // 4. Generically named JEE 96-Chapter Master Pack ("untitled folder 2.zip")
  const jeeEntries = [
    'untitled folder/Kinetic_Theory_of_Gases_KTG_Handwritten_JEE_Physics_Notes.pdf',
    'untitled folder/p_Block_Elements_Group_15_to_18_Notes_Prepskm.pdf',
    'untitled folder/Prepskm_JEE_PCM_96_Formula_Sheets/Class_11/Chemistry/p-Block_Elements_Group_13_and_14.pdf',
    'untitled folder/Prepskm_JEE_PCM_96_Formula_Sheets/Class_12/Mathematics/Inverse_Trigonometric_Functions_ITF.pdf',
  ];
  assert.equal(inferZipArchiveTrack('untitled folder 2.zip', jeeEntries), 'jee');

  const jee = planRootZipArchiveMapping({
    zipName: 'untitled folder 2.zip',
    entryPaths: jeeEntries,
    subjects: catalog.subjects,
    chapters: catalog.chapters,
  });
  assert.equal(jee.detectedTrack, 'jee');
  assert.equal(jee.plans[0].chapterId, 'chap-jee27-phy-15');
  assert.equal(jee.plans[1].chapterId, 'chap-jee27-chem-23');
  assert.equal(jee.plans[2].chapterId, 'chap-jee27-chem-12');
  assert.equal(jee.plans[2].resourceType, 'Formula Sheets');
  assert.equal(jee.plans[3].chapterId, 'chap-jee27-math-17');
  assert.equal(jee.plans[3].resourceType, 'Formula Sheets');

  // Every plan receives a unique Admin serialCode
  const allSerials = [...c9.plans, ...c10.plans, ...neet.plans, ...jee.plans].map((p) => p.serialCode);
  assert.ok(allSerials.every((s) => s.startsWith('PSKM-')));
  assert.equal(new Set(jee.plans.map((p) => p.serialCode)).size, jee.plans.length);
});
