import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { authApi } from "@/api/auth.api";
import PasswordInput from "@/components/common/PasswordInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getErrorMessage } from "@/api/client";
import { getSafeRedirect } from "@/utils/redirect";

export default function ForgotPasswordPage() {
  const [searchParams] = useSearchParams();
  const redirect = getSafeRedirect(searchParams.get("redirect"), "/");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [step, setStep] = useState("request");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const requestCode = useMutation({
    mutationFn: authApi.requestPasswordResetCode,
  });
  const resetPassword = useMutation({ mutationFn: authApi.resetPassword });

  const requestVerificationCode = (event) => {
    event.preventDefault();
    setError("");
    requestCode.mutate(
      { email },
      {
        onSuccess: () => {
          setStep("verify");
          setMessage(
            "If an account exists for this email, a verification code will be sent."
          );
        },
        onError: (requestError) =>
          setError(getErrorMessage(requestError, "Couldn't request a code")),
      }
    );
  };

  const submitReset = (event) => {
    event.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("Passwords don't match");
      return;
    }

    resetPassword.mutate(
      { email, code, newPassword },
      {
        onSuccess: () => {
          setCode("");
          setNewPassword("");
          setConfirmPassword("");
          setStep("complete");
        },
        onError: (resetError) =>
          setError(
            getErrorMessage(resetError, "The code is invalid or has expired")
          ),
      }
    );
  };

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 py-8">
      <Helmet>
        <title>Reset password | QuikMart</title>
      </Helmet>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Reset your password</CardTitle>
          <p className="text-sm text-muted-foreground">
            {step === "request"
              ? "Enter your account email to request a verification code."
              : step === "verify"
                ? "Enter the 6-digit code and choose a new password."
                : "Your password has been reset."}
          </p>
        </CardHeader>
        <CardContent>
          {step === "request" ? (
            <form onSubmit={requestVerificationCode} className="flex flex-col gap-4">
              <Input
                type="email"
                autoComplete="email"
                placeholder="Email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" disabled={requestCode.isPending}>
                {requestCode.isPending ? "Sending…" : "Send verification code"}
              </Button>
              <Link
                to={`/login?redirect=${encodeURIComponent(redirect)}`}
                className="text-center text-sm text-primary underline"
              >
                Back to login
              </Link>
            </form>
          ) : step === "verify" ? (
            <form onSubmit={submitReset} className="flex flex-col gap-4">
              {message && (
                <p role="status" className="text-sm text-muted-foreground">
                  {message}
                </p>
              )}
              <Input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
              <Input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6-digit verification code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(event) =>
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                }
                required
              />
              <PasswordInput
                autoComplete="new-password"
                placeholder="New password"
                minLength={8}
                maxLength={72}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                required
              />
              <PasswordInput
                autoComplete="new-password"
                placeholder="Confirm new password"
                minLength={8}
                maxLength={72}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" disabled={resetPassword.isPending}>
                {resetPassword.isPending ? "Resetting…" : "Reset password"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={requestCode.isPending}
                onClick={() => {
                  setError("");
                  requestCode.mutate(
                    { email },
                    {
                      onSuccess: () =>
                        setMessage(
                          "If an account exists for this email, a verification code will be sent."
                        ),
                      onError: (requestError) =>
                        setError(
                          getErrorMessage(requestError, "Couldn't request a code")
                        ),
                    }
                  );
                }}
              >
                {requestCode.isPending ? "Sending…" : "Resend code"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setStep("request");
                  setCode("");
                  setError("");
                  setMessage("");
                }}
              >
                Use a different email
              </Button>
            </form>
          ) : (
            <div className="flex flex-col gap-4">
              <p role="status" className="text-sm text-muted-foreground">
                You can now sign in with your new password.
              </p>
              <Button asChild>
                <Link to={`/login?redirect=${encodeURIComponent(redirect)}`}>
                  Go to login
                </Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
