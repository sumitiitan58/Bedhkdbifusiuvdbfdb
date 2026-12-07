import crypto from 'crypto';

export const PRESIGN_EXPIRY_SECONDS = 15 * 60; // 15-minute expiration window
export const MIN_CHUNK_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_CHUNK_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const DEFAULT_CHUNK_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB (safely below Vercel/Cloud Run 413 limits)

export interface GcsCredentialsConfig {
  bucketName: string;
  clientEmail: string;
  privateKeyPem: string;
}

export interface SignedChunkTarget {
  partIndex: number;
  startByte: number;
  endByte: number;
  contentLength: number;
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAtIso: string;
  provider: 'gcs-v4' | 'signed-local-stream';
}

const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

export function getIngestionSigningSecret(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.INGESTION_SIGNING_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SIGNING_SECRET;
}

export function getGcsConfig(env: NodeJS.ProcessEnv = process.env): GcsCredentialsConfig | null {
  const bucketName = env.GCS_BUCKET_NAME?.trim();
  const clientEmail = env.GCS_CLIENT_EMAIL?.trim();
  const rawKey = env.GCS_PRIVATE_KEY?.trim();
  if (!bucketName || !clientEmail || !rawKey) return null;

  const privateKeyPem = rawKey.replace(/\\n/g, '\n');
  if (!privateKeyPem.includes('BEGIN PRIVATE KEY') && !privateKeyPem.includes('BEGIN RSA PRIVATE KEY')) {
    return null;
  }

  return {
    bucketName,
    clientEmail,
    privateKeyPem,
  };
}

/**
 * Computes deterministic 5MB–10MB chunk byte ranges for any file size.
 * Files smaller than chunkSize produce a single exact-sized chunk (part 0).
 */
export function computeChunkPlan(
  totalBytes: number,
  requestedChunkSize: number = DEFAULT_CHUNK_SIZE_BYTES
): Array<{ partIndex: number; startByte: number; endByte: number; contentLength: number }> {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) {
    throw new Error('File size must be a positive integer.');
  }

  const chunkSize = Math.max(
    MIN_CHUNK_SIZE_BYTES,
    Math.min(MAX_CHUNK_SIZE_BYTES, Math.floor(requestedChunkSize || DEFAULT_CHUNK_SIZE_BYTES))
  );

  const chunks: Array<{
    partIndex: number;
    startByte: number;
    endByte: number;
    contentLength: number;
  }> = [];

  let offset = 0;
  let partIndex = 0;
  while (offset < totalBytes) {
    const endByte = Math.min(totalBytes, offset + chunkSize);
    chunks.push({
      partIndex,
      startByte: offset,
      endByte,
      contentLength: endByte - offset,
    });
    offset = endByte;
    partIndex += 1;
  }

  return chunks;
}

