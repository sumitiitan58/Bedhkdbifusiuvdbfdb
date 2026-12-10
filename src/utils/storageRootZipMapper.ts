import type { ChapterRecord, StudentCohortId, SubjectRecord } from '../types';
import {
  cleanPdfTitleFromFilename,
  detectResourceCategory,
  type BulkResourceCategory,
  type ClassificationConfidence,
} from './bulkPdfClassifier';
import { buildFirebasePdfStoragePath } from './pdfStorageHelpers';
import { generateNextPdfSerialCode } from './pdfSerialNumber';
import { generateCleanSlug, stripChapterNumberPrefix } from './seoHelpers';

export type BlueprintTrackId =
  | 'cbse-9'
  | 'cbse-10'
  | 'cbse-11'
  | 'cbse-12'
  | 'jee'
  | 'neet'
  | 'unknown';

export interface StorageRootZipObject {
  name: string;
  fullPath: string;
  bucket?: string;
  sizeBytes?: number;
  contentType?: string;
  updatedIso?: string;
}

export interface ZipEntryPlan {
  id: string;
  zipName: string;
  innerPath: string;
  fileName: string;
  cleanTitle: string;
  slug: string;
  track: BlueprintTrackId;
  subjectId: string;
  subjectName: string;
  chapterId: string;
  chapterName: string;
  resourceType: BulkResourceCategory;
  cohorts: StudentCohortId[];
  targetStoragePath: string;
  serialCode: string;
  confidence: ClassificationConfidence;
  reason: string;
  selected: boolean;
}

export interface RootZipMappingSummary {
  zipName: string;
  detectedTrack: BlueprintTrackId;
  totalEntries: number;
  mappedCount: number;
  skippedCount: number;
  highConfidenceCount: number;
  mediumConfidenceCount: number;
  reviewCount: number;
  plans: ZipEntryPlan[];
  skippedEntries: Array<{ innerPath: string; reason: string }>;
}

/**
 * Rule 1 & Rule 2 Enforcement:
 * Strictly accepts ONLY `.zip` archives located in the Firebase Storage ROOT directory.
 * Completely ignores the `materials/` folder and every nested folder/prefix.
 */
export function isEligibleRootZipPath(objectPath: string): boolean {
  const trimmed = (objectPath ?? '').trim();
  if (!trimmed) return false;

  // Rule 2: Explicitly reject anything inside `materials/` or any nested folder
  const normalized = trimmed.replace(/^\/+/, '');
  if (normalized.includes('/')) return false;
  if (normalized.toLowerCase() === 'materials') return false;

  // Ignore macOS hidden / resource-fork metadata files
  if (normalized.startsWith('.') || normalized.startsWith('__MACOSX')) return false;

  // Rule 1: Only `.zip` files in root directory
  return normalized.toLowerCase().endsWith('.zip');
}

export function filterRootZipObjects<T extends { name: string; fullPath?: string }>(
  items: T[]
): T[] {
  return items.filter((item) => {
    const pathToCheck = item.fullPath ?? item.name;
    return isEligibleRootZipPath(pathToCheck);
  });
}

/**
 * Fast ZIP Central Directory parser (works on the last ~256-512 KB tail buffer fetched via HTTP Range)
 * so Admin can inspect & map thousands of PDFs inside 100-350 MB root ZIPs in < 2 seconds.
 */
