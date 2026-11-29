"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { registerSchema } from "@kivana/shared";
import type { z } from "zod";
import { api } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui/primitives";
import { PasswordInput } from "@/components/auth/password-input";

type Form = z.infer<typeof registerSchema>;

function RegisterForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const n = useSearchParams().get("next");
  const next = n && n.startsWith("/") && !n.startsWith("//") ? n : "/account";
  const [confirm, setConfirm] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(registerSchema) });
  const onSubmit = async (v: Form) => {
    try {
      const r = await api<{ needsEmailConfirmation: boolean }>("/auth/register", { method: "POST", json: v });
      if (r.data.needsEmailConfirmation) { setConfirm(true); return; }
      await qc.invalidateQueries({ queryKey: ["me"] });
      toast.success("Welcome to Kivana!");
      router.push(next);
    } catch (e) { toast.error((e as Error).message); }
  };
  if (confirm) return <div className="text-center"><h1 className="text-4xl">Check your email</h1><p className="mt-4 text-muted">We sent a confirmation link. Click it to activate your account, then sign in.</p><Link href="/account/login" className="link-underline mt-6 inline-block">Go to sign in</Link></div>;
  return (
    <>
      <h1 className="text-center text-4xl">Create your account</h1>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5" noValidate>
        <Field label="Full name" error={errors.fullName?.message}><Input autoComplete="name" {...register("fullName")} /></Field>
        <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...register("email")} /></Field>
        <Field label="Phone (optional)" error={errors.phone?.message}><Input type="tel" autoComplete="tel" {...register("phone")} /></Field>
        <Field label="Password" error={errors.password?.message} hint="At least 8 characters."><PasswordInput autoComplete="new-password" {...register("password")} /></Field>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Create account</Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">Already have an account? <Link href="/account/login" className="link-underline text-cocoa">Sign in</Link></p>
    </>
  );
}
export default function RegisterPage() { return <Suspense><RegisterForm /></Suspense>; }
