/** Handover mark: an "H" whose crossbar is an arrow, passing work from one side to the other. */
export function LogoMark({ title }: { title?: string }) {
  return (
    <svg viewBox="0 0 32 32" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <rect width="32" height="32" rx="9" fill="#1d5c48" />
      <path d="M10 8.5v15M22 8.5v15" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M10 16h8.2" stroke="#e3a03a" strokeWidth="3" strokeLinecap="round" />
      <path d="M15.2 12.6 18.6 16l-3.4 3.4" stroke="#e3a03a" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
