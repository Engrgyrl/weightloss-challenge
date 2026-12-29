export function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 80) return null;
  return name;
}

export function cleanEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 5 || email.length > 120) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

export function cleanWeight(value: unknown): number | null | undefined {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 50 || n > 800) return undefined;
  return Math.round(n * 100) / 100;
}

export function cleanWeek(value: unknown): 0 | 1 | 2 | 3 | 4 | 5 | 6 | null {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 6) return null;
  return n as 0 | 1 | 2 | 3 | 4 | 5 | 6;
}

export function cleanDrawingWeek(value: unknown): 1 | 2 | 3 | 4 | null {
  const n = typeof value === "number" ? value : Number(value);
  if (n === 1 || n === 2 || n === 3 || n === 4) return n;
  return null;
}

export function cleanWeighInRefs(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const refs = value.trim().replace(/\s+/g, " ");
  if (refs.length < 1 || refs.length > 120) return null;
  if (/[\u0000-\u001f]/.test(refs)) return null;
  return refs;
}

export function cleanFeeDollars(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 1 || n > 500) return null;
  return Math.round(n * 100);
}
