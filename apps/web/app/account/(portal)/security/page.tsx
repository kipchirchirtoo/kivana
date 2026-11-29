"use client";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui/primitives";
import { PasswordInput } from "@/components/auth/password-input";

export default function SecurityPage() {
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="max-w-lg space-y-5" onSubmit={async (e) => {
      e.preventDefault();
      if (pw !== confirm) { toast.error("Passwords don't match"); return; }
      setBusy(true);
      try { await api("/auth/update-password", { method: "POST", json: { password: pw } }); toast.success("Password updated"); setPw(""); setConfirm(""); }
      catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
    }}>
      <h2 className="text-3xl">Change password</h2>
      <Field label="New password" hint="At least 8 characters."><PasswordInput required minLength={8} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
      <Field label="Confirm new password"><PasswordInput required minLength={8} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
      <Button type="submit" loading={busy}>Update password</Button>
    </form>
  );
}
