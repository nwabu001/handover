/** The private edit key never leaves this device except in the private link the owner copies. */
export interface SavedHandover {
  slug: string;
  key: string;
  title: string;
  ownerName: string;
  returnOn: string | null;
  savedAt: string;
}

const KEYS = "handover:keys:v1";
const DRAFT = "handover:new-draft:v1";

function read<T>(name: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(name);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(name: string, value: unknown) {
  try {
    localStorage.setItem(name, JSON.stringify(value));
  } catch {
    /* storage full or disabled: the private link still works */
  }
}

export function savedHandovers(): SavedHandover[] {
  const all = read<Record<string, SavedHandover>>(KEYS, {});
  return Object.values(all).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function keyFor(slug: string): string | null {
  return read<Record<string, SavedHandover>>(KEYS, {})[slug]?.key ?? null;
}

export function rememberHandover(entry: Omit<SavedHandover, "savedAt">) {
  const all = read<Record<string, SavedHandover>>(KEYS, {});
  all[entry.slug] = { ...entry, savedAt: all[entry.slug]?.savedAt ?? new Date().toISOString() };
  write(KEYS, all);
}

export function forgetHandover(slug: string) {
  const all = read<Record<string, SavedHandover>>(KEYS, {});
  delete all[slug];
  write(KEYS, all);
}

export function loadNewDraft<T>(): T | null {
  return read<T | null>(DRAFT, null);
}

export function saveNewDraft(value: unknown) {
  write(DRAFT, value);
}

export function clearNewDraft() {
  try {
    localStorage.removeItem(DRAFT);
  } catch {
    /* ignore */
  }
}

export function loadAskerName(): string {
  return read<string>("handover:asker", "");
}

export function saveAskerName(name: string) {
  write("handover:asker", name);
}