export function parseZipCentralDirectoryEntries(tailBuffer: Uint8Array): {
  entries: string[];
  truncated: boolean;
  totalEntries: number;
} {
  if (tailBuffer.byteLength < 22) {
    return { entries: [], truncated: true, totalEntries: 0 };
  }

  const view = new DataView(tailBuffer.buffer, tailBuffer.byteOffset, tailBuffer.byteLength);
  let eocdOffset = -1;
  for (let i = tailBuffer.byteLength - 22; i >= 0; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    return { entries: [], truncated: true, totalEntries: 0 };
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdStart = eocdOffset - cdSize;

  if (cdStart < 0) {
    return { entries: [], truncated: true, totalEntries };
  }

  const decoder = new TextDecoder('utf-8');
  const entries: string[] = [];
  let cursor = cdStart;
  while (cursor + 46 <= eocdOffset) {
    if (view.getUint32(cursor, true) !== 0x02014b50) break;
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const nameBytes = tailBuffer.subarray(cursor + 46, cursor + 46 + nameLen);
    entries.push(decoder.decode(nameBytes));
    cursor += 46 + nameLen + extraLen + commentLen;
  }

  return {
    entries,
    truncated: false,
    totalEntries,
  };
}

/**
 * Checks whether an entry inside a ZIP should be skipped (folders, macOS junk, non-PDFs, blueprint cover).
 */
export function getZipEntrySkipReason(innerPath: string): string | null {
  const clean = (innerPath ?? '').trim();
  if (!clean || clean.endsWith('/')) return 'Directory entry';
  if (clean.includes('__MACOSX/')) return 'macOS metadata folder';
  const baseName = clean.split('/').pop() ?? clean;
  if (baseName.startsWith('._') || baseName.startsWith('.')) return 'Hidden system file';
  if (!baseName.toLowerCase().endsWith('.pdf')) return 'Non-PDF file';
  if (
    /master_curriculum_blueprint/i.test(clean) &&
    /prepskm_master_curriculum_blueprint/i.test(baseName)
  ) {
    return 'Reference Master Blueprint PDF (not a chapter resource)';
  }
  return null;
}

/**
 * Detects the authoritative 2026-27 Blueprint track from both the root ZIP filename
 * and its inner entries (crucial for generically named archives like `untitled folder 2.zip`).
 */
export function inferZipArchiveTrack(zipName: string, samplePaths: string[] = []): BlueprintTrackId {
  const lowerZip = zipName.toLowerCase();

  if (/neet/i.test(lowerZip)) return 'neet';
  if (/(^|[^a-z])jee([^a-z]|$)|jee[_\s-]*(pcm|2027|main|adv)/i.test(lowerZip)) return 'jee';
  if (/class[_\s-]*9(?![0-9])|9th[_\s-]*cbse/i.test(lowerZip)) return 'cbse-9';
  if (/class[_\s-]*10(?![0-9])|10th[_\s-]*cbse/i.test(lowerZip)) return 'cbse-10';
  if (/class[_\s-]*11[_\s-]*board|cbse[_\s-]*class[_\s-]*11(?![0-9])/i.test(lowerZip)) return 'cbse-11';
  if (/class[_\s-]*12[_\s-]*board|cbse[_\s-]*class[_\s-]*12(?![0-9])/i.test(lowerZip)) return 'cbse-12';

  // Inspect inner paths when the root ZIP filename is generic (e.g. "untitled folder 2.zip")
  let jeeHits = 0;
  let neetHits = 0;
  let cbse9Hits = 0;
  let cbse10Hits = 0;
  let cbse11Hits = 0;
  let cbse12Hits = 0;

  for (const p of samplePaths) {
    const lp = p.toLowerCase();
    if (/jee|prepskm_jee_pcm_96/.test(lp)) jeeHits += 1;
    if (/neet/.test(lp)) neetHits += 1;
    if (/class[_\s-]*9(?![0-9])/.test(lp)) cbse9Hits += 1;
    if (/class[_\s-]*10(?![0-9])/.test(lp)) cbse10Hits += 1;
    if (/class[_\s-]*11[_\s-]*board|cbse[_\s-]*class[_\s-]*11(?![0-9])/.test(lp)) cbse11Hits += 1;
    if (/class[_\s-]*12[_\s-]*board|cbse[_\s-]*class[_\s-]*12(?![0-9])/.test(lp)) cbse12Hits += 1;
  }

  const candidates: Array<[BlueprintTrackId, number]> = [
    ['jee', jeeHits],
    ['neet', neetHits],
    ['cbse-9', cbse9Hits],
    ['cbse-10', cbse10Hits],
    ['cbse-11', cbse11Hits],
    ['cbse-12', cbse12Hits],
  ];
  const ranked = candidates.sort((a, b) => b[1] - a[1]);

  return ranked[0][1] > 0 ? ranked[0][0] : 'unknown';
}

const HINDI_ROMAN_TO_DEVANAGARI: Array<[RegExp, string[]]> = [
  [/kshitij/i, ['क्षितिज']],
  [/kritika/i, ['कृतिका']],
  [/sparsh/i, ['स्पर्श']],
  [/sanchayan/i, ['संचयन']],
  [/aaroh|aroh/i, ['आरोह']],
  [/vitan|vitaan/i, ['वितान']],
  [/antra(?!l)/i, ['अंतरा']],
  [/antral|antraal/i, ['अंतराल']],
  [/abhivyakti|madhyam/i, ['अभिव्यक्ति', 'माध्यम']],
  [/ganga/i, ['गंगा']],
  [/kavya|poetry|poem|padya/i, ['काव्य']],
  [/gadya|prose/i, ['गद्य']],
  [/vyakaran|grammar|lekhan|writing/i, ['व्याकरण', 'लेखन']],
  [/course[_\s-]*a|code[_\s-]*002/i, ['course a', '002']],
  [/course[_\s-]*b|code[_\s-]*085/i, ['course b', '085']],
  [/core|code[_\s-]*302/i, ['core', '302']],
  [/elective/i, ['elective', '002']],
  [/do[_\s-]*bailon/i, ['दो बैलों की कथा']],
  [/lhasa/i, ['ल्हासा की ओर']],
  [/upbhoktavad/i, ['उपभोक्तावाद']],
  [/sanwale[_\s-]*sapno/i, ['साँवले सपनों की याद']],
  [/phate[_\s-]*joote/i, ['प्रेमचंद के फटे जूते']],
  [/bachpan[_\s-]*ke[_\s-]*din/i, ['मेरे बचपन के दिन']],
  [/sakhiyan|sabad|kabir/i, ['साखियाँ', 'कबीर', 'साखी']],
  [/vaakh|waakh|laldyad/i, ['वाख']],
  [/savaiye|raskhan/i, ['सवैये']],
  [/kaidi[_\s-]*aur[_\s-]*kokila/i, ['कैदी और कोकिला']],
  [/gram[_\s-]*shree/i, ['ग्राम श्री']],
  [/megh[_\s-]*aaye/i, ['मेघ आए']],
  [/bachche[_\s-]*kaam/i, ['बच्चे काम पर']],
  [/jal[_\s-]*pralay/i, ['इस जल प्रलय में']],
  [/sang[_\s-]*ki[_\s-]*auratein/i, ['मेरे संग की औरतें']],
  [/reedh[_\s-]*ki[_\s-]*haddi/i, ['रीढ़ की हड्डी']],
  [/dukh[_\s-]*ka[_\s-]*adhikar/i, ['दुःख का अधिकार']],
  [/everest/i, ['एवरेस्ट']],
  [/tum[_\s-]*kab[_\s-]*jaoge|atithi/i, ['तुम कब जाओगे']],
  [/vaigyanik[_\s-]*chetna|raman/i, ['वैज्ञानिक चेतना']],
  [/shukratare/i, ['शुक्रतारे']],
  [/raidas/i, ['रैदास']],
  [/rahim|dohe/i, ['रहीम', 'दोहे']],
  [/geet[_\s-]*ageet/i, ['गीत-अगीत']],
  [/agnipath/i, ['अग्निपथ']],
  [/naye[_\s-]*ilake|khushboo/i, ['नए इलाके', 'खुशबू']],
  [/gillu/i, ['गिल्लू']],
  [/smriti/i, ['स्मृति']],
  [/kallu[_\s-]*kumhar|unakoti/i, ['कल्लू कुम्हार']],
  [/niji[_\s-]*pustakalaya/i, ['निजी पुस्तकालय']],
  [/surdas|soordas/i, ['सूरदास']],
  [/ram[_\s-]*lakshman|parshuram/i, ['राम-लक्ष्मण-परशुराम']],
  [/aatmakathya|atmakathya/i, ['आत्मकथ्य']],
  [/utsah|at[_\s-]*nahi/i, ['उत्साह']],
  [/danturit|fasal/i, ['दंतुरित', 'फसल']],
  [/sangatkar/i, ['संगतकार']],
  [/netaji[_\s-]*ka[_\s-]*chashma/i, ['नेताजी का चश्मा']],
  [/balgobin[_\s-]*bhagat/i, ['बालगोबिन भगत']],
  [/lakhnavi[_\s-]*andaz/i, ['लखनवी अंदाज़']],
  [/ek[_\s-]*kahani[_\s-]*yah[_\s-]*bhi/i, ['एक कहानी यह भी']],
  [/naubatkhane/i, ['नौबतखाने में इबादत']],
  [/sanskriti/i, ['संस्कृति']],
  [/mata[_\s-]*ka[_\s-]*anchal/i, ['माता का अँचल']],
  [/sana[_\s-]*sana[_\s-]*hath/i, ['साना-साना हाथ']],
  [/main[_\s-]*kyon[_\s-]*likhta/i, ['मैं क्यों लिखता हूँ']],
  [/meera/i, ['मीरा']],
  [/manushyata/i, ['मनुष्यता']],
  [/parvat[_\s-]*pradesh|pawas/i, ['पर्वत प्रदेश']],
  [/top\b/i, ['तोप']],
  [/kar[_\s-]*chale[_\s-]*hum[_\s-]*fida/i, ['कर चले हम फ़िदा']],
  [/aatmatran|atmatran/i, ['आत्मत्राण']],
  [/bade[_\s-]*bhai[_\s-]*sahab/i, ['बड़े भाई साहब']],
  [/diary[_\s-]*ka[_\s-]*ek[_\s-]*panna/i, ['डायरी का एक पन्ना']],
  [/tatara|vamiro/i, ['तताँरा-वामीरो']],
  [/teesri[_\s-]*kasam/i, ['तीसरी कसम']],
  [/ab[_\s-]*kahan[_\s-]*doosre/i, ['अब कहाँ दूसरे']],
  [/patjhar|tooti[_\s-]*pattiyan/i, ['पतझर में टूटी पत्तियाँ']],
  [/kartoos/i, ['कारतूस']],
  [/harihar[_\s-]*kaka/i, ['हरिहर काका']],
  [/sapno[_\s-]*ke[_\s-]*se[_\s-]*din/i, ['सपनों के-से दिन']],
  [/topi[_\s-]*shukla/i, ['टोपी शुक्ला']],
  [/namak[_\s-]*ka[_\s-]*daroga/i, ['नमक का दारोगा']],
  [/miyan[_\s-]*nasiruddin/i, ['मियाँ नसीरुद्दीन']],
  [/apu[_\s-]*ke[_\s-]*saath/i, ['अपू के साथ']],
  [/vidai[_\s-]*sambhashan/i, ['विदाई-संभाषण']],
  [/galta[_\s-]*loha/i, ['गलता लोहा']],
  [/rajni/i, ['रजनी']],
  [/jamun[_\s-]*ka[_\s-]*ped/i, ['जामुन का पेड़']],
  [/bharat[_\s-]*mata/i, ['भारत माता']],
  [/lata[_\s-]*mangeshkar/i, ['लता मंगेशकर']],
  [/rajat[_\s-]*boondein/i, ['रजत बूँदें']],
  [/aalo[_\s-]*aandhari|alo[_\s-]*andhari/i, ['आलो-आँधारि']],
  [/bhaktin/i, ['भक्तिन']],
  [/bazaar[_\s-]*darshan|bazar/i, ['बाज़ार दर्शन']],
  [/kale[_\s-]*megha/i, ['काले मेघा']],
  [/pahalwan[_\s-]*ki[_\s-]*dholak/i, ['पहलवान की ढोलक']],
  [/shirish[_\s-]*ke[_\s-]*phool/i, ['शिरीष के फूल']],
  [/shram[_\s-]*vibhajan/i, ['श्रम विभाजन']],
  [/silver[_\s-]*wedding/i, ['सिल्वर वैडिंग']],
  [/joojh|jujh/i, ['जूझ']],
  [/ateet[_\s-]*mein[_\s-]*dabe/i, ['अतीत में दबे पाँव']],
  [/atmaparichay|aatmaparichay/i, ['आत्मपरिचय']],
  [/patang/i, ['पतंग']],
  [/kavita[_\s-]*ke[_\s-]*bahane/i, ['कविता के बहाने']],
  [/camere[_\s-]*mein[_\s-]*band/i, ['कैमरे में बंद अपाहिज']],
  [/usha/i, ['उषा']],
  [/badal[_\s-]*raag/i, ['बादल राग']],
  [/kavitavali/i, ['कवितावली']],
  [/rubaiyan/i, ['रुबाइयाँ']],
  [/chhota[_\s-]*mera[_\s-]*khet/i, ['छोटा मेरा खेत']],
  [/eidgah|idgah/i, ['ईदगाह']],
  [/dopahar[_\s-]*ka[_\s-]*bhojan/i, ['दोपहर का भोजन']],
  [/torch[_\s-]*bechnewale/i, ['टार्च बेचनेवाले']],
  [/goonge/i, ['गूँगे']],
  [/jyotiba[_\s-]*phule/i, ['ज्योतिबा फुले']],
  [/khanabadosh/i, ['खानाबदोश']],
  [/uski[_\s-]*maa/i, ['उसकी माँ']],
  [/hussain[_\s-]*ki[_\s-]*kahani/i, ['हुसैन की कहानी']],
  [/awara[_\s-]*masiha/i, ['आवारा मसीहा']],
  [/devsena|karnelia/i, ['देवसेना', 'कार्नेलिया']],
  [/saroj[_\s-]*smriti/i, ['सरोज स्मृति']],
  [/yah[_\s-]*deep[_\s-]*akela/i, ['यह दीप अकेला']],
  [/banaras|disha/i, ['बनारस', 'दिशा']],
  [/vasant[_\s-]*aaya|todo/i, ['वसंत आया']],
  [/bharat[_\s-]*ram/i, ['भरत-राम']],
  [/barahmasa/i, ['बारहमासा']],
  [/premghan/i, ['प्रेमघन']],
  [/sumirini/i, ['सुमिरिनी']],
  [/samvadiya|sanvadiya/i, ['संवदिया']],
  [/kutaj/i, ['कुटज']],
  [/doosra[_\s-]*devdas/i, ['दूसरा देवदास']],
  [/surdas[_\s-]*ki[_\s-]*jhopdi/i, ['सूरदास की झोंपड़ी']],
  [/biskohar/i, ['बिस्कोहर']],
  [/apna[_\s-]*malwa/i, ['अपना मालवा']],
];

const STOP_TOKENS = new Set([
  'pdf',
  'prepskm',
  'cbse',
  'ncert',
  'jee',
  'neet',
  'ug',
  'board',
  'class',
  'class9',
  'class10',
  'class11',
  'class12',
  '9',
  '10',
  '11',
  '12',
  '9th',
  '10th',
  '11th',
  '12th',
  '2026',
  '27',
  '2027',
  'master',
  'pack',
  'complete',
  'code',
  'code041',
  'code042',
  'code043',
  'code044',
  'code086',
  'code087',
  'code184',
  'code002',
  'code085',
  'code301',
  'code302',
  'untitled',
  'folder',
  'notes',
  'note',
  'detailed',
  'hinglish',
  'handwritten',
  'formula',
  'formulas',
  'sheet',
  'sheets',
  'mindmap',
  'mind',
  'map',
  'maps',
  'dpp',
  'dpp1',
  'dpp2',
  'dpp3',
  'dpps',
  'pyq',
  'pyqs',
  'objective',
  'mock',
  'physics',
  'chemistry',
  'mathematics',
  'maths',
  'biology',
  'science',
  'social',
  'sst',
  'english',
  'hindi',
  'ch',
  'chapter',
  'unit',
  'part',
  'and',
  'of',
  'the',
  'in',
  'to',
  'for',
  'a',
  'an',
  'its',
]);

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\.pdf$/i, '')
    .replace(/[_/\\-]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0 && !STOP_TOKENS.has(t) && !/^ch0*\d+$/i.test(t) && !/^0+\d+$/.test(t));
}

