import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Headset, Mail, Phone } from "lucide-react";
import Seo from "@/components/common/Seo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supportApi } from "@/api/support.api";
import { getErrorMessage } from "@/api/client";

const INITIAL_FORM = {
  fullName: "",
  email: "",
  orderNumber: "",
  subject: "",
  message: "",
};

export default function SupportPage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const request = useMutation({
    mutationFn: supportApi.submit,
    onSuccess: () => {
      setForm(INITIAL_FORM);
      setError("");
      setSent(true);
    },
    onError: (requestError) => {
      setSent(false);
      setError(getErrorMessage(requestError, "Couldn't send your request. Please try again."));
    },
  });

  const update = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setError("");
    setSent(false);
  };

  const submit = (event) => {
    event.preventDefault();
    setError("");
    setSent(false);
    request.mutate({
      ...form,
      orderNumber: form.orderNumber.trim() || undefined,
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 py-6">
      <Seo
        title="Customer support"
        description="Contact QuikMart customer support by phone, email, or support request."
        path="/support"
      />
      <div>
        <h1 className="text-2xl font-bold">Customer support</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Get in touch with our team and we’ll be happy to help.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Headset className="size-5" />
              Contact us
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-5 text-sm">
            <div className="flex items-start gap-3">
              <Phone className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div>
                <p className="font-medium">Phone support</p>
                <a
                  href="tel:01234343355"
                  dir="ltr"
                  className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
                >
                  01234343355
                </a>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div>
                <p className="font-medium">Email support</p>
                <a
                  href="mailto:owner@quikmart.com"
                  dir="ltr"
                  className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
                >
                  owner@quikmart.com
                </a>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Send a support request</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="flex flex-col gap-4">
              {error && (
                <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              )}
              {sent && (
                <p role="status" className="rounded-lg bg-muted px-3 py-2 text-sm">
                  Your request has been sent. Customer support will get back to you.
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="support-full-name" className="text-sm font-medium">
                    Full name
                  </label>
                  <Input
                    id="support-full-name"
                    name="fullName"
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={120}
                    value={form.fullName}
                    onChange={update("fullName")}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="support-email" className="text-sm font-medium">
                    Email
                  </label>
                  <Input
                    id="support-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    dir="ltr"
                    required
                    maxLength={160}
                    value={form.email}
                    onChange={update("email")}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="support-order" className="text-sm font-medium">
                  Order number <span className="text-muted-foreground">(optional)</span>
                </label>
                <Input
                  id="support-order"
                  name="orderNumber"
                  maxLength={40}
                  value={form.orderNumber}
                  onChange={update("orderNumber")}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="support-subject" className="text-sm font-medium">
                  Subject
                </label>
                <Input
                  id="support-subject"
                  name="subject"
                  required
                  minLength={3}
                  maxLength={120}
                  value={form.subject}
                  onChange={update("subject")}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="support-message" className="text-sm font-medium">
                  How can we help?
                </label>
                <Textarea
                  id="support-message"
                  name="message"
                  required
                  minLength={10}
                  maxLength={5000}
                  rows={6}
                  value={form.message}
                  onChange={update("message")}
                />
              </div>
              <Button type="submit" disabled={request.isPending}>
                {request.isPending ? "Sending…" : "Send request"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
