// Login/register modal shown when a guest triggers an auth-required action
// (add to cart, wishlist, account). Opened via useUiStore().openAuthModal —
// an optional callback stashed in the store runs after successful auth so
// the interrupted action (e.g. add-to-cart) can complete automatically.
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PasswordInput from "@/components/common/PasswordInput";
import { useAuth } from "@/features/auth/useAuth";
import { useUiStore } from "@/stores/ui.store";
import { getErrorMessage } from "@/api/client";
import { applyFieldErrors, hasStatus } from "@/utils/errors";
import { getSafeRedirect, isAdminRedirect } from "@/utils/redirect";

// Shared field-error display: clears a field's error as the user types
const useFormErrors = () => {
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const clearField = (field) =>
    setErrors((errs) => ({ ...errs, [field]: undefined }));
  return { errors, setErrors, formError, setFormError, clearField };
};

// Server error -> field errors where possible, else a form-level message
const applySubmitError = (error, setErrors, setFormError, conflictMessage) => {
  const applied = applyFieldErrors(error, (name, opts) =>
    setErrors((errs) => ({ ...errs, [name]: opts.message }))
  );
  if (applied) return;
  setFormError(
    hasStatus(error, 401) || hasStatus(error, 409)
      ? conflictMessage
      : getErrorMessage(error, "Something went wrong")
  );
};

// Google OAuth handler — would integrate with backend OAuth flow
const handleGoogleLogin = () => {
  // TODO: Integrate with Google OAuth provider
  // For now, show a toast indicating the feature
  toast.info("Google login coming soon — use email/password for now");
};

