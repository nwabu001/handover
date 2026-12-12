import { useState, type ReactNode } from "react";
import { cleanUrl, hostLabel, type Link } from "../../shared/schema.ts";
import { Field } from "./Bits.tsx";
import { IconDown, IconPlus, IconTrash, IconUp } from "./Icons.tsx";

export type FieldDef<T> = {
  key: keyof T & string;
  label: string;
  kind: "text" | "textarea" | "select" | "lines" | "links";
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
  hint?: string;
  wide?: boolean;
  max?: number;
  list?: string; // datalist id for people suggestions
};

/** Parses "Label https://url" lines into links. */
export function parseLinks(text: string): Link[] {
  const out: Link[] = [];
  for (const line of text.split("\n")) {
    const m = /(https?:\/\/\S+|www\.\S+)/i.exec(line);
    if (!m) continue;
    const url = cleanUrl(m[1].replace(/[),.;]+$/, ""));
    if (!url) continue;
    const label = line.replace(m[1], "").replace(/[-–:|]+\s*$/, "").trim() || hostLabel(url);
    out.push({ label: label.slice(0, 160), url });
  }
  return out;
}

export const linksToText = (links: Link[]) => links.map((l) => `${l.label} ${l.url}`).join("\n");

function LinesField({
  label,
  hint,
  initial,
  onChange,
  parse,
  placeholder,
}: {
  label: string;
  hint?: string;
  initial: string;
  onChange: (text: string) => void;
  parse?: boolean;
  placeholder?: string;
}) {
  const [text, setText] = useState(initial);
  return (
    <Field label={label} hint={hint}>
      {(p) => (
        <textarea
          {...p}
          className="textarea"
          rows={Math.min(8, Math.max(2, text.split("\n").length + (parse ? 0 : 1)))}
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value);
            onChange(e.target.value);
          }}
        />
      )}
    </Field>
  );
}

export function ListEditor<T extends { id: string }>({
  items,
  onChange,
  fields,
  make,
  itemLabel,
  addLabel,
  emptyText,
  version,
  max = 25,
}: {
  items: T[];
  onChange: (items: T[]) => void;
  fields: FieldDef<T>[];
  make: () => T;
  itemLabel: (item: T, index: number) => string;
  addLabel: string;
  emptyText: ReactNode;
  version: number;
  max?: number;
}) {
  const update = (index: number, patch: Partial<T>) => onChange(items.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  const move = (index: number, dir: -1 | 1) => {
    const next = [...items];
    const [it] = next.splice(index, 1);
    next.splice(index + dir, 0, it);
    onChange(next);
  };

  return (
    <div>
      {items.length === 0 && <div className="empty-hint">{emptyText}</div>}
      {items.map((item, index) => (
        <div className="item-editor" key={`${item.id}-${version}`}>
          <div className="item-editor-head">
            <span className="item-index">{itemLabel(item, index)}</span>
            <div className="item-tools">
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => move(index, -1)} disabled={index === 0} aria-label={`Move ${itemLabel(item, index)} up`}>
                <IconUp width={16} height={16} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => move(index, 1)} disabled={index === items.length - 1} aria-label={`Move ${itemLabel(item, index)} down`}>
                <IconDown width={16} height={16} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => onChange(items.filter((_, i) => i !== index))} aria-label={`Remove ${itemLabel(item, index)}`}>
                <IconTrash width={16} height={16} />
              </button>
            </div>
          </div>
          <div className="grid-2">
            {fields.map((f) => {
              const value = item[f.key] as unknown;
              const wrap = (node: ReactNode) => (
                <div key={f.key} style={f.wide ? { gridColumn: "1 / -1" } : undefined}>{node}</div>
              );
              if (f.kind === "lines") {
                return wrap(
                  <LinesField
                    label={f.label}
                    hint={f.hint ?? "One per line"}
                    placeholder={f.placeholder}
                    initial={(value as string[]).join("\n")}
                    onChange={(t) => update(index, { [f.key]: t.split("\n").map((s) => s.trim()).filter(Boolean) } as Partial<T>)}
                  />,
                );
              }
              if (f.kind === "links") {
                return wrap(
                  <LinesField
                    label={f.label}
                    parse
                    hint={f.hint ?? "One per line: a name, then the link"}
                    placeholder="Rollout plan https://…"
                    initial={linksToText(value as Link[])}
                    onChange={(t) => update(index, { [f.key]: parseLinks(t) } as Partial<T>)}
                  />,
                );
              }
              return wrap(
                <Field label={f.label} hint={f.hint}>
                  {(p) =>
                    f.kind === "select" ? (
                      <select {...p} className="select" value={String(value)} onChange={(e) => update(index, { [f.key]: e.target.value } as Partial<T>)}>
                        {f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    ) : f.kind === "textarea" ? (
                      <textarea {...p} className="textarea" rows={3} maxLength={f.max} placeholder={f.placeholder} value={String(value ?? "")} onChange={(e) => update(index, { [f.key]: e.target.value } as Partial<T>)} />
                    ) : (
                      <input {...p} className="input" maxLength={f.max} placeholder={f.placeholder} list={f.list} value={String(value ?? "")} onChange={(e) => update(index, { [f.key]: e.target.value } as Partial<T>)} />
                    )
                  }
                </Field>,
              );
            })}
          </div>
        </div>
      ))}
      <button type="button" className="btn btn-sm" style={{ marginTop: 12 }} onClick={() => onChange([...items, make()])} disabled={items.length >= max}>
        <IconPlus width={16} height={16} /> {addLabel}
      </button>
    </div>
  );
}
