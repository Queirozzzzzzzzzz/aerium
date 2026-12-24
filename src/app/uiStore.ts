import { create } from "zustand";

export type ModalName = "palette" | "switcher" | "templates" | "settings" | "vaults";

export const useUi = create<{ modal: ModalName | null }>(() => ({ modal: null }));

export const showModal = (modal: ModalName | null) => useUi.setState({ modal });
