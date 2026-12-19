// Feature-layer re-export: auth hooks live in @/hooks/useauth; this path
// keeps feature imports consistent (features import from features/*).
export { useAuth, useCurrentUser } from "@/hooks/useauth";