function getAllowedCohortsForTrack(track: BlueprintTrackId, innerPath: string): string[] {
  const lower = innerPath.toLowerCase();
  switch (track) {
    case 'cbse-9':
      return ['class-9'];
    case 'cbse-10':
      return ['class-10'];
    case 'cbse-11':
      return ['class-11-board'];
    case 'cbse-12':
      return ['class-12-board'];
    case 'neet':
      if (/class[_\s-]*11|11th/i.test(lower)) return ['class-11-neet', 'neet-dropper'];
      if (/class[_\s-]*12|12th/i.test(lower)) return ['class-12-neet', 'neet-dropper'];
      return ['class-11-neet', 'class-12-neet', 'neet-dropper'];
    case 'jee':
      if (/class[_\s-]*11|11th/i.test(lower)) return ['class-11-jee', 'jee-dropper'];
      if (/class[_\s-]*12|12th/i.test(lower)) return ['class-12-jee', 'jee-dropper'];
      return ['class-11-jee', 'class-12-jee', 'jee-dropper'];
    default:
      return [];
  }
}

function detectBlueprintSubjectId(
  track: BlueprintTrackId,
  innerPath: string,
  subjects: SubjectRecord[]
): string | null {
  const lower = innerPath.toLowerCase();
  const resolveId = (canonicalId: string, fallbackKeyword: string): string | null =>
    subjects.find((s) => s.id === canonicalId)?.id ??
    subjects.find((s) => s.name.toLowerCase().includes(fallbackKeyword))?.id ??
    null;

  // Class 9 & Class 10 combine Physics/Chemistry/Biology under Science (`subj-science`)
  if (track === 'cbse-9' || track === 'cbse-10') {
    if (/(social[_\s-]?science|\bsst\b|history|geography|political[_\s-]?science|civics|economics)/i.test(lower)) {
      return resolveId('subj-sst', 'social');
    }
    if (/(english|beehive|moments|kaveri|first[_\s-]?flight|footprints|code184)/i.test(lower)) {
      return resolveId('subj-english', 'english');
    }
    if (/(hindi|kshitij|kritika|sparsh|sanchayan|ganga|course[_\s-]?a|course[_\s-]?b|code002|code085)/i.test(lower)) {
      return resolveId('subj-hindi', 'hindi');
    }
    if (/(mathematics|maths|\bmath\b|ganita|code041|code241)/i.test(lower)) {
      return resolveId('subj-mathematics', 'math');
    }
    if (/(science|physics|chemistry|biology|code086)/i.test(lower)) {
      return resolveId('subj-science', 'science');
    }
  }

  // Class 11/12 Board, JEE, NEET subjects
  if (/(english|hornbill|snapshots|flamingo|vistas|code301)/i.test(lower)) {
    return resolveId('subj-english', 'english');
  }
  if (/(hindi|aaroh|aroh|vitan|antra|antral|abhivyakti|code302|code002)/i.test(lower)) {
    return resolveId('subj-hindi', 'hindi');
  }
  if (/(social[_\s-]?science|\bsst\b|code087)/i.test(lower)) {
    return resolveId('subj-sst', 'social');
  }
  if (/(biology|botany|zoology|code044)/i.test(lower)) {
    return resolveId('subj-biology', 'bio');
  }
  if (/(mathematics|maths|\bmath\b|code041)/i.test(lower)) {
    return resolveId('subj-mathematics', 'math');
  }
  if (/(chemistry|code043)/i.test(lower)) {
    return resolveId('subj-chemistry', 'chem');
  }
  if (/(physics|code042)/i.test(lower)) {
    return resolveId('subj-physics', 'phys');
  }

  return null;
}

