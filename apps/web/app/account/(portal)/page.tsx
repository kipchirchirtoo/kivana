"use client";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useMe } from "@/hooks/use-api";
import { Button, Field, Input } from "@/components/ui/primitives";

export default function ProfilePage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  useEffect(() => { if (me) { setName(me.fullName ?? ""); setPhone(me.phone ?? ""); } }, [me]);
  const save = useMutation({
    mutationFn: () => api("/customers/me", { method: "PATCH", json: { fullName: name, phone: phone || null } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["me"] }); toast.success("Profile updated"); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <form className="max-w-lg space-y-5" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <h2 className="text-3xl">Profile</h2>
      <Field label="Full name"><Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} /></Field>
      <Field label="Email" hint="Your email is used to sign in."><Input value={me?.email ?? ""} disabled /></Field>
      <Field label="Phone"><Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      <Button type="submit" loading={save.isPending}>Save changes</Button>
    </form>
  );
}
