"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { api } from "@/lib/api";
import { slugify } from "@/lib/utils";
import type { Category, Ingredient } from "@/types";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { Card, Toggle } from "@/components/admin/ui";

const formSchema = z.object({
  name: z.string().min(2, "Required"), slug: z.string().min(2, "Required").regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lowercase letters, numbers and hyphens"),
  categoryId: z.string().optional(), shortDescription: z.string().max(400).optional(), description: z.string().optional(),
  benefitsText: z.string().optional(), directions: z.string().optional(), badgesText: z.string().optional(),
  ingredientIds: z.array(z.string()), isFeatured: z.boolean(), isSampleData: z.boolean(), status: z.enum(["draft", "published", "archived"]),
  seoTitle: z.string().max(70).optional(), seoDescription: z.string().max(170).optional(),
  images: z.array(z.object({ url: z.string().refine((u) => /^https?:\/\//.test(u) || (u.startsWith("/") && !u.startsWith("//")), "Enter a full image URL or a site path like /images/photo.jpg"), alt: z.string().optional() })),
  variants: z.array(z.object({
    id: z.string().optional(), sku: z.string().min(2, "SKU required"), barcode: z.string().max(40).optional(), name: z.string().min(1, "Name required"),
    price: z.coerce.number().min(0), compareAtPrice: z.union([z.coerce.number().min(0), z.literal("")]).optional(), stock: z.coerce.number().int().min(0), lowStockThreshold: z.coerce.number().int().min(0), isActive: z.boolean(),
  })).min(1, "Add at least one size / variant"),
});
type FormValues = z.infer<typeof formSchema>;

export function ProductForm({ product }: { product?: any }) {
  const router = useRouter();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [slugTouched, setSlugTouched] = useState(!!product);

  const { data: categories } = useQuery({ queryKey: ["admin", "categories"], queryFn: async () => (await api<Category[]>("/admin/categories")).data });
  const { data: ingredients } = useQuery({ queryKey: ["admin", "ingredients"], queryFn: async () => (await api<Ingredient[]>("/admin/ingredients")).data });

  const defaults: FormValues = product ? {
    name: product.name, slug: product.slug, categoryId: product.categoryId ?? "", shortDescription: product.shortDescription ?? "", description: product.description ?? "",
    benefitsText: (product.benefits ?? []).join("\n"), directions: product.directions ?? "", badgesText: (product.badges ?? []).join(", "),
    ingredientIds: (product.productIngredients ?? []).map((i: any) => i.ingredientId), isFeatured: product.isFeatured, isSampleData: product.isSampleData, status: product.status,
    seoTitle: product.seoTitle ?? "", seoDescription: product.seoDescription ?? "",
    images: [...(product.productImages ?? [])].sort((a: any, b: any) => a.sortOrder - b.sortOrder).map((i: any) => ({ url: i.url, alt: i.alt ?? "" })),
    variants: [...(product.productVariants ?? [])].filter((v: any) => v.isActive).sort((a: any, b: any) => a.sortOrder - b.sortOrder).map((v: any) => {
      const inv = Array.isArray(v.inventory) ? v.inventory[0] : v.inventory;
      return { id: v.id, sku: v.sku, barcode: v.barcode ?? "", name: v.name, price: Number(v.price), compareAtPrice: v.compareAtPrice == null ? "" : Number(v.compareAtPrice), stock: inv?.quantity ?? 0, lowStockThreshold: inv?.lowStockThreshold ?? 5, isActive: v.isActive };
    }),
  } : {
    name: "", slug: "", categoryId: "", shortDescription: "", description: "", benefitsText: "", directions: "", badgesText: "", ingredientIds: [], isFeatured: false, isSampleData: false, status: "draft",
    seoTitle: "", seoDescription: "", images: [], variants: [{ sku: "", barcode: "", name: "Standard", price: 0, compareAtPrice: "", stock: 0, lowStockThreshold: 5, isActive: true }],
  };

  const { register, control, handleSubmit, watch, setValue, formState: { errors } } = useForm<FormValues>({ resolver: zodResolver(formSchema) as any, defaultValues: defaults });
  const variants = useFieldArray({ control, name: "variants" });
  const images = useFieldArray({ control, name: "images" });

  const save = useMutation({
    mutationFn: (v: FormValues) => {
      const body = {
        name: v.name, slug: v.slug, categoryId: v.categoryId || null, shortDescription: v.shortDescription || null, description: v.description || null,
        benefits: (v.benefitsText ?? "").split("\n").map((s) => s.trim()).filter(Boolean), directions: v.directions || null,
        badges: (v.badgesText ?? "").split(",").map((s) => s.trim()).filter(Boolean), ingredientIds: v.ingredientIds, isFeatured: v.isFeatured, status: v.status, isSampleData: v.isSampleData,
        seoTitle: v.seoTitle || null, seoDescription: v.seoDescription || null, images: v.images.map((i) => ({ url: i.url, alt: i.alt || null })),
        variants: v.variants.map((x) => ({ ...x, barcode: x.barcode?.trim() ? x.barcode.trim() : null, compareAtPrice: x.compareAtPrice === "" || x.compareAtPrice == null ? null : Number(x.compareAtPrice) })),
      };
      return product ? api(`/admin/products/${product.id}`, { method: "PATCH", json: body }) : api("/admin/products", { method: "POST", json: body });
    },
    onSuccess: () => { toast.success(product ? "Product saved" : "Product created"); qc.invalidateQueries({ queryKey: ["admin", "products"] }); router.push("/admin/products"); },
    onError: (e: Error) => toast.error(e.message),
  });

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const f of Array.from(files)) {
        const fd = new FormData(); fd.append("file", f);
        const r = await api<{ url: string }>("/admin/uploads", { method: "POST", body: fd });
        images.append({ url: r.data.url, alt: "" });
      }
    } catch (e) { toast.error((e as Error).message); } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  const name = watch("name");
  const selectedIngredients = watch("ingredientIds");
  const E = errors;

  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v), () => toast.error("Please fix the highlighted fields."))} className="grid gap-6 lg:grid-cols-[2fr_1fr]" noValidate>
      <div className="space-y-6">
        <Card className="space-y-4">
          <Field label="Name" error={E.name?.message}><Input {...register("name", { onChange: (e) => { if (!slugTouched) setValue("slug", slugify(e.target.value)); } })} /></Field>
          <Field label="URL slug" error={E.slug?.message} hint={`/product/${watch("slug") || "…"}`}><Input {...register("slug", { onChange: () => setSlugTouched(true) })} /></Field>
          <Field label="Short description" error={E.shortDescription?.message}><Textarea rows={2} {...register("shortDescription")} /></Field>
          <Field label="Full description"><Textarea rows={6} {...register("description")} /></Field>
          <Field label="Benefits" hint="One per line. Avoid medical or unsupported claims."><Textarea rows={4} {...register("benefitsText")} /></Field>
          <Field label="Directions for use"><Textarea rows={3} {...register("directions")} /></Field>
        </Card>

        <Card>
          <div className="flex items-center justify-between"><h2 className="text-2xl">Images</h2>
            <Button type="button" size="sm" variant="soft" loading={uploading} onClick={() => fileRef.current?.click()}><ImagePlus className="h-4 w-4" />Upload</Button></div>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => upload(e.target.files)} />
          <p className="mt-1 text-xs text-muted">JPEG, PNG or WebP, up to 5 MB each. The first image is the main photo.</p>
          {images.fields.length === 0 && <p className="py-6 text-center text-sm text-muted">No images yet. Customers will see a placeholder.</p>}
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {images.fields.map((f, i) => (
              <li key={f.id} className="space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt="" className="aspect-[4/5] w-full object-cover" />
                <Input placeholder="Alt text" aria-label={`Alt text for image ${i + 1}`} {...register(`images.${i}.alt`)} className="!h-9 !text-xs" />
                <div className="flex justify-between text-xs"><button type="button" disabled={i === 0} onClick={() => images.move(i, i - 1)} className="link-underline disabled:opacity-30">← Move</button><button type="button" aria-label="Remove image" onClick={() => images.remove(i)} className="text-red-800"><Trash2 className="h-4 w-4" /></button></div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <div className="flex items-center justify-between"><h2 className="text-2xl">Sizes &amp; variants</h2>
            <Button type="button" size="sm" variant="soft" onClick={() => variants.append({ sku: "", barcode: "", name: "", price: 0, compareAtPrice: "", stock: 0, lowStockThreshold: 5, isActive: true })}><Plus className="h-4 w-4" />Add variant</Button></div>
          {E.variants?.root?.message && <p role="alert" className="mt-2 text-xs text-red-700">{E.variants.root.message}</p>}
          <div className="mt-4 space-y-4">
            {variants.fields.map((f, i) => (
              <div key={f.id} className="grid gap-3 border border-line p-4 sm:grid-cols-6">
                <Field label="Size / name" error={E.variants?.[i]?.name?.message} className="sm:col-span-2"><Input placeholder="e.g. 250g" {...register(`variants.${i}.name`)} /></Field>
                <Field label="SKU" error={E.variants?.[i]?.sku?.message} className="sm:col-span-2"><Input {...register(`variants.${i}.sku`)} /></Field>
                <Field label="Barcode (for the till scanner)" className="sm:col-span-3"><Input inputMode="numeric" placeholder="optional" {...register(`variants.${i}.barcode`)} /></Field>
                <Field label="Price (KES)" error={E.variants?.[i]?.price?.message}><Input type="number" min={0} step="1" {...register(`variants.${i}.price`)} /></Field>
                <Field label="Compare-at"><Input type="number" min={0} step="1" {...register(`variants.${i}.compareAtPrice`)} /></Field>
                <Field label="Stock" error={E.variants?.[i]?.stock?.message}><Input type="number" min={0} {...register(`variants.${i}.stock`)} /></Field>
                <Field label="Low-stock at"><Input type="number" min={0} {...register(`variants.${i}.lowStockThreshold`)} /></Field>
                <div className="flex items-end justify-end sm:col-span-2">{variants.fields.length > 1 && <button type="button" onClick={() => variants.remove(i)} className="flex items-center gap-1 text-xs text-red-800"><Trash2 className="h-4 w-4" />Remove</button>}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">Changing stock here is recorded as an inventory adjustment. Removed variants are deactivated, not deleted.</p>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-2xl">SEO</h2>
          <Field label="SEO title" error={E.seoTitle?.message} hint="Up to 70 characters. Defaults to the product name."><Input {...register("seoTitle")} /></Field>
          <Field label="SEO description" error={E.seoDescription?.message} hint="Up to 170 characters."><Textarea rows={2} {...register("seoDescription")} /></Field>
        </Card>
      </div>

      <div className="space-y-6">
        <Card className="space-y-4 lg:sticky lg:top-6">
          <Field label="Status"><Select {...register("status")}><option value="draft">Draft (hidden)</option><option value="published">Published</option><option value="archived">Archived</option></Select></Field>
          <Field label="Category"><Select {...register("categoryId")}><option value="">No category</option>{categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Badges" hint="Comma separated, e.g. Bestseller, New"><Input {...register("badgesText")} /></Field>
          <Controller control={control} name="isFeatured" render={({ field }) => <Toggle checked={field.value} onChange={field.onChange} label="Featured product" />} />
          <Controller control={control} name="isSampleData" render={({ field }) => <Toggle checked={field.value} onChange={field.onChange} label="Sample data (unconfirmed)" />} />
          <fieldset><legend className="eyebrow">Ingredients</legend>
            <ul className="mt-2 max-h-52 space-y-1.5 overflow-y-auto text-sm">
              {ingredients?.map((i) => (
                <li key={i.id}><label className="flex items-center gap-2"><input type="checkbox" className="accent-cocoa" checked={selectedIngredients.includes(i.id)} onChange={(e) => setValue("ingredientIds", e.target.checked ? [...selectedIngredients, i.id] : selectedIngredients.filter((x) => x !== i.id))} />{i.name}</label></li>
              ))}
              {!ingredients?.length && <li className="text-muted">No ingredients yet. Add them under Content.</li>}
            </ul></fieldset>
          <div className="flex gap-3 pt-2"><Button type="submit" loading={save.isPending} className="flex-1">{product ? "Save changes" : "Create product"}</Button><Button type="button" variant="ghost" onClick={() => router.push("/admin/products")}>Cancel</Button></div>
          {name && <p className="text-xs text-muted">Editing “{name}”</p>}
        </Card>
      </div>
    </form>
  );
}