function scoreBlueprintChapter(
  innerPath: string,
  fileName: string,
  chapter: ChapterRecord
): number {
  const pathSegments = innerPath.split('/').filter(Boolean);
  // Folder name right above the PDF is often the exact chapter title!
  const parentFolder = pathSegments.length >= 2 ? pathSegments[pathSegments.length - 2] : '';
  const queryCombined = `${parentFolder} ${fileName}`;
  const lowerCombined = queryCombined.toLowerCase().replace(/[_-]+/g, ' ');
  const lowerFull = innerPath.toLowerCase().replace(/[_-]+/g, ' ');

  const cleanChapName = stripChapterNumberPrefix(chapter.name).toLowerCase();
  const cleanChapNoParens = cleanChapName.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const topicsLower = (chapter.topicsSummary ?? '').toLowerCase();

  let score = 0;

  // 1. Direct chapter-name match against parent folder or filename
  const parentNorm = parentFolder.toLowerCase().replace(/[_-]+/g, ' ').replace(/^ch\s*0*\d+\s*/i, '').trim();
  if (parentNorm.length >= 4 && (cleanChapName === parentNorm || cleanChapNoParens === parentNorm)) {
    score += 2.2;
  } else if (parentNorm.length >= 4 && (cleanChapName.includes(parentNorm) || parentNorm.includes(cleanChapNoParens))) {
    score += 1.45;
  }

  if (cleanChapNoParens.length >= 4 && lowerCombined.includes(cleanChapNoParens)) {
    score += 1.4;
  }

  // 2. Specific story/poem/unit match inside `topicsSummary` (English & Hindi book-wise units!)
  if (topicsLower.length > 0) {
    const subItems = topicsLower
      .split(/[;,]/)
      .map((s) => s.replace(/^\d+\.\s*/, '').replace(/\([^)]*\)/g, '').trim())
      .filter((s) => s.length >= 4);
    for (const item of subItems) {
      if (lowerFull.includes(item)) {
        score += 1.8;
        break;
      }
    }
  }

  // 3. Hindi Romanized → Devanagari cross-script boost
  for (const [regex, devWords] of HINDI_ROMAN_TO_DEVANAGARI) {
    if (regex.test(innerPath)) {
      const chapHaystack = `${chapter.name} ${chapter.classChapterLabel ?? ''} ${chapter.topicsSummary ?? ''}`.toLowerCase();
      if (devWords.some((w) => chapHaystack.includes(w.toLowerCase()))) {
        score += 0.95;
      }
    }
  }

  // 4. Token overlap against chapter name + topicsSummary
  const queryTokens = normalizeTokens(queryCombined);
  const chapTokens = normalizeTokens(chapter.name);
  const topicTokens = normalizeTokens(chapter.topicsSummary ?? '');

  if (queryTokens.length > 0 && chapTokens.length > 0) {
    let exactMatched = 0;
    for (const qt of queryTokens) {
      if (
        chapTokens.some(
          (ct) => ct === qt || (qt.length >= 4 && (ct.startsWith(qt) || qt.startsWith(ct)))
        )
      ) {
        exactMatched += 1;
      }
    }
    score += (exactMatched / queryTokens.length) * 0.8 + (exactMatched / chapTokens.length) * 0.9;
  }

  if (queryTokens.length > 0 && topicTokens.length > 0) {
    let topicMatched = 0;
    for (const qt of queryTokens) {
      if (topicTokens.includes(qt)) topicMatched += 1;
    }
    score += (topicMatched / queryTokens.length) * 0.55;
  }

  // 5. Book / Branch bonus (e.g. History / Geography / Political Science / Economics / Kaveri / Beehive / Moments / First Flight / Footprints / Flamingo / Vistas / Hornbill / Snapshots)
  const branchText = `${chapter.branch ?? ''} ${chapter.classChapterLabel ?? ''} ${chapter.name}`.toLowerCase();
  const explicitBooks = [
    'kaveri',
    'beehive',
    'moments',
    'first flight',
    'footprints',
    'hornbill',
    'snapshots',
    'flamingo',
    'vistas',
    'history',
    'geography',
    'political science',
    'economics',
  ];
  for (const bk of explicitBooks) {
    if (lowerFull.includes(bk) && branchText.includes(bk)) {
      score += 0.95;
      break;
    }
  }

  // 6. Disambiguate p-Block Group 13 & 14 vs Group 15–18
  if (/p[_\s-]?block/i.test(innerPath) && /p-block/i.test(chapter.name)) {
    if (/(13|14)/.test(innerPath) && /(13|14)/.test(chapter.name)) score += 1.5;
    if (/(15|16|17|18)/.test(innerPath) && /(15|16|17|18)/.test(chapter.name)) score += 1.5;
  }

  // 7. Disambiguate Motion in a Straight Line (1D) vs Motion in a Plane (2D)
  if (/1d|straight/i.test(innerPath) && /straight|1d/i.test(chapter.name)) score += 0.9;
  if (/2d|plane/i.test(innerPath) && /plane|2d/i.test(chapter.name)) score += 0.9;

  // 8. Disambiguate Indefinite vs Definite Integration & Chemical vs Ionic Equilibrium
  if (/indefinite/i.test(innerPath) && /indefinite/i.test(chapter.name)) score += 1.1;
  if (/(^|[^a-z])definite/i.test(innerPath) && /(^|[^a-z])definite/i.test(chapter.name)) score += 1.1;
  if (/ionic/i.test(innerPath) && /ionic/i.test(chapter.name)) score += 1.1;
  if (/chemical[_\s-]?equilibrium/i.test(innerPath) && /chemical equilibrium/i.test(chapter.name)) score += 1.1;

  // 9. Disambiguate Ray Optics vs Wave Optics
  if (/ray[_\s-]?optics/i.test(innerPath) && /ray optics/i.test(chapter.name)) score += 1.1;
  if (/wave[_\s-]?optics/i.test(innerPath) && /wave optics/i.test(chapter.name)) score += 1.1;

  return score;
}

