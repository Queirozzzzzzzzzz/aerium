/** Imperative dialogs, menus and notifications. Rendered by `<Overlays />`. */
import { create } from "zustand";
import type { ComponentType, ReactNode } from "react";

export interface MenuItem {
  label: string;
  icon?: ComponentType<{ size?: number }>;
  action: () => void;
  danger?: boolean;
}

export type MenuEntry = MenuItem | "separator";

interface Dialog {
  title: string;
  message?: ReactNode;
  input?: { value: string; validate?: (value: string) => string | null };
  confirmLabel: string;
  danger?: boolean;
  resolve: (value: string | null) => void;
}

interface Toast {
  id: number;
  message: string;
  kind: "info" | "error";
}

interface OverlayState {
  dialog: Dialog | null;
  menu: { x: number; y: number; items: MenuEntry[] } | null;
  toasts: Toast[];
}

export const useOverlays = create<OverlayState>(() => ({ dialog: null, menu: null, toasts: [] }));

function openDialog(dialog: Omit<Dialog, "resolve">): Promise<string | null> {
  return new Promise((resolve) => {
    useOverlays.getState().dialog?.resolve(null);
    useOverlays.setState({
      dialog: {
        ...dialog,
        resolve: (value) => {
          useOverlays.setState({ dialog: null });
          resolve(value);
        },
      },
    });
  });
}

export function promptText(
  title: string,
  value = "",
  validate?: (value: string) => string | null,
): Promise<string | null> {
  return openDialog({ title, input: { value, validate }, confirmLabel: "OK" });
}

export async function confirmAction(
  title: string,
  message: string,
  confirmLabel = "Confirm",
  danger = false,
): Promise<boolean> {
  return (await openDialog({ title, message, confirmLabel, danger })) !== null;
}

export function showMenu(event: { clientX: number; clientY: number; preventDefault(): void }, items: MenuEntry[]) {
  event.preventDefault();
  useOverlays.setState({ menu: { x: event.clientX, y: event.clientY, items } });
}

export const closeMenu = () => useOverlays.setState({ menu: null });

let toastId = 0;

export function toast(message: string, kind: Toast["kind"] = "info") {
  const id = ++toastId;
  useOverlays.setState((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, kind }] }));
  setTimeout(
    () => useOverlays.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    kind === "error" ? 7000 : 3500,
  );
}

/** Runs an action and reports a failure to the user instead of losing it. */
export async function attempt<T>(action: () => Promise<T>): Promise<T | undefined> {
  try {
    return await action();
  } catch (error) {
    toast(String(error instanceof Error ? error.message : error), "error");
    return undefined;
  }
}
