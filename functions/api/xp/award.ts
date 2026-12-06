// Cloudflare Pages Function: POST /api/xp/award
// Enforces IST Daily Caps (Global 1500/day, 450/hr; CBT 750, DPP 400, Mistakes 250, Sprints 200, Games 150),
// idempotency via recentEventKeys[100], and lazy IST ISO-week resets (weekKey).

type XpSourceKey = 'cbt_mock' | 'dpp' | 'mistake_recovery' | 'focus_sprint' | 'study_game';

const SOURCE_CAPS: Record<XpSourceKey, number> = {
  cbt_mock: 750,
  dpp: 400,
  mistake_recovery: 250,
  focus_sprint: 200,
  study_game: 150,
};

const SOURCE_ALIASES: Record<string, XpSourceKey> = {
  cbt_mock: 'cbt_mock',
  dpp: 'dpp',
  mistake_recovery: 'mistake_recovery',
  mistake_retest: 'mistake_recovery',
  focus_sprint: 'focus_sprint',
  pomodoro_sprint: 'focus_sprint',
  study_game: 'study_game',
};

const MIN_ELAPSED_SECONDS: Record<XpSourceKey, number> = {
  cbt_mock: 60,
  dpp: 15,
  mistake_recovery: 12,
  focus_sprint: 60,
  study_game: 15,
};

const GLOBAL_DAILY_CAP = 1500;
const GLOBAL_HOURLY_CAP = 450;

interface EdgeUserLedger {
  istDate: string;
  weekKey: string;
  hourKey: string;
  dailyGlobal: number;
  hourlyGlobal: number;
  bySource: Record<XpSourceKey, number>;
  allTimeXp: number;
  weeklyXp: number;
  recentEventKeys: string[];
}

const edgeLedgers = new Map<string, EdgeUserLedger>();

function getIstParts(): { istDate: string; weekKey: string; hourKey: string } {
  const istMs = Date.now() + 5.5 * 60 * 60 * 1000;
  const d = new Date(istMs);
  const istDate = d.toISOString().slice(0, 10);
  const hourKey = `${istDate}T${String(d.getUTCHours()).padStart(2, '0')}`;
  // ISO week calculation in IST
  const tmp = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const weekKey = `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  return { istDate, weekKey, hourKey };
}

function resolveTierName(xp: number): string {
  if (xp >= 35000) return 'AIR Legend';
  if (xp >= 17500) return 'Topper';
  if (xp >= 8500) return 'Vanguard';
  if (xp >= 3500) return 'Contender';
  if (xp >= 1000) return 'Scholar';
  return 'Spark';
}

const FIREBASE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface CachedJwks {
  keys: Array<JsonWebKey & { kid?: string }>;
  expiresAt: number;
}

let cachedFirebaseJwks: CachedJwks | null = null;

function decodeBase64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(input: string): T | null {
  try {
    const text = new TextDecoder().decode(decodeBase64UrlToBytes(input));
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function fetchFirebaseJwks(): Promise<Array<JsonWebKey & { kid?: string }> | null> {
  if (cachedFirebaseJwks && Date.now() < cachedFirebaseJwks.expiresAt) {
    return cachedFirebaseJwks.keys;
  }
  try {
    const resp = await fetch(FIREBASE_JWK_URL);
    if (!resp.ok) return null;
    const data = (await resp.json()) as { keys?: Array<JsonWebKey & { kid?: string }> };
    if (!Array.isArray(data.keys)) return null;
    cachedFirebaseJwks = { keys: data.keys, expiresAt: Date.now() + 30 * 60 * 1000 };
    return data.keys;
  } catch {
    return null;
  }
}

async function verifyFirebaseBearerToken(
  request: Request,
  expectedProjectId?: string
): Promise<{ provided: boolean; ok: boolean; uid: string | null; error?: string }> {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization') || '';
  if (!authHeader.trim()) {
    return { provided: false, ok: true, uid: null };
  }
  if (!authHeader.startsWith('Bearer ')) {
    return { provided: true, ok: false, uid: null, error: 'Malformed Authorization header.' };
  }

  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { provided: true, ok: false, uid: null, error: 'Invalid Firebase JWT structure.' };
  }

  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(parts[0]);
  const payload = decodeBase64UrlJson<{
    sub?: string;
    user_id?: string;
    aud?: string;
    iss?: string;
    exp?: number;
  }>(parts[1]);

  if (!header || !payload || header.alg !== 'RS256' || !header.kid) {
    return { provided: true, ok: false, uid: null, error: 'Unsupported Firebase JWT header.' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp < nowSec - 60) {
    return { provided: true, ok: false, uid: null, error: 'Firebase session token expired.' };
  }

  const sub = String(payload.sub || payload.user_id || '').trim();
  if (!sub || sub.length > 128) {
    return { provided: true, ok: false, uid: null, error: 'Firebase JWT missing subject uid.' };
  }

  if (expectedProjectId) {
    const expectedIss = `https://securetoken.google.com/${expectedProjectId}`;
    if (payload.aud !== expectedProjectId || payload.iss !== expectedIss) {
      return { provided: true, ok: false, uid: null, error: 'Firebase JWT project mismatch.' };
    }
  } else if (payload.iss && !payload.iss.startsWith('https://securetoken.google.com/')) {
    return { provided: true, ok: false, uid: null, error: 'Untrusted JWT issuer.' };
  }

  const jwks = await fetchFirebaseJwks();
  if (jwks) {
    const jwk = jwks.find((k) => k.kid === header.kid);
    if (!jwk) {
      return { provided: true, ok: false, uid: null, error: 'Unknown Firebase signing key.' };
    }
    try {
      const cryptoKey = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
      );
      const dataBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
      const sigBytes = decodeBase64UrlToBytes(parts[2]);
      const sigBuffer = new Uint8Array(sigBytes).buffer;
      const validSig = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, sigBuffer, dataBytes);
      if (!validSig) {
        return { provided: true, ok: false, uid: null, error: 'Invalid Firebase JWT signature.' };
      }
    } catch {
      return { provided: true, ok: false, uid: null, error: 'Failed to verify Firebase JWT signature.' };
    }
  }

  return { provided: true, ok: true, uid: sub };
}

