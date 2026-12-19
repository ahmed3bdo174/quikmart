// Registration page: name/email/password form with client validation
// (min 8-char password, confirmation match) and the same redirect-back
// behavior as LoginPage.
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
import { getSafeRedirect } from "@/utils/redirect";

export default function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { register: registerUser } = useAuth();
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);

  const redirect = getSafeRedirect(searchParams.get("redirect"), "/");

  const update = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setErrors((errs) => ({ ...errs, [field]: undefined }));
  };

  const submit = (e) => {
    e.preventDefault();
    setFormError(null);
    // Client-side validation mirrors backend rules for fast feedback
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
    registerUser.mutate(
      // Backend schema expects fullName (not name)
      { fullName: form.name.trim(), email: form.email, password: form.password },
      {
        // confirmPassword is UI-only — never sent to the API
        onSuccess: () => navigate(redirect, { replace: true }),
        onError: (error) => {
          const applied = applyFieldErrors(error, (name, opts) =>
            setErrors((errs) => ({ ...errs, [name]: opts.message }))
          );
          if (!applied) {
            setFormError(
              hasStatus(error, 409)
                ? "An account with this email already exists"
                : getErrorMessage(error, "Registration failed")
            );
          }
        },
      }
    );
  };

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 py-8">
      <Seo
        title="Create account"
        description="Create a free QuikMart account to shop faster, track orders, and save items to your wishlist."
        path="/register"
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Create account</CardTitle>
          <p className="text-sm text-muted-foreground">
            Join QuikMart to start shopping.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="flex flex-col gap-4">
            {formError && (
              <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {formError}
              </p>
            )}
            {/* Field list drives the rendered inputs — keeps markup DRY */}
            {[
              { id: "name", label: "Full name", type: "text", auto: "name" },
              { id: "email", label: "Email", type: "email", auto: "email" },
              {
                id: "password",
                label: "Password",
                type: "password",
                auto: "new-password",
              },
              {
                id: "confirmPassword",
                label: "Confirm password",
                type: "password",
                auto: "new-password",
              },
            ].map((field) => (
              <div key={field.id} className="flex flex-col gap-1.5">
                <label htmlFor={field.id} className="text-sm font-medium">
                  {field.label}
                </label>
                {field.type === "password" ? (
                  <PasswordInput
                    id={field.id}
                    autoComplete={field.auto}
                    value={form[field.id]}
                    onChange={update(field.id)}
                    aria-invalid={Boolean(errors[field.id])}
                  />
                ) : (
                  <Input
                    id={field.id}
                    type={field.type}
                    autoComplete={field.auto}
                    value={form[field.id]}
                    onChange={update(field.id)}
                    aria-invalid={Boolean(errors[field.id])}
                  />
                )}
                {errors[field.id] && (
                  <p className="text-xs text-destructive">{errors[field.id]}</p>
                )}
              </div>
            ))}
            <Button type="submit" disabled={registerUser.isPending}>
              {registerUser.isPending ? "Creating account…" : "Create account"}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link
              to={`/login?redirect=${encodeURIComponent(redirect)}`}
              className="text-primary underline"
            >
              Log in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
