// Global UI state (zustand): theme, cart drawer, mobile menu, admin sidebar.
// Persisted to localStorage via zustand/persist — only preferences are
// persisted (partialize), never transient open/closed state.
import { create } from "zustand";
import { persist } from "zustand/middleware";
const THEMES = ["light", "dark", "system"];
const isValidTheme = (theme) => THEMES.includes(theme);
// Toggles the `dark` class on <html> and color-scheme. "system" follows the
// OS prefers-color-scheme setting.
export const applyTheme = (theme) => {
  const safeTheme = isValidTheme(theme) ? theme : "system";
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = safeTheme === "dark" || (safeTheme === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.style.colorScheme = isDark ? "dark" : "light";
};
export const useUiStore = create(
  persist(
    (set) => ({
      // Defaults: follow system theme, all overlays closed, sidebar expanded
      theme: "system",
      isCartDrawerOpen: false,
      isMobileMenuOpen: false,
      isAdminSidebarCollapsed: false,
      // Auth modal: mode picks the default tab, authCallback is an optional
      // function run once login/register succeeds (e.g. finish add-to-cart)
      isAuthModalOpen: false,
      authModalMode: "login",
      authCallback: null,
      setTheme: (theme) => {
        if (!isValidTheme(theme)) return;
        applyTheme(theme);
        set({ theme });
      },
      openCartDrawer: () => set({ isCartDrawerOpen: true }),
      closeCartDrawer: () => set({ isCartDrawerOpen: false }),
      setCartDrawerOpen: (isOpen) => set({ isCartDrawerOpen: Boolean(isOpen) }),
      openMobileMenu: () => set({ isMobileMenuOpen: true }),
      closeMobileMenu: () => set({ isMobileMenuOpen: false }),
      setMobileMenuOpen: (isOpen) => set({ isMobileMenuOpen: Boolean(isOpen) }),
      toggleAdminSidebar: () =>
        set((state) => ({
          isAdminSidebarCollapsed: !state.isAdminSidebarCollapsed,
        })),
      // callback may be a function to run after successful auth, or omitted
      openAuthModal: (callback, mode = "login") =>
        set({
          isAuthModalOpen: true,
          authModalMode: mode === "register" ? "register" : "login",
          authCallback: typeof callback === "function" ? callback : null,
        }),
      closeAuthModal: () =>
        set({ isAuthModalOpen: false, authCallback: null }),
    }),
    {
      name: "ui-preferences", // localStorage key
      version: 1,
      // Only persist durable preferences — drawer/menu open state is transient
      partialize: (state) => ({
        theme: state.theme,
        isAdminSidebarCollapsed: state.isAdminSidebarCollapsed,
      }),
      // Guards against corrupted/old persisted values on rehydrate
      onRehydrateStorage: () => (state) => {
        if (state && !isValidTheme(state.theme)) state.theme = "system";
      },
    }
  )
);
// Applies the saved theme on load and keeps "system" in sync with OS changes
if (typeof window !== "undefined") {
  applyTheme(useUiStore.getState().theme);
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      if (useUiStore.getState().theme === "system") applyTheme("system");
    });
}