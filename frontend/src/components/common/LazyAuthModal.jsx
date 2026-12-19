// Lazy wrapper for AuthModal: the modal's chunk only downloads the first
// time login/register is actually requested, keeping it out of the initial
// bundle. Once mounted it stays mounted so close animations keep working.
import { lazy, Suspense, useState } from "react";
import { useUiStore } from "@/stores/ui.store";

const AuthModal = lazy(() => import("./AuthModal"));

export default function LazyAuthModal() {
  const isAuthModalOpen = useUiStore((state) => state.isAuthModalOpen);
  const [mounted, setMounted] = useState(isAuthModalOpen);
  // Render-phase state adjustment (same pattern AuthModal uses internally)
  if (isAuthModalOpen && !mounted) setMounted(true);
  if (!mounted) return null;
  return (
    <Suspense fallback={null}>
      <AuthModal />
    </Suspense>
  );
}
