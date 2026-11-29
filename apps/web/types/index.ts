export interface Variant { id: string; name: string; price: number; compareAtPrice: number | null; stock: number }
export interface ProductImage { url: string; alt?: string | null }
export interface Ingredient { id: string; name: string; description: string | null; imageUrl: string | null; isConfirmed: boolean }

export interface Product {
  id: string; name: string; slug: string; shortDescription: string | null; badges: string[]; isFeatured: boolean;
  category: { id: string; name: string; slug: string } | null;
  images: ProductImage[]; variants: Variant[]; priceMin: number; priceMax: number; inStock: boolean;
  description?: string | null; directions?: string | null; benefits?: string[];
  seoTitle?: string | null; seoDescription?: string | null;
  ingredients?: Ingredient[]; related?: Product[]; rating?: { average: number | null; count: number };
}

export interface Category { id: string; name: string; slug: string; description: string | null; imageUrl: string | null; sortOrder?: number; isActive?: boolean }

export interface PublicSettings {
  store: { brandName: string; logoUrl: string | null; email: string | null; phone: string | null; address: string; openingHours: { days: string; hours: string }[]; currency: string };
  announcement: { enabled: boolean; messages: string[] };
  social: { instagram: string | null; tiktok: string | null; facebook: string | null; whatsapp: string | null };
  footer: { blurb: string };
  contact: { email: string | null; phone: string | null; whatsapp: string | null; mapUrl: string | null };
  brand_story: { heading: string; body: string; founder: string };
  payments: { mpesa: boolean; card: boolean; cod: boolean };
  shipping: { freeThreshold: number | null; internationalEnabled: boolean; pickupEnabled: boolean };
  tax: { ratePercent: number; inclusive: boolean };
  seo: { title: string; description: string };
  instagram: { handle: string; images: { url: string; link?: string }[] };
}

export interface ShippingOption {
  id: string; method: "standard" | "express" | "pickup"; label: string; fee: number; finalFee: number; estimatedDays: string | null;
  zone: { id: string; name: string; codAvailable: boolean };
}

export interface Quote {
  items: { variantId: string; productId: string; productName: string; variantName: string; imageUrl: string | null; unitPrice: number; compareAtPrice: number | null; quantity: number; stock: number; slug: string }[];
  subtotal: number; discountTotal: number; shippingTotal: number; taxTotal: number; grandTotal: number;
  shippingOptions: ShippingOption[]; selectedShipping: ShippingOption | null;
  discountApplied: string | null; discountError: string | null; codAvailable: boolean;
  issues: { variantId: string; message: string }[];
}

export interface Order {
  id: string; orderNumber: string; status: string; paymentStatus: string; paymentMethod: string; shippingMethod: string;
  subtotal: number; discountTotal: number; shippingTotal: number; taxTotal: number; grandTotal: number; discountCode: string | null;
  customerName: string; customerEmail: string; customerPhone: string; shippingAddress: any | null;
  trackingNumber: string | null; carrier: string | null; deliveryNotes: string | null;
  createdAt: string; paidAt: string | null; shippedAt: string | null; deliveredAt: string | null;
  orderItems?: { id: string; productName: string; variantName: string; sku: string; imageUrl: string | null; unitPrice: number; quantity: number; lineTotal: number }[];
  payments?: { id: string; method: string; status: string; amount: number; receiptNumber: string | null; failureReason: string | null; createdAt: string }[];
  orderNotes?: { id: string; body: string; createdAt: string }[];
}

export interface Address {
  id: string; label: string | null; fullName: string; phone: string; country: string; county: string | null; town: string;
  estate: string | null; street: string | null; postalCode: string | null; instructions: string | null; isDefault: boolean;
}
