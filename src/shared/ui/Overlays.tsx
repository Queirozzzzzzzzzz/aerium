import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Modal } from "./Modal";
import { closeMenu, useOverlays } from "./overlayStore";

function DialogView() {
  const dialog = useOverlays((s) => s.dialog);
  const [value, setValue] = useState("");

  useEffect(() => setValue(dialog?.input?.value ?? ""), [dialog]);
  if (!dialog) return null;

  const error = dialog.input?.validate?.(value) ?? null;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!error) dialog.resolve(dialog.input ? value : "ok");
  };

  return (
    <Modal onClose={() => dialog.resolve(null)}>
      <h2>{dialog.title}</h2>
      {dialog.message && <p>{dialog.message}</p>}
      <form onSubmit={submit} style={{ display: "contents" }}>
        {dialog.input && (
          <input
            className="input"
            autoFocus
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
        )}
        {error && value !== dialog.input?.value && <p>{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => dialog.resolve(null)}>
            Cancel
          </button>
          <button
            type="submit"
            className={`btn ${dialog.danger ? "btn-danger" : "btn-primary"}`}
            autoFocus={!dialog.input}
            disabled={Boolean(error)}
          >
            {dialog.confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ContextMenu() {
  const menu = useOverlays((s) => s.menu);
  const ref = useRef<HTMLDivElement>(null);

  // Keep the menu inside the window.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !menu) return;
    element.style.left = `${Math.min(menu.x, window.innerWidth - element.offsetWidth - 8)}px`;
    element.style.top = `${Math.min(menu.y, window.innerHeight - element.offsetHeight - 8)}px`;
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onPointer = (event: Event) => {
      if (!ref.current?.contains(event.target as Node)) closeMenu();
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && closeMenu();
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", closeMenu);
    return () => {
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", closeMenu);
    };
  }, [menu]);

  if (!menu) return null;
  return (
    <div ref={ref} className="context-menu" role="menu">
      {menu.items.map((item, index) =>
        item === "separator" ? (
          <hr key={index} />
        ) : (
          <button
            key={item.label}
            role="menuitem"
            className={item.danger ? "danger" : ""}
            onClick={() => {
              closeMenu();
              item.action();
            }}
          >
            {item.icon && <item.icon size={15} />}
            {item.label}
          </button>
        ),
      )}
    </div>
  );
}

export function Overlays() {
  const toasts = useOverlays((s) => s.toasts);
  return (
    <>
      <DialogView />
      <ContextMenu />
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.message}
          </div>
        ))}
      </div>
    </>
  );
}