function hashStringShort(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(7, '0');
}

export function buildDeterministicZipMaterialId(zipName: string, innerPath: string): string {
  const baseSlug = generateCleanSlug(innerPath.split('/').pop()?.replace(/\.pdf$/i, '') ?? 'pdf').slice(0, 32);
  const hash = hashStringShort(`${zipName}::${innerPath}`);
  return `mat-zip-${baseSlug || 'pdf'}-${hash}`;
}

/**
 * Maps a single PDF entry inside a Firebase Storage root ZIP onto the exact
 * 2026-27 Master Blueprint subject, chapter, section, cohorts, Storage path, and Admin serial code.
 */
export function mapZipEntryToBlueprint(params: {
  zipName: string;
  innerPath: string;
  track: BlueprintTrackId;
  subjects: SubjectRecord[];
  chapters: ChapterRecord[];
  usedSerials: Set<string>;
}): ZipEntryPlan | null {
  const { zipName, innerPath, track, subjects, chapters, usedSerials } = params;
  if (getZipEntrySkipReason(innerPath)) return null;

  const fileName = innerPath.split('/').pop() ?? innerPath;
  // Detect Blueprint section category from BOTH folder path and filename
  const categoryResult = detectResourceCategory(innerPath);
  const resourceType = categoryResult.category;

  const allowedCohorts = getAllowedCohortsForTrack(track, innerPath);
  const explicitSubjectId = detectBlueprintSubjectId(track, innerPath, subjects);

  // Filter candidate chapters strictly within the track cohorts (and explicit subject when detected)
  const trackChapters = chapters.filter((ch) => {
    if (ch.id.includes('-master')) return false;
    if (allowedCohorts.length > 0) {
      const overlaps = ch.cohorts.some((c) => allowedCohorts.includes(c));
      if (!overlaps) return false;
    }
    return true;
  });

  const subjectScopedChapters = explicitSubjectId
    ? trackChapters.filter((ch) => ch.subjectId === explicitSubjectId)
    : trackChapters;

  const candidatePool =
    subjectScopedChapters.length > 0
      ? subjectScopedChapters
      : trackChapters.length > 0
        ? trackChapters
        : chapters;

  let bestChapter: ChapterRecord | undefined;
  let bestScore = 0;

  for (const ch of candidatePool) {
    const score = scoreBlueprintChapter(innerPath, fileName, ch);
    if (score > bestScore) {
      bestScore = score;
      bestChapter = ch;
    }
  }

  const resolvedChapter = bestChapter ?? candidatePool[0] ?? chapters[0];
  const resolvedSubjectId =
    resolvedChapter?.subjectId ?? explicitSubjectId ?? subjects[0]?.id ?? 'subj-physics';
  const resolvedSubjectName =
    subjects.find((s) => s.id === resolvedSubjectId)?.name ?? resolvedSubjectId;

  // Derive final cohorts strictly from the matched chapter's track cohorts (with Dropper mirror)
  let baseCohorts: StudentCohortId[] = [];
  if (resolvedChapter && allowedCohorts.length > 0) {
    baseCohorts = resolvedChapter.cohorts.filter((c) => allowedCohorts.includes(c));
  }
  if (baseCohorts.length === 0) {
    baseCohorts =
      resolvedChapter?.cohorts.length
        ? [...resolvedChapter.cohorts]
        : allowedCohorts.length > 0
          ? [...allowedCohorts]
          : ['class-12-jee'];
  }
  const cohortSet = new Set<StudentCohortId>(baseCohorts.filter(Boolean));
  if (cohortSet.has('class-11-jee') || cohortSet.has('class-12-jee')) {
    cohortSet.add('jee-dropper');
  }
  if (cohortSet.has('class-11-neet') || cohortSet.has('class-12-neet')) {
    cohortSet.add('neet-dropper');
  }
  const cohorts = Array.from(cohortSet);

  const id = buildDeterministicZipMaterialId(zipName, innerPath);
  const cleanTitle = cleanPdfTitleFromFilename(fileName, resourceType);
  const slug = generateCleanSlug(`${cleanTitle} ${resolvedSubjectName}`);
  const targetStoragePath = buildFirebasePdfStoragePath({
    subjectId: resolvedSubjectId,
    chapterId: resolvedChapter?.id ?? 'general',
    materialId: id,
    fileName,
  });

  const serialCode = generateNextPdfSerialCode({
    subjectId: resolvedSubjectId,
    subjectName: resolvedSubjectName,
    cohorts,
    existingSerials: usedSerials,
  });
  usedSerials.add(serialCode);

  const confidence: ClassificationConfidence =
    bestScore >= 1.15 ? 'high' : bestScore >= 0.55 ? 'medium' : 'review';

  const reason = `Blueprint ${track.toUpperCase()} → ${resolvedSubjectName} → ${stripChapterNumberPrefix(
    resolvedChapter?.name ?? 'General'
  )} (${resourceType})`;

  return {
    id,
    zipName,
    innerPath,
    fileName,
    cleanTitle,
    slug,
    track,
    subjectId: resolvedSubjectId,
    subjectName: resolvedSubjectName,
    chapterId: resolvedChapter?.id ?? '',
    chapterName: resolvedChapter?.name ?? 'General',
    resourceType,
    cohorts,
    targetStoragePath,
    serialCode,
    confidence,
    reason,
    selected: true,
  };
}

