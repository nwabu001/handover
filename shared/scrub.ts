/**
 * Removes things that look like secrets before notes leave the browser or
 * reach the AI: passwords, API keys, tokens and private keys. Handover pages
 * are shared by link, so they should never carry credentials.
 */

const PATTERNS: Array<{ re: RegExp; replace: string | ((...m: string[]) => string) }> = [
  // PEM private keys
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, replace: "[private key removed]" },
  // "password: xyz", "pwd = xyz", "passcode xyz", "pin: 1234"
  {
    re: /\b(password|passwd|pwd|passcode|pin|secret|api[_ -]?key|access[_ -]?token|auth[_ -]?token|client[_ -]?secret)\b(\s*(?:is|:|=|-)\s*)(\S+)/gi,
    replace: (_m: string, label: string, sep: string) => `${label}${sep}[removed]`,
  },
  // Common provider key shapes
  { re: /\b(sk|pk|rk)_(live|test)_[A-Za-z0-9]{10,}\b/g, replace: "[key removed]" },
  { re: /\bsk-[A-Za-z0-9_-]{16,}\b/g, replace: "[key removed]" },
  { re: /\bAKIA[0-9A-Z]{16}\b/g, replace: "[key removed]" },
  { re: /\bgh[pousr]_[A-Za-z0-9]{30,}\b/g, replace: "[token removed]" },
  { re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g, replace: "[token removed]" },
  { re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, replace: "[token removed]" },
  // Credentials inside URLs: https://user:pass@host
  { re: /(https?:\/\/)[^\s/:@]+:[^\s/@]+@/g, replace: "$1" },
];

export function scrubSecrets(text: string): { text: string; removed: number } {
  let removed = 0;
  let out = text;
  for (const { re, replace } of PATTERNS) {
    out = out.replace(re, (...args: string[]) => {
      removed++;
      if (typeof replace === "function") return replace(...args);
      return replace.replace(/\$1/g, args[1] ?? "");
    });
  }
  return { text: out, removed };
}
