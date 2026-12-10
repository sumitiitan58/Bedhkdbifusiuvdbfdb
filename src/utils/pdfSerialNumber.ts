import type { StudyMaterialRecord } from '../types';

const SUBJECT_CODE_MAP: Record<string, string> = {
  'subj-physics': 'PHY',
  'subj-chemistry': 'CHM',
  'subj-mathematics': 'MTH',
  'subj-biology': 'BIO',
  'subj-science': 'SCI',
  'subj-sst': 'SST',
  'subj-english': 'ENG',
  'subj-hindi': 'HIN',
};

export function resolveSubjectSerialPrefix(subjectId?: string, subjectName?: string): string {
  if (subjectId && SUBJECT_CODE_MAP[subjectId]) {
    return SUBJECT_CODE_MAP[subjectId];
  }
  const source = (subjectName || subjectId || 'GEN')
    .replace(/^subj-/i, '')
    .replace(/[^a-z0-9]/gi, '')
    .toUpperCase();
  return (source.slice(0, 3) || 'GEN').padEnd(3, 'X');
}

export function resolveCohortSerialTag(cohorts: string[] = []): string {
  const set = new Set(cohorts);
  if (set.has('class-11-jee') && set.has('class-12-jee')) return 'JEE';
  if (set.has('class-11-jee')) return '11J';
  if (set.has('class-12-jee')) return '12J';
  if (set.has('jee-dropper')) return 'DJ';
  if (set.has('class-11-neet') && set.has('class-12-neet')) return 'NEE';
  if (set.has('class-11-neet')) return '11N';
  if (set.has('class-12-neet')) return '12N';
  if (set.has('neet-dropper')) return 'DN';
  if (set.has('class-9')) return '09C';
  if (set.has('class-10')) return '10C';
  if (set.has('class-11-board')) return '11B';
  if (set.has('class-12-board')) return '12B';
  const first = cohorts[0]?.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 3);
  return first || 'ALL';
}

export function normalizeSerialCode(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '')
    .slice(0, 40);
}

/**
 * Generates a collision-free unique serial number for a PDF material:
 * e.g. PSKM-PHY-12J-0001
 */
export function generateNextPdfSerialCode(params: {
  subjectId?: string;
  subjectName?: string;
  cohorts?: string[];
  existingSerials: Iterable<string>;
  preferredNumber?: number;
}): string {
  const subj = resolveSubjectSerialPrefix(params.subjectId, params.subjectName);
  const track = resolveCohortSerialTag(params.cohorts ?? []);
  const prefix = `PSKM-${subj}-${track}-`;

  const taken = new Set<string>();
  let maxSeqForPrefix = 0;

  for (const raw of params.existingSerials) {
    const norm = normalizeSerialCode(raw);
    if (!norm) continue;
    taken.add(norm);
    if (norm.startsWith(prefix)) {
      const tail = norm.slice(prefix.length);
      const parsed = parseInt(tail, 10);
      if (Number.isFinite(parsed) && parsed > maxSeqForPrefix) {
        maxSeqForPrefix = parsed;
      }
    }
  }

  let seq = Math.max(1, params.preferredNumber ?? maxSeqForPrefix + 1);
  let candidate = `${prefix}${String(seq).padStart(4, '0')}`;
  while (taken.has(candidate)) {
    seq += 1;
    candidate = `${prefix}${String(seq).padStart(4, '0')}`;
  }
  return candidate;
}

/**
 * Deterministically ensures every StudyMaterialRecord has a unique serialCode
 * without mutating records that already have a valid unique serialCode.
 */
export function ensureUniqueSerialCodes(
  materials: StudyMaterialRecord[]
): StudyMaterialRecord[] {
  const used = new Set<string>();

  // Pass 1: reserve existing unique serial codes
  const result = materials.map((mat) => {
    const existing = normalizeSerialCode(mat.serialCode);
    if (existing && !used.has(existing)) {
      used.add(existing);
      return existing === mat.serialCode ? mat : { ...mat, serialCode: existing };
    }
    return mat;
  });

  // Pass 2: assign deterministic unique serial codes to any missing or duplicate entries
  return result.map((mat) => {
    const existing = normalizeSerialCode(mat.serialCode);
    if (existing && used.has(existing)) {
      // Check if this record is the one holding it (first occurrence already kept)
      const firstIndex = result.findIndex((item) => normalizeSerialCode(item.serialCode) === existing);
      if (result[firstIndex]?.id === mat.id) {
        return mat;
      }
    }
    const nextCode = generateNextPdfSerialCode({
      subjectId: mat.subjectId,
      cohorts: mat.cohorts,
      existingSerials: used,
    });
    used.add(nextCode);
    return {
      ...mat,
      serialCode: nextCode,
    };
  });
}

/**
 * Admin-only serial search matcher: supports full or partial serial codes,
 * case-insensitive and tolerant of hyphens/spaces (e.g. "PSKM-PHY-12J-0001", "PHY12J", "0001").
 */
export function matchesAdminSerialQuery(
  material: Pick<StudyMaterialRecord, 'serialCode' | 'id' | 'title' | 'fileName'>,
  rawQuery: string
): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return false;

  const serial = (material.serialCode ?? '').toLowerCase();
  if (!serial) return false;

  if (serial.includes(query)) return true;

  const compactSerial = serial.replace(/[^a-z0-9]/g, '');
  const compactQuery = query.replace(/[^a-z0-9]/g, '');
  return compactQuery.length >= 2 && compactSerial.includes(compactQuery);
}
