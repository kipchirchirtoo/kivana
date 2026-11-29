"use client";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button, Input } from "@/components/ui/primitives";

export function NewsletterForm({ dark }: { dark?: boolean }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try { await api("/newsletter", { method: "POST", json: { email } }); setDone(true); toast.success("You're on the list. Welcome to Kivana."); }
    catch (err) { toast.error((err as Error).message); }
    finally { setBusy(false); }
  }
  if (done) return <p className={dark ? "text-ivory" : "text-cocoa"}>Thank you for subscribing.</p>;
  return (
    <form onSubmit={submit} className="flex w-full max-w-md gap-2">
      <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email address" aria-label="Email address" className="flex-1 !rounded-full px-5" />
      <Button type="submit" variant="primary" loading={busy}>Subscribe</Button>
    </form>
  );
}
