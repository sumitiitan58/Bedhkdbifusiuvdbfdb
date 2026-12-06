import { ADMIN_EMAILS, auth } from '../firebase/config';
import type { StudentCohortId } from '../types';

const AUTHORIZED_ADMIN_EMAIL_SET = new Set<string>(
  ADMIN_EMAILS.map((email) => email.trim().toLowerCase())
);

/**
 * Checks whether an email address belongs to the strictly authorized
 * PrepsKM administrator Gmail allowlist.
 */
export function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return AUTHORIZED_ADMIN_EMAIL_SET.has(email.trim().toLowerCase());
}

/**
 * Defense-in-depth client guard enforced before any content management write
 * or PDF upload. Backed server-side by Firestore Security Rules (`isAdmin()`).
 */
export function assertAuthorizedAdminSession(): void {
  const user = auth.currentUser;
  if (!user || !user.email || !isAuthorizedAdminEmail(user.email)) {
    throw new Error(
      'Unauthorized: Content management and PDF uploads are restricted exclusively to authorized Admin Gmail accounts.'
    );
  }
}

export interface DropperSyncResult {
  cohorts: StudentCohortId[];
  mirroredLabels: string[];
}

/**
 * Automatically synchronizes and mirrors study materials, notes, formula sheets,
 * chapters, and DPPs between standard Class 11th/12th tracks and their corresponding
 * Dropper batch repositories without requiring duplicate uploads.
 *
 * Strict track isolation is preserved:
 * - Class 11/12 JEE  <->  JEE Dropper (never leaks into NEET/Boards)
 * - Class 11/12 NEET <->  NEET Dropper (never leaks into JEE/Boards)
 */
export function expandWithDropperMirror(
  cohorts: StudentCohortId[],
  chapterCohorts?: StudentCohortId[]
): DropperSyncResult {
  const result = new Set<StudentCohortId>(cohorts.filter(Boolean));
  const mirroredLabels: string[] = [];

  const hasStdJee = result.has('class-11-jee') || result.has('class-12-jee');
  const hasJeeDropper = result.has('jee-dropper');
  const hasStdNeet = result.has('class-11-neet') || result.has('class-12-neet');
  const hasNeetDropper = result.has('neet-dropper');

  // Forward mirror: Class 11/12 -> Dropper
  if (hasStdJee && !hasJeeDropper) {
    result.add('jee-dropper');
    mirroredLabels.push('JEE Dropper');
  }
  if (hasStdNeet && !hasNeetDropper) {
    result.add('neet-dropper');
    mirroredLabels.push('NEET Dropper');
  }

  // Reverse mirror: Dropper -> matching standard Class 11th / 12th track (based on chapter cohort)
  if (hasJeeDropper && !hasStdJee && Array.isArray(chapterCohorts)) {
    if (chapterCohorts.includes('class-11-jee')) {
      result.add('class-11-jee');
      mirroredLabels.push('Class 11 JEE');
    }
    if (chapterCohorts.includes('class-12-jee')) {
      result.add('class-12-jee');
      mirroredLabels.push('Class 12 JEE');
    }
  }

  if (hasNeetDropper && !hasStdNeet && Array.isArray(chapterCohorts)) {
    if (chapterCohorts.includes('class-11-neet')) {
      result.add('class-11-neet');
      mirroredLabels.push('Class 11 NEET');
    }
    if (chapterCohorts.includes('class-12-neet')) {
      result.add('class-12-neet');
      mirroredLabels.push('Class 12 NEET');
    }
  }

  return {
    cohorts: Array.from(result),
    mirroredLabels,
  };
}

/**
 * Evaluates whether a chapter, material, or DPP belongs to a selected cohort,
 * automatically mirroring Class 11th & 12th JEE/NEET content into the matching
 * Dropper repository while maintaining strict isolation across streams.
 */
export function cohortMatchesWithDropperSync(
  itemCohorts: string[] | undefined,
  selectedCohort: string
): boolean {
  if (!selectedCohort || selectedCohort === 'all') return true;
  if (!Array.isArray(itemCohorts) || itemCohorts.length === 0) return false;
  if (itemCohorts.includes(selectedCohort)) return true;

  if (selectedCohort === 'jee-dropper') {
    return itemCohorts.includes('class-11-jee') || itemCohorts.includes('class-12-jee');
  }
  if (selectedCohort === 'neet-dropper') {
    return itemCohorts.includes('class-11-neet') || itemCohorts.includes('class-12-neet');
  }
  return false;
}