/**
 * Plans the complete Master Blueprint mapping for all entries inside a root ZIP archive.
 */
export function planRootZipArchiveMapping(params: {
  zipName: string;
  entryPaths: string[];
  subjects: SubjectRecord[];
  chapters: ChapterRecord[];
  existingSerials?: Iterable<string>;
}): RootZipMappingSummary {
  const { zipName, entryPaths, subjects, chapters, existingSerials = [] } = params;
  const detectedTrack = inferZipArchiveTrack(zipName, entryPaths);
  const usedSerials = new Set<string>(existingSerials);

  const plans: ZipEntryPlan[] = [];
  const skippedEntries: Array<{ innerPath: string; reason: string }> = [];

  for (const innerPath of entryPaths) {
    const skipReason = getZipEntrySkipReason(innerPath);
    if (skipReason) {
      skippedEntries.push({ innerPath, reason: skipReason });
      continue;
    }
    const plan = mapZipEntryToBlueprint({
      zipName,
      innerPath,
      track: detectedTrack,
      subjects,
      chapters,
      usedSerials,
    });
    if (plan) plans.push(plan);
  }

  let highConfidenceCount = 0;
  let mediumConfidenceCount = 0;
  let reviewCount = 0;
  for (const p of plans) {
    if (p.confidence === 'high') highConfidenceCount += 1;
    else if (p.confidence === 'medium') mediumConfidenceCount += 1;
    else reviewCount += 1;
  }

  return {
    zipName,
    detectedTrack,
    totalEntries: entryPaths.length,
    mappedCount: plans.length,
    skippedCount: skippedEntries.length,
    highConfidenceCount,
    mediumConfidenceCount,
    reviewCount,
    plans,
    skippedEntries,
  };
}
