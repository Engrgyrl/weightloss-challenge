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

export function cleanIsoDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return value;
}

export function cleanCutoffTime(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return `${match[1]}:${match[2]}`;
}

export function cleanWeekDateOverrides(value: unknown): Partial<Record<0 | 1 | 2 | 3 | 4 | 5 | 6, string>> | null {
  if (value == null) return {};
  if (typeof value !== "object" || Array.isArray(value)) return null;
  const overrides: Partial<Record<0 | 1 | 2 | 3 | 4 | 5 | 6, string>> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const week = cleanWeek(key);
    if (week == null) return null;
    if (raw == null || raw === "") continue;
    const date = cleanIsoDate(raw);
    if (!date) return null;
    overrides[week] = date;
  }
  return overrides;
}

export function cleanFeeDollars(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 1 || n > 500) return null;
  return Math.round(n * 100);
}
