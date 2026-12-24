/** A keyboard-driven list with a filter box, behind the palette and switchers. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Modal } from "./Modal";

export interface PickerEvent {
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  button: number;
}

export function Picker<T>({ placeholder, items, render, keyOf, onPick, onClose, footer }: {
  placeholder: string;
  /** Returns the matches for the typed text, best first. */
  items: (query: string) => T[];
  render: (item: T) => ReactNode;
  keyOf: (item: T) => string;
  /** `item` is undefined when Enter is pressed with no match. */
  onPick: (item: T | undefined, query: string, event: PickerEvent) => void;
  onClose: () => void;
  footer?: string;
}) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const matches = useMemo(() => items(query), [query]);

  useEffect(() => {
    list.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const pick = (item: T | undefined, event: PickerEvent) => {
    onClose();
    onPick(item, query, event);
  };

  return (
    <Modal onClose={onClose} className="picker">
      <input
        className="input"
        autoFocus
        spellCheck={false}
        placeholder={placeholder}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setIndex(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const step = e.key === "ArrowDown" ? 1 : -1;
            setIndex((i) => (i + step + matches.length) % Math.max(1, matches.length));
          } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            pick(e.shiftKey ? undefined : matches[index], { ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, button: 0 });
          }
        }}
      />
      <ul ref={list}>
        {matches.map((item, i) => (
          <li key={keyOf(item)}>
            <button className={i === index ? "selected" : ""} onMouseMove={() => setIndex(i)} onClick={(e) => pick(item, e)}>
              {render(item)}
            </button>
          </li>
        ))}
        {!matches.length && <li className="empty-hint">No matches</li>}
      </ul>
      {footer && <footer>{footer}</footer>}
    </Modal>
  );
}
