import { z } from "zod";
import { INVENTORY_REASONS, ORDER_STATUSES, PAYMENT_METHODS, SHIPPING_METHODS } from "./constants";

export const uuid = z.string().uuid();
export const slugSchema = z.string().min(2).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "lowercase letters, numbers and hyphens only");

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "At least 8 characters").max(72),
  fullName: z.string().min(2).max(120),
  phone: z.string().max(30).optional(),
});
export const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });
export const forgotPasswordSchema = z.object({ email: z.string().email() });
export const updatePasswordSchema = z.object({ password: z.string().min(8).max(72) });

export const addressSchema = z.object({
  label: z.string().max(40).optional(),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(9).max(20),
  country: z.string().length(2).default("KE"),
  county: z.string().max(80).optional().nullable(),
  town: z.string().min(2).max(120),
  estate: z.string().max(120).optional().nullable(),
  street: z.string().max(200).optional().nullable(),
  postalCode: z.string().max(20).optional().nullable(),
  instructions: z.string().max(500).optional().nullable(),
  isDefault: z.boolean().optional(),
});
export type AddressInput = z.infer<typeof addressSchema>;

export const profileUpdateSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().max(30).optional().nullable(),
});

export const cartItemSchema = z.object({ variantId: uuid, quantity: z.number().int().min(1).max(50) });

/** Cart lines carry identifiers only. Prices are always re-read server-side. */
export const checkoutSchema = z.object({
  items: z.array(cartItemSchema).min(1).max(50),
  customer: z.object({
    fullName: z.string().min(2).max(120),
    email: z.string().email(),
    phone: z.string().min(9).max(20),
    country: z.string().length(2).default("KE"),
  }),
  address: addressSchema.omit({ label: true, isDefault: true }).optional(), // optional for pickup
  shippingMethod: z.enum(SHIPPING_METHODS),
  paymentMethod: z.enum(PAYMENT_METHODS),
  discountCode: z.string().max(40).optional(),
  idempotencyKey: z.string().min(8).max(100),
  mpesaPhone: z.string().max(20).optional(),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const quoteSchema = z.object({
  items: z.array(cartItemSchema).max(50),
  country: z.string().length(2).default("KE"),
  county: z.string().optional().nullable(),
  shippingMethod: z.enum(SHIPPING_METHODS).optional(),
  discountCode: z.string().max(40).optional(),
});

export const variantInputSchema = z.object({
  id: uuid.optional(),
  sku: z.string().min(2).max(60),
  barcode: z.string().max(40).nullable().optional(),
  name: z.string().min(1).max(80),
  price: z.number().min(0),
  compareAtPrice: z.number().min(0).nullable().optional(),
  stock: z.number().int().min(0).default(0),
  lowStockThreshold: z.number().int().min(0).default(5),
  isActive: z.boolean().default(true),
});

export const productInputSchema = z.object({
  name: z.string().min(2).max(160),
  slug: slugSchema,
  categoryId: uuid.nullable().optional(),
  shortDescription: z.string().max(400).optional().nullable(),
  description: z.string().max(10000).optional().nullable(),
  benefits: z.array(z.string().max(200)).max(12).default([]),
  directions: z.string().max(2000).optional().nullable(),
  ingredientIds: z.array(uuid).default([]),
  badges: z.array(z.string().max(30)).max(5).default([]),
  isFeatured: z.boolean().default(false),
  status: z.enum(["draft", "published", "archived"]).default("draft"),
  isSampleData: z.boolean().default(false),
  seoTitle: z.string().max(70).optional().nullable(),
  seoDescription: z.string().max(170).optional().nullable(),
  images: z.array(z.object({ url: z.string().refine((u) => /^https?:\/\//.test(u) || (u.startsWith("/") && !u.startsWith("//")), "Enter a full image URL or a site path like /images/photo.jpg"), alt: z.string().max(200).optional().nullable() })).max(12).default([]),
  variants: z.array(variantInputSchema).min(1).max(30),
});
export type ProductInput = z.infer<typeof productInputSchema>;

export const categoryInputSchema = z.object({
  name: z.string().min(2).max(80),
  slug: slugSchema,
  description: z.string().max(500).optional().nullable(),
  imageUrl: z.string().url().optional().nullable(),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

export const ingredientInputSchema = z.object({
  name: z.string().min(2).max(80),
  description: z.string().max(500).optional().nullable(),
  imageUrl: z.string().url().optional().nullable(),
  isConfirmed: z.boolean().default(false),
});

export const inventoryAdjustmentSchema = z.object({
  variantId: uuid,
  delta: z.number().int().refine((n) => n !== 0, "Change cannot be zero"),
  reason: z.enum(INVENTORY_REASONS),
  note: z.string().max(300).optional(),
});

export const orderUpdateSchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  trackingNumber: z.string().max(100).optional().nullable(),
  carrier: z.string().max(100).optional().nullable(),
  deliveryNotes: z.string().max(500).optional().nullable(),
  note: z.string().max(1000).optional(),
});

export const discountInputSchema = z.object({
  code: z.string().min(3).max(40).regex(/^[A-Z0-9_-]+$/, "Uppercase letters, numbers, - and _"),
  type: z.enum(["percentage", "fixed", "free_shipping"]),
  value: z.number().min(0).default(0),
  minSubtotal: z.number().min(0).default(0),
  startsAt: z.string().datetime().nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  usageLimit: z.number().int().min(1).nullable().optional(),
  isActive: z.boolean().default(true),
}).refine((d) => d.type !== "percentage" || d.value <= 100, { message: "Percentage cannot exceed 100", path: ["value"] });

export const reviewInputSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().max(120).optional(),
  body: z.string().min(5).max(2000),
});

export const newsletterSchema = z.object({ email: z.string().email() });

export const shippingZoneInputSchema = z.object({
  name: z.string().min(2).max(80),
  country: z.string().min(1).max(2),
  counties: z.array(z.string()).default([]),
  active: z.boolean().default(true),
  codAvailable: z.boolean().default(false),
});
export const shippingRateInputSchema = z.object({
  zoneId: uuid,
  method: z.enum(SHIPPING_METHODS),
  label: z.string().min(2).max(80),
  fee: z.number().min(0),
  freeThreshold: z.number().min(0).nullable().optional(),
  estimatedDays: z.string().max(40).nullable().optional(),
  active: z.boolean().default(true),
});

export const settingsPatchSchema = z.record(z.string().min(1).max(60), z.unknown());
