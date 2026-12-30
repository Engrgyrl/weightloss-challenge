type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;
const MAX_KEYS = 500;

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "local";
}

function prune(now: number) {
  if (buckets.size <= MAX_KEYS) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export function tooManyUnlockAttempts(request: Request): boolean {
  const now = Date.now();
  prune(now);
  const current = buckets.get(clientKey(request));
  if (!current || current.resetAt <= now) return false;
  return current.count >= MAX_ATTEMPTS;
}

export function recordUnlockFailure(request: Request): void {
  const now = Date.now();
  prune(now);
  const key = clientKey(request);
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  current.count += 1;
}

export function clearUnlockFailures(request: Request): void {
  buckets.delete(clientKey(request));
}
