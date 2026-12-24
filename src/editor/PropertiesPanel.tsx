import { ChevronRight, Plus, X } from "lucide-react";
import { useState } from "react";
import { readFrontmatter, setProperty, stringList } from "../markdown/frontmatter";
import { promptText } from "../shared/ui/overlayStore";

const LIST_KEYS = new Set(["tags", "aliases", "cssclasses"]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Text input that commits on Enter or blur, not on every keystroke. */
function Field({ value, type = "text", onCommit }: { value: string; type?: string; onCommit: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  return (
    <input
      className="property-input"
      type={type}
      value={draft ?? value}
      placeholder="Empty"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
    />
  );
}

function ListValue({ items, onChange }: { items: string[]; onChange: (items: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const item = draft.trim();
    if (item && !items.includes(item)) onChange([...items, item]);
    setDraft("");
  };
  return (
    <div className="property-list">
      {items.map((item) => (
        <span key={item} className="chip">
          {item}
          <button aria-label={`Remove ${item}`} onClick={() => onChange(items.filter((i) => i !== item))}>
            <X size={11} />
          </button>
        </span>
      ))}
      <input
        className="property-input"
        value={draft}
        placeholder="Add…"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={add}
        onKeyDown={(e) => e.key === "Enter" && add()}
      />
    </div>
  );
}

function Value({ name, value, onChange }: { name: string; value: unknown; onChange: (value: unknown) => void }) {
  if (LIST_KEYS.has(name) || (Array.isArray(value) && value.every((v) => typeof v !== "object"))) {
    return <ListValue items={stringList(value)} onChange={onChange} />;
  }
  if (typeof value === "boolean") {
    return <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />;
  }
  if (typeof value === "number") {
    return <Field type="number" value={String(value)} onCommit={(v) => onChange(v === "" ? null : Number(v))} />;
  }
  if (value !== null && typeof value === "object") return <code>{JSON.stringify(value)}</code>;
  const text = value === null ? "" : String(value);
  return <Field type={DATE.test(text) ? "date" : "text"} value={text} onCommit={onChange} />;
}

export async function addProperty(content: string): Promise<string | null> {
  const name = (await promptText("Property name"))?.trim();
  if (!name || name in readFrontmatter(content).properties) return null;
  return setProperty(content, name, LIST_KEYS.has(name) ? [] : "");
}

export function PropertiesPanel({ content, onChange }: { content: string; onChange: (content: string) => void }) {
  const [open, setOpen] = useState(true);
  const { properties, yaml, error } = readFrontmatter(content);
  if (yaml === null) return null;
  if (error) return <div className="properties error">The frontmatter is not valid YAML. Edit it in source mode.</div>;

  return (
    <div className="properties">
      <button className="properties-title" onClick={() => setOpen(!open)} aria-expanded={open}>
        <ChevronRight size={13} className={open ? "down" : ""} /> Properties
      </button>
      {open && (
        <>
          {Object.entries(properties).map(([name, value]) => (
            <div key={name} className="property">
              <span title={name}>{name}</span>
              <Value name={name} value={value} onChange={(next) => onChange(setProperty(content, name, next))} />
              <button className="icon-btn" title="Remove property" onClick={() => onChange(setProperty(content, name, undefined))}>
                <X size={13} />
              </button>
            </div>
          ))}
          <button
            className="properties-add"
            onClick={async () => {
              const next = await addProperty(content);
              if (next !== null) onChange(next);
            }}
          >
            <Plus size={13} /> Add property
          </button>
        </>
      )}
    </div>
  );
}