function encodeRfc3986(input: string): string {
  return encodeURIComponent(input).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function formatAmzDate(date: Date): { datestamp: string; amzDate: string } {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mi = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return {
    datestamp: `${yyyy}${mm}${dd}`,
    amzDate: `${yyyy}${mm}${dd}T${hh}${mi}${ss}Z`,
  };
}

/**
 * Generates an authentic Google Cloud Storage V4 Signed URL (GOOG4-RSA-SHA256)
 * with a strict 15-minute (900s) expiration window using native Node crypto.
 */
export function generateGcsV4SignedPutUrl(params: {
  config: GcsCredentialsConfig;
  objectPath: string;
  contentType: string;
  expiresSeconds?: number;
  now?: Date;
}): { url: string; expiresAtIso: string; requiredHeaders: Record<string, string> } {
  const { config, objectPath, contentType, now = new Date() } = params;
  const expiresSeconds = Math.max(
    60,
    Math.min(PRESIGN_EXPIRY_SECONDS, Math.floor(params.expiresSeconds ?? PRESIGN_EXPIRY_SECONDS))
  );

  const host = 'storage.googleapis.com';
  const cleanObjectPath = objectPath.replace(/^\/+/, '');
  const canonicalUri = `/${encodeRfc3986(config.bucketName)}/${cleanObjectPath
    .split('/')
    .map(encodeRfc3986)
    .join('/')}`;

  const { datestamp, amzDate } = formatAmzDate(now);
  const credentialScope = `${datestamp}/auto/storage/goog4_request`;
  const credential = `${config.clientEmail}/${credentialScope}`;

  const signedHeaders = 'content-type;host';
  const queryEntries: Array<[string, string]> = [
    ['X-Goog-Algorithm', 'GOOG4-RSA-SHA256'],
    ['X-Goog-Credential', credential],
    ['X-Goog-Date', amzDate],
    ['X-Goog-Expires', String(expiresSeconds)],
    ['X-Goog-SignedHeaders', signedHeaders],
  ];
  queryEntries.sort(([a], [b]) => a.localeCompare(b));

  const canonicalQueryString = queryEntries
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&');

  const canonicalHeaders = `content-type:${contentType}\nhost:${host}\n`;
  const canonicalRequest = [
    'PUT',
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const hashedCanonicalRequest = crypto
    .createHash('sha256')
    .update(canonicalRequest)
    .digest('hex');

  const stringToSign = [
    'GOOG4-RSA-SHA256',
    amzDate,
    credentialScope,
    hashedCanonicalRequest,
  ].join('\n');

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(stringToSign);
  signer.end();
  const signatureHex = signer.sign(config.privateKeyPem, 'hex');

  const url = `https://${host}${canonicalUri}?${canonicalQueryString}&X-Goog-Signature=${signatureHex}`;
  const expiresAtIso = new Date(now.getTime() + expiresSeconds * 1000).toISOString();

  return {
    url,
    expiresAtIso,
    requiredHeaders: {
      'Content-Type': contentType,
    },
  };
}

/**
 * Generates an HMAC-SHA256 signed pre-signed chunk PUT URL bound to
 * (uploadId, partIndex, expectedBytes, exp) with a 15-minute expiry window.
 */
export function signChunkStreamUrl(params: {
  uploadId: string;
  partIndex: number;
  expectedBytes: number;
  expiresSeconds?: number;
  nowMs?: number;
  secret?: string;
}): { url: string; exp: number; sig: string; expiresAtIso: string } {
  const expiresSeconds = Math.max(
    60,
    Math.min(PRESIGN_EXPIRY_SECONDS, Math.floor(params.expiresSeconds ?? PRESIGN_EXPIRY_SECONDS))
  );
  const nowMs = params.nowMs ?? Date.now();
  const exp = Math.floor(nowMs / 1000) + expiresSeconds;
  const secret = params.secret ?? getIngestionSigningSecret();

  const payload = `${params.uploadId}:${params.partIndex}:${params.expectedBytes}:${exp}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  const url = `/api/ingestion/chunks/${encodeURIComponent(params.uploadId)}/${params.partIndex}?exp=${exp}&len=${params.expectedBytes}&sig=${sig}`;
  return {
    url,
    exp,
    sig,
    expiresAtIso: new Date(exp * 1000).toISOString(),
  };
}

/**
 * Verifies an HMAC-SHA256 pre-signed chunk URL in constant time,
 * rejecting expired or tampered requests.
 */
export function verifyChunkStreamSignature(params: {
  uploadId: string;
  partIndex: number;
  expectedBytes: number;
  exp: number;
  sig: string;
  nowMs?: number;
  secret?: string;
}): { ok: boolean; reason?: string } {
  const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000);
  if (!Number.isFinite(params.exp) || params.exp < nowSec) {
    return { ok: false, reason: 'Pre-signed chunk URL has expired (15-minute window exceeded).' };
  }
  if (!params.sig || !/^[a-f0-9]{64}$/i.test(params.sig)) {
    return { ok: false, reason: 'Missing or malformed pre-signed chunk signature.' };
  }
  const secret = params.secret ?? getIngestionSigningSecret();
  const payload = `${params.uploadId}:${params.partIndex}:${params.expectedBytes}:${params.exp}`;
  const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  const a = Buffer.from(params.sig.toLowerCase(), 'hex');
  const b = Buffer.from(expectedSig.toLowerCase(), 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'Invalid pre-signed chunk signature.' };
  }

  return { ok: true };
}

/**
 * Generates an HMAC-SHA256 signed asset download URL so assembled files stream
 * safely without exposing filesystem paths.
 */
export function signAssetAccessToken(assetId: string, secret?: string): string {
  const key = secret ?? getIngestionSigningSecret();
  return crypto.createHmac('sha256', key).update(`asset:${assetId}`).digest('hex').slice(0, 32);
}

export function verifyAssetAccessToken(assetId: string, token: string, secret?: string): boolean {
  if (!token || !/^[a-f0-9]{32}$/i.test(token)) return false;
  const expected = signAssetAccessToken(assetId, secret);
  const a = Buffer.from(token.toLowerCase(), 'hex');
  const b = Buffer.from(expected.toLowerCase(), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Builds the complete list of pre-signed chunk PUT targets (GCS V4 when configured,
 * or HMAC-signed streaming chunk endpoints in preview/self-hosted mode).
 */
export function buildPresignedChunkTargets(params: {
  uploadId: string;
  objectPrefix: string;
  totalBytes: number;
  chunkSizeBytes?: number;
  env?: NodeJS.ProcessEnv;
  now?: Date;
}): {
  provider: 'gcs-v4' | 'signed-local-stream';
  expiresAtIso: string;
  chunks: SignedChunkTarget[];
} {
  const env = params.env ?? process.env;
  const now = params.now ?? new Date();
  const gcs = getGcsConfig(env);
  const plan = computeChunkPlan(params.totalBytes, params.chunkSizeBytes);

  if (gcs) {
    const chunks: SignedChunkTarget[] = plan.map((part) => {
      const objectPath = `${params.objectPrefix.replace(/^\/+|\/+$/g, '')}/${params.uploadId}/part_${String(part.partIndex).padStart(4, '0')}`;
      const signed = generateGcsV4SignedPutUrl({
        config: gcs,
        objectPath,
        contentType: 'application/octet-stream',
        expiresSeconds: PRESIGN_EXPIRY_SECONDS,
        now,
      });
      return {
        ...part,
        uploadUrl: signed.url,
        method: 'PUT',
        headers: signed.requiredHeaders,
        expiresAtIso: signed.expiresAtIso,
        provider: 'gcs-v4',
      };
    });

    return {
      provider: 'gcs-v4',
      expiresAtIso: chunks[0]?.expiresAtIso ?? new Date(now.getTime() + PRESIGN_EXPIRY_SECONDS * 1000).toISOString(),
      chunks,
    };
  }

  const chunks: SignedChunkTarget[] = plan.map((part) => {
    const signed = signChunkStreamUrl({
      uploadId: params.uploadId,
      partIndex: part.partIndex,
      expectedBytes: part.contentLength,
      expiresSeconds: PRESIGN_EXPIRY_SECONDS,
      nowMs: now.getTime(),
      secret: getIngestionSigningSecret(env),
    });
    return {
      ...part,
      uploadUrl: signed.url,
      method: 'PUT',
      headers: {
        'Content-Type': 'application/octet-stream',
      },
      expiresAtIso: signed.expiresAtIso,
      provider: 'signed-local-stream',
    };
  });

  return {
    provider: 'signed-local-stream',
    expiresAtIso: chunks[0]?.expiresAtIso ?? new Date(now.getTime() + PRESIGN_EXPIRY_SECONDS * 1000).toISOString(),
    chunks,
  };
}
