"use client";
import Link from "next/link";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { loginSchema } from "@kivana/shared";
import type { z } from "zod";
import { api } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui/primitives";
import { PasswordInput } from "@/components/auth/password-input";

type Form = z.infer<typeof loginSchema>;

function safeNext(n: string | null) { return n && n.startsWith("/") && !n.startsWith("//") ? n : "/account"; }

function LoginForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const next = safeNext(useSearchParams().get("next"));
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(loginSchema) });
  const onSubmit = async (v: Form) => {
    try {
      const r = await api<{ user: { isAdmin: boolean } }>("/auth/login", { method: "POST", json: v });
      await qc.invalidateQueries({ queryKey: ["me"] });
      router.push(r.data.user.isAdmin && next === "/account" ? "/admin" : next);
    } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <>
      <h1 className="text-center text-[40px] font-light leading-none tracking-[-0.02em]">Welcome <em>back</em></h1>
      <p className="mt-3 text-center text-[14px] text-muted">Sign in to track orders and checkout faster.</p>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5" noValidate>
        <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...register("email")} /></Field>
        <Field label="Password" error={errors.password?.message}><PasswordInput autoComplete="current-password" {...register("password")} /></Field>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Sign in</Button>
      </form>
      <p className="mt-5 text-center text-sm"><Link href="/account/forgot-password" className="link-underline">Forgot your password?</Link></p>
      <p className="mt-8 text-center text-sm text-muted">New to Kivana? <Link href={`/account/register?next=${encodeURIComponent(next)}`} className="link-underline text-cocoa">Create an account</Link></p>
    </>
  );
}
export default function LoginPage() { return <Suspense><LoginForm /></Suspense>; }
