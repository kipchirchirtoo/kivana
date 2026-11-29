export interface CatalogItem {
  variantId: string; productId: string; productName: string; variantName: string; sku: string; barcode: string | null;
  price: number; stock: number; lowStockThreshold: number; imageUrl: string | null; category: string | null; categorySlug: string | null;
}
export interface PosQuote {
  subtotal: number; discountTotal: number; taxTotal: number; grandTotal: number; discountApplied: string | null; discountError: string | null;
  issues: { variantId: string; message: string }[]; lines: { variantId: string; unitPrice: number; quantity: number; stock: number }[];
}
export interface PosSale {
  id: string; orderNumber: string; status: string; paymentMethod: "cash" | "mpesa" | "card"; paymentStatus: string;
  subtotal: number; discountTotal: number; taxTotal: number; grandTotal: number; discountCode: string | null;
  customerName: string; customerPhone: string; cashTendered: number | null; cashChange: number | null; createdAt: string;
  orderItems: { productName: string; variantName: string; sku: string; unitPrice: number; quantity: number; lineTotal: number }[];
  payments: { id: string; receiptNumber: string | null; status: string }[];
}
