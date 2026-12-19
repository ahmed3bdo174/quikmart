// Login page: email/password form with client validation, server field-error
// mapping, and post-login redirect honoring the sanitized ?redirect= param.
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Seo from "@/components/common/Seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PasswordInput from "@/components/common/PasswordInput";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/features/auth/useAuth";
import { getErrorMessage } from "@/api/client";
import { applyFieldErrors, hasStatus } from "@/utils/errors";
import { getSafeRedirect, isAdminRedirect } from "@/utils/redirect";

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login } = useAuth();
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);

  // Where to send the user after login — sanitized to a same-origin path
  const redirect = getSafeRedirect(searchParams.get("redirect"), "/");
  const isAdminLogin = isAdminRedirect(redirect);

  // Clears a field's error as the user types in it
  const update = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setErrors((errs) => ({ ...errs, [field]: undefined }));
  };

  const submit = (e) => {
    e.preventDefault();
    setFormError(null);
    // Client-side required-field check before hitting the API
    const fieldErrors = {};
    if (!form.email) fieldErrors.email = "Email is required";
    if (!form.password) fieldErrors.password = "Password is required";
    if (Object.keys(fieldErrors).length) {
      setErrors(fieldErrors);
      return;
    }
    login.mutate(form, {
      onSuccess: () => navigate(redirect, { replace: true }),
      onError: (error) => {
        // Prefer server-provided field errors; fall back to a form-level
        // message (401 gets generic copy so we don't reveal which field failed)
        const applied = applyFieldErrors(error, (name, opts) =>
          setErrors((errs) => ({ ...errs, [name]: opts.message }))
        );
        if (!applied) {
          setFormError(
            hasStatus(error, 401)
              ? "Invalid email or password"
              : getErrorMessage(error, "Login failed")
          );
        }
      },
    });
  };

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 py-8">
      <Seo
        title="Log in"
        description="Log in to your QuikMart account to track orders, save your wishlist, and check out faster."
        path="/login"
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Log in</CardTitle>
          <p className="text-sm text-muted-foreground">
            Enter your credentials to continue.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="flex flex-col gap-4">
            {formError && (
              <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {formError}
              </p>
            )}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className="text-sm font-medium">
                Email
              </label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={update("email")}
                aria-invalid={Boolean(errors.email)}
              />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email}</p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-sm font-medium">
                Password
              </label>
              <PasswordInput
                id="password"
                autoComplete="current-password"
                value={form.password}
                onChange={update("password")}
                aria-invalid={Boolean(errors.password)}
              />
              {errors.password && (
                <p className="text-xs text-destructive">{errors.password}</p>
              )}
            </div>
            <Button type="submit" disabled={login.isPending}>
              {login.isPending ? "Logging in…" : "Log in"}
            </Button>
          </form>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <Link
              to={`/forgot-password?redirect=${encodeURIComponent(redirect)}`}
              className="text-primary underline"
            >
              Forgot password?
            </Link>
            {!isAdminLogin && (
              <p>
                Don&apos;t have an account?{" "}
                <Link
                  to={`/register?redirect=${encodeURIComponent(redirect)}`}
                  className="text-primary underline"
                >
                  Register
                </Link>
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
