const DAY = 86_400_000;

function parse(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function startOfToday(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}

export function formatDate(date: string | null, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }): string {
  if (!date) return "";
  return parse(date).toLocaleDateString("en-US", opts);
}

export function formatRange(from: string | null, to: string | null): string {
  if (from && to) return `${formatDate(from, { month: "short", day: "numeric" })} to ${formatDate(to, { month: "short", day: "numeric", year: "numeric" })}`;
  if (to) return `Back ${formatDate(to)}`;
  return "";
}

export type AwayState = { kind: "before" | "away" | "back" | "unknown"; label: string; days: number };

export function awayState(from: string | null, to: string | null): AwayState {
  if (!to) return { kind: "unknown", label: "Away", days: 0 };
  const today = startOfToday().getTime();
  const back = parse(to).getTime();
  const start = from ? parse(from).getTime() : null;
  if (start !== null && today < start) {
    const days = Math.round((start - today) / DAY);
    return { kind: "before", label: days === 1 ? "Leaves tomorrow" : `Leaves in ${days} days`, days };
  }
  if (today < back) {
    const days = Math.round((back - today) / DAY);
    return { kind: "away", label: days === 1 ? "Back tomorrow" : `Away · back in ${days} days`, days };
  }
  if (today === back) return { kind: "back", label: "Back today", days: 0 };
  return { kind: "back", label: `Back since ${formatDate(to, { month: "short", day: "numeric" })}`, days: 0 };
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}