export async function onRequestPost(context: {
  request: Request;
  env?: Record<string, string | undefined>;
}): Promise<Response> {
  const jwtCheck = await verifyFirebaseBearerToken(
    context.request,
    context.env?.FIREBASE_PROJECT_ID?.trim() || undefined
  );
  if (jwtCheck.provided && !jwtCheck.ok) {
    return Response.json({ ok: false, error: jwtCheck.error || 'Unauthorized Firebase JWT.' }, { status: 401 });
  }

  const body = (await context.request.json().catch(() => ({}))) as Record<string, unknown>;
  const uid = (jwtCheck.uid || String(body.uid ?? '')).trim().slice(0, 96);
  const source = SOURCE_ALIASES[String(body.source ?? '').trim()];
  const requestedXp = Math.max(0, Math.min(750, Math.round(Number(body.requestedXp) || 0)));
  const elapsedSeconds = Math.max(0, Number(body.elapsedSeconds) || 0);
  const accuracyPercent = Math.max(0, Math.min(100, Number(body.accuracyPercent ?? 100)));
  const streakDays = Math.max(0, Math.min(365, Number(body.streakDays ?? 0)));
  const eventKey = String(body.eventKey ?? body.eventId ?? '').trim().slice(0, 120);

  if (!uid || !source) {
    return Response.json({ ok: false, error: 'Valid uid and XP source are required.' }, { status: 400 });
  }

  const { istDate, weekKey, hourKey } = getIstParts();
  let ledger = edgeLedgers.get(uid);
  if (!ledger) {
    ledger = {
      istDate,
      weekKey,
      hourKey,
      dailyGlobal: 0,
      hourlyGlobal: 0,
      bySource: {
        cbt_mock: 0,
        dpp: 0,
        mistake_recovery: 0,
        focus_sprint: 0,
        study_game: 0,
      },
      allTimeXp: 0,
      weeklyXp: 0,
      recentEventKeys: [],
    };
    edgeLedgers.set(uid, ledger);
  }

  // Lazy IST daily, hourly & weekly resets
  if (ledger.istDate !== istDate) {
    ledger.istDate = istDate;
    ledger.dailyGlobal = 0;
    ledger.bySource = {
      cbt_mock: 0,
      dpp: 0,
      mistake_recovery: 0,
      focus_sprint: 0,
      study_game: 0,
    };
  }
  if (ledger.hourKey !== hourKey) {
    ledger.hourKey = hourKey;
    ledger.hourlyGlobal = 0;
  }
  if (ledger.weekKey !== weekKey) {
    ledger.weekKey = weekKey;
    ledger.weeklyXp = 0;
  }

  const sourceCap = SOURCE_CAPS[source];

  // Anti-cheat checks
  if (elapsedSeconds < MIN_ELAPSED_SECONDS[source]) {
    return Response.json({
      ok: true,
      awardedXp: 0,
      warmupMode: false,
      dailySourceTotal: ledger.bySource[source],
      dailySourceCap: sourceCap,
      dailyGlobalTotal: ledger.dailyGlobal,
      dailyGlobalCap: GLOBAL_DAILY_CAP,
      allTimeXp: ledger.allTimeXp,
      weeklyXp: ledger.weeklyXp,
      tierName: resolveTierName(ledger.allTimeXp),
      weekKey,
      reason: 'Completion too fast for XP verification.',
    });
  }

  if (source === 'study_game' && accuracyPercent < 60) {
    return Response.json({
      ok: true,
      awardedXp: 0,
      warmupMode: false,
      dailySourceTotal: ledger.bySource[source],
      dailySourceCap: sourceCap,
      dailyGlobalTotal: ledger.dailyGlobal,
      dailyGlobalCap: GLOBAL_DAILY_CAP,
      allTimeXp: ledger.allTimeXp,
      weeklyXp: ledger.weeklyXp,
      tierName: resolveTierName(ledger.allTimeXp),
      weekKey,
      reason: 'Reach at least 60% accuracy to earn verified Study Game XP.',
    });
  }

  if (eventKey && ledger.recentEventKeys.includes(eventKey)) {
    return Response.json({
      ok: true,
      awardedXp: 0,
      warmupMode: ledger.bySource[source] >= sourceCap,
      dailySourceTotal: ledger.bySource[source],
      dailySourceCap: sourceCap,
      dailyGlobalTotal: ledger.dailyGlobal,
      dailyGlobalCap: GLOBAL_DAILY_CAP,
      allTimeXp: ledger.allTimeXp,
      weeklyXp: ledger.weeklyXp,
      tierName: resolveTierName(ledger.allTimeXp),
      weekKey,
      reason: 'Duplicate event ignored (idempotent).',
    });
  }

  // Streak multiplier (+10% for 3d+, +15% for 7d+, +25% for 21d+) on study activities
  const multiplier =
    source === 'study_game'
      ? 1
      : streakDays >= 21
        ? 1.25
        : streakDays >= 7
          ? 1.15
          : streakDays >= 3
            ? 1.1
            : 1;
  const boosted = Math.round(requestedXp * multiplier);

  const remGlobal = Math.max(0, GLOBAL_DAILY_CAP - ledger.dailyGlobal);
  const remHourly = Math.max(0, GLOBAL_HOURLY_CAP - ledger.hourlyGlobal);
  const remSource = Math.max(0, sourceCap - ledger.bySource[source]);
  const awardedXp = Math.max(0, Math.min(boosted, remGlobal, remHourly, remSource));

  if (eventKey) {
    ledger.recentEventKeys.push(eventKey);
    if (ledger.recentEventKeys.length > 100) {
      ledger.recentEventKeys.shift();
    }
  }

  ledger.dailyGlobal += awardedXp;
  ledger.hourlyGlobal += awardedXp;
  ledger.bySource[source] += awardedXp;
  ledger.allTimeXp += awardedXp;
  ledger.weeklyXp += awardedXp;

  const warmupMode = ledger.bySource[source] >= sourceCap;
  return Response.json({
    ok: true,
    awardedXp,
    warmupMode,
    dailySourceTotal: ledger.bySource[source],
    dailySourceCap: sourceCap,
    dailyGlobalTotal: ledger.dailyGlobal,
    dailyGlobalCap: GLOBAL_DAILY_CAP,
    allTimeXp: ledger.allTimeXp,
    weeklyXp: ledger.weeklyXp,
    tierName: resolveTierName(ledger.allTimeXp),
    weekKey,
    reason: warmupMode ? 'Daily cap reached — Warmup Mode active.' : undefined,
  });
}
