"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/admin/ui";
import { BrandEditor, ContactEditor, FaqEditor, HomepageEditor, IngredientEditor, PolicyEditor, TestimonialEditor } from "@/components/admin/content-editors";

const TABS = [
  ["home", "Homepage", HomepageEditor], ["brand", "Brand story", BrandEditor], ["contact", "Contact, social & footer", ContactEditor],
  ["testimonials", "Testimonials", TestimonialEditor], ["faqs", "FAQs", FaqEditor], ["ingredients", "Ingredients", IngredientEditor], ["policies", "Policies", PolicyEditor],
] as const;

export default function AdminContent() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("home");
  const Active = TABS.find((t) => t[0] === tab)![2];
  return (
    <>
      <PageHeader title="Content" subtitle="Everything customers read on the storefront is edited here." />
      <div role="tablist" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("whitespace-nowrap border-b-2 px-4 py-2.5 text-sm", tab === k ? "border-cocoa text-cocoa" : "border-transparent text-muted hover:text-cocoa")}>{label}</button>)}
      </div>
      <Active />
    </>
  );
}
