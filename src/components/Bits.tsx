import { useId, useState, type ReactNode } from "react";
import {
  PRIORITY_LABEL,
  RISK_LABEL,
  STATUS_LABEL,
  hostLabel,
  type Coverage,
  type Link,
  type Priority,
  type RiskLevel,
  type WorkStatus,
} from "../../shared/schema.ts";
import { IconAlert, IconCheck, IconCopy, IconExternal, IconInfo } from "./Icons.tsx";
import { useToast } from "./Toast.tsx";

export const StatusPill = ({ status }: { status: WorkStatus }) => (
  <span className={`pill s-${status}`}>{STATUS_LABEL[status]}</span>
);

export const PriorityPill = ({ priority }: { priority: Priority }) => (
  <span className={`pill plain p-${priority}`}>{PRIORITY_LABEL[priority]}</span>
);

export const RiskPill = ({ level }: { level: RiskLevel }) => (
  <span className={`pill plain r-${level}`}>{RISK_LABEL[level]} risk</span>
);

const COVERAGE_LABEL: Record<Coverage, string> = {
  covered: "From the handover",
  partial: "Partly covered",
  not_covered: "Not in the handover",
};

export const CoveragePill = ({ coverage }: { coverage: Coverage }) => (
  <span className={`pill c-${coverage}`}>{COVERAGE_LABEL[coverage]}</span>
);

export function ExtLink({ link }: { link: Link }) {
  return (
    <a className="chip-link" href={link.url} target="_blank" rel="noopener noreferrer nofollow" title={link.url}>
      <IconExternal width={14} height={14} />
      <span>{link.label || hostLabel(link.url)}</span>
    </a>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
  id: fixedId,
}: {
  id?: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode;
}) {
  const autoId = useId();
  const id = fixedId ?? autoId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`field ${className ?? ""}`}>
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {hint && <span id={hintId} className="hint">{hint}</span>}
      {error && <span id={errId} className="error-text">{error}</span>}
    </div>
  );
}

export function Notice({
  tone = "warn",
  children,
  actions,
}: {
  tone?: "warn" | "info" | "error";
  children: ReactNode;
  actions?: ReactNode;
}) {
  const Icon = tone === "info" ? IconInfo : IconAlert;
  return (
    <div className={`notice ${tone === "warn" ? "" : tone}`} role={tone === "error" ? "alert" : undefined}>
      <Icon />
      <div className="notice-body">
        {children}
        {actions && <div className="notice-actions">{actions}</div>}
      </div>
    </div>
  );
}

export function CopyField({ value, label, disabled }: { value: string; label: string; disabled?: boolean }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const id = useId();
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast("Copied");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const el = document.getElementById(id) as HTMLInputElement | null;
      el?.select();
      toast("Press Ctrl+C or ⌘C to copy", "error");
    }
  }
  return (
    <div className="copy-field">
      <label htmlFor={id} className="sr-only">{label}</label>
      <input id={id} className="input" readOnly value={value} onFocus={(e) => e.currentTarget.select()} disabled={disabled} />
      <button type="button" className="btn" onClick={copy} disabled={disabled} aria-label={`Copy ${label}`}>
        {copied ? <IconCheck /> : <IconCopy />}
        <span className="hide-xs">{copied ? "Copied" : "Copy"}</span>
      </button>
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <span className="spinner" role="status" aria-label={label} />
  );
}
