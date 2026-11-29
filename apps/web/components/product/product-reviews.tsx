"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { fmtDate } from "@/lib/utils";
import { useMe } from "@/hooks/use-api";
import { Button, Field, Input, Textarea } from "@/components/ui/primitives";

interface Review { id: string; rating: number; title: string | null; body: string; isVerifiedPurchase: boolean; createdAt: string; author: string }

export function ProductReviews({ productId, rating }: { productId: string; rating?: { average: number | null; count: number } }) {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data } = useQuery({ queryKey: ["reviews", productId], queryFn: async () => (await api<Review[]>(`/products/${productId}/reviews`)).data });
  const [stars, setStars] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const submit = useMutation({
    mutationFn: () => api(`/products/${productId}/reviews`, { method: "POST", json: { rating: stars, title: title || undefined, body } }),
    onSuccess: () => { toast.success("Thanks! Your review will appear once approved."); setBody(""); setTitle(""); qc.invalidateQueries({ queryKey: ["reviews", productId] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <section className="mt-20 border-t border-line pt-12" aria-labelledby="reviews">
      <h2 id="reviews" className="text-3xl">Customer reviews</h2>
      {rating?.count ? <p className="mt-2 text-muted">{rating.average?.toFixed(1)} out of 5 · {rating.count} review{rating.count === 1 ? "" : "s"}</p> : <p className="mt-2 text-muted">No reviews yet. Be the first to share your experience.</p>}
      <div className="mt-8 grid gap-12 lg:grid-cols-[1.5fr_1fr]">
        <ul className="space-y-8">
          {data?.map((r) => (
            <li key={r.id} className="border-b border-line pb-8">
              <p className="text-clay" aria-label={`${r.rating} out of 5`}>{"★".repeat(r.rating)}<span className="text-line">{"★".repeat(5 - r.rating)}</span></p>
              {r.title && <p className="mt-1 font-serif text-xl text-cocoa">{r.title}</p>}
              <p className="mt-2 text-sm leading-relaxed">{r.body}</p>
              <p className="mt-3 flex items-center gap-3 text-xs text-muted">{r.author} · {fmtDate(r.createdAt)}{r.isVerifiedPurchase && <span className="inline-flex items-center gap-1 text-emerald-800"><ShieldCheck className="h-3.5 w-3.5" />Verified purchase</span>}</p>
            </li>
          ))}
        </ul>
        <div className="bg-surface p-6">
          <h3 className="text-2xl">Write a review</h3>
          {me ? (
            <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
              <div role="radiogroup" aria-label="Rating" className="flex gap-1 text-2xl">
                {[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setStars(n)} className={n <= stars ? "text-clay" : "text-line"}>★</button>)}
              </div>
              <Field label="Title (optional)"><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></Field>
              <Field label="Your review"><Textarea required minLength={5} value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} /></Field>
              <Button type="submit" loading={submit.isPending}>Submit review</Button>
            </form>
          ) : <p className="mt-3 text-sm text-muted"><Link href="/account/login?next=/shop" className="link-underline text-cocoa">Sign in</Link> to share your review.</p>}
        </div>
      </div>
    </section>
  );
}