function LoginForm({ onAuthed, forgotPasswordHref, onForgotPassword }) {
  const { login } = useAuth();
  const [form, setForm] = useState({ email: "", password: "" });
  const { errors, setErrors, formError, setFormError, clearField } =
    useFormErrors();

  const submit = (e) => {
    e.preventDefault();
    setFormError(null);
    const fieldErrors = {};
    if (!form.email) fieldErrors.email = "Email is required";
    if (!form.password) fieldErrors.password = "Password is required";
    if (Object.keys(fieldErrors).length) {
      setErrors(fieldErrors);
      return;
    }
    login.mutate(form, {
      onSuccess: onAuthed,
      onError: (error) =>
        applySubmitError(error, setErrors, setFormError, "Invalid email or password"),
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {formError && (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="auth-login-email" className="text-sm font-medium">
          Email
        </label>
        <Input
          id="auth-login-email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={(e) => {
            setForm((f) => ({ ...f, email: e.target.value }));
            clearField("email");
          }}
          aria-invalid={Boolean(errors.email)}
        />
        {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="auth-login-password" className="text-sm font-medium">
          Password
        </label>
        <PasswordInput
          id="auth-login-password"
          autoComplete="current-password"
          value={form.password}
          onChange={(e) => {
            setForm((f) => ({ ...f, password: e.target.value }));
            clearField("password");
          }}
          aria-invalid={Boolean(errors.password)}
        />
        {errors.password && (
          <p className="text-xs text-destructive">{errors.password}</p>
        )}
      </div>
      <div className="-mt-2 flex justify-end">
        <Link
          to={forgotPasswordHref}
          onClick={onForgotPassword}
          className="text-sm text-primary underline"
        >
          Forgot password?
        </Link>
      </div>
      <Button type="submit" disabled={login.isPending}>
        {login.isPending ? "Logging in…" : "Log in"}
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={handleGoogleLogin}
        className="relative"
      >
        <svg className="mr-2 size-4" viewBox="0 0 24 24">
          <path
            fill="currentColor"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="currentColor"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="currentColor"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="currentColor"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        Continue with Google
      </Button>
    </form>
  );
}

function RegisterForm({ onAuthed }) {
  const { register } = useAuth();
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const { errors, setErrors, formError, setFormError, clearField } =
    useFormErrors();

  const submit = (e) => {
    e.preventDefault();
    setFormError(null);
    const fieldErrors = {};
    if (!form.name.trim()) fieldErrors.name = "Name is required";
    if (!form.email) fieldErrors.email = "Email is required";
    if (!form.password) fieldErrors.password = "Password is required";
    else if (form.password.length < 8)
      fieldErrors.password = "Password must be at least 8 characters";
    if (form.password !== form.confirmPassword)
      fieldErrors.confirmPassword = "Passwords don't match";
    if (Object.keys(fieldErrors).length) {
      setErrors(fieldErrors);
      return;
    }
    register.mutate(
      // Backend expects fullName; confirmPassword stays UI-only
      { fullName: form.name.trim(), email: form.email, password: form.password },
      {
        onSuccess: onAuthed,
        onError: (error) =>
          applySubmitError(
            error,
            setErrors,
            setFormError,
            "An account with this email already exists"
          ),
      }
    );
  };

  const fields = [
    { id: "name", label: "Full name", type: "text", auto: "name" },
    { id: "email", label: "Email", type: "email", auto: "email" },
    { id: "password", label: "Password", type: "password", auto: "new-password" },
    {
      id: "confirmPassword",
      label: "Confirm password",
      type: "password",
      auto: "new-password",
    },
  ];

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {formError && (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      )}
      {fields.map((field) => (
        <div key={field.id} className="flex flex-col gap-1.5">
          <label htmlFor={`auth-register-${field.id}`} className="text-sm font-medium">
            {field.label}
          </label>
          {field.type === "password" ? (
            <PasswordInput
              id={`auth-register-${field.id}`}
              autoComplete={field.auto}
              value={form[field.id]}
              onChange={(e) => {
                setForm((f) => ({ ...f, [field.id]: e.target.value }));
                clearField(field.id);
              }}
              aria-invalid={Boolean(errors[field.id])}
            />
          ) : (
            <Input
              id={`auth-register-${field.id}`}
              type={field.type}
              autoComplete={field.auto}
              value={form[field.id]}
              onChange={(e) => {
                setForm((f) => ({ ...f, [field.id]: e.target.value }));
                clearField(field.id);
              }}
              aria-invalid={Boolean(errors[field.id])}
            />
          )}
          {errors[field.id] && (
            <p className="text-xs text-destructive">{errors[field.id]}</p>
          )}
        </div>
      ))}
      <Button type="submit" disabled={register.isPending}>
        {register.isPending ? "Creating account…" : "Create account"}
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={handleGoogleLogin}
        className="relative"
      >
        <svg className="mr-2 size-4" viewBox="0 0 24 24">
          <path
            fill="currentColor"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="currentColor"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="currentColor"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="currentColor"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        Continue with Google
      </Button>
    </form>
  );
}

export default function AuthModal() {
  const { isAuthModalOpen, authModalMode, closeAuthModal } = useUiStore();
  const location = useLocation();
  const isAdminRoute =
    location.pathname === "/admin" || location.pathname.startsWith("/admin/");
  const currentPath = `${location.pathname}${location.search}${location.hash}`;
  const fallbackRedirect =
    isAdminRoute ||
    (location.pathname !== "/login" && location.pathname !== "/register")
      ? currentPath
      : "/";
  const redirect = getSafeRedirect(
    new URLSearchParams(location.search).get("redirect"),
    fallbackRedirect
  );
  const isAdminLogin =
    isAdminRoute ||
    (location.pathname === "/login" && isAdminRedirect(redirect));
  const forgotPasswordHref =
    redirect === "/"
      ? "/forgot-password"
      : `/forgot-password?redirect=${encodeURIComponent(redirect)}`;
  const [mode, setMode] = useState(authModalMode);
  const activeMode = isAdminLogin ? "login" : mode;
  // Reset the active tab to the requested mode each time the modal opens —
  // render-time state adjustment (same pattern as AdminLayout's drawer)
  const [wasOpen, setWasOpen] = useState(isAuthModalOpen);
  if (isAuthModalOpen !== wasOpen) {
    setWasOpen(isAuthModalOpen);
    if (isAuthModalOpen) setMode(authModalMode);
  }

  // Esc closes the modal while open
  useEffect(() => {
    if (!isAuthModalOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") closeAuthModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isAuthModalOpen, closeAuthModal]);

  // Runs the stashed post-auth action (e.g. add-to-cart) after a successful
  // login/register, then closes the modal
  const onAuthed = () => {
    const callback = useUiStore.getState().authCallback;
    toast.success(activeMode === "login" ? "Welcome back!" : "Account created");
    closeAuthModal();
    callback?.();
  };

  const switchMode = (next) => {
    setMode(next);
    // Forms hold their own state — remount via key to clear stale input
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      inert={!isAuthModalOpen}
    >
      <div
        className={`absolute inset-0 bg-black/50 transition-opacity duration-200 ${
          isAuthModalOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={closeAuthModal}
        aria-hidden="true"
      />
      <div
        className={`relative w-full max-w-md rounded-xl border bg-background shadow-xl transition-all duration-200 ${
          isAuthModalOpen
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-4 opacity-0"
        }`}
        role="dialog"
        aria-modal="true"
        aria-label={activeMode === "login" ? "Log in" : "Create account"}
      >
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="text-lg font-semibold">
            {activeMode === "login" ? "Log in" : "Create account"}
          </h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={closeAuthModal}
            aria-label="Close"
          >
            <X className="size-5" />
          </Button>
        </div>
        {/* Mode tabs */}
        {!isAdminLogin && (
          <div className="flex border-b">
            {(["login", "register"]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => switchMode(tab)}
                className={`flex-1 px-4 py-2.5 text-sm font-medium transition-colors ${
                  activeMode === tab
                    ? "border-b-2 border-primary text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab === "login" ? "Log in" : "Sign up"}
              </button>
            ))}
          </div>
        )}
        <div className="p-5">
          {activeMode === "login" ? (
            <LoginForm
              key="login"
              onAuthed={onAuthed}
              forgotPasswordHref={forgotPasswordHref}
              onForgotPassword={closeAuthModal}
            />
          ) : (
            <RegisterForm key="register" onAuthed={onAuthed} />
          )}
          {!isAdminLogin && (
            <p className="mt-4 text-center text-xs text-muted-foreground">
              You can also use the full{" "}
              <a
                href={activeMode === "login" ? "/login" : "/register"}
                className="text-primary underline"
                onClick={closeAuthModal}
              >
                {activeMode === "login" ? "login" : "registration"} page
              </a>
              .
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
