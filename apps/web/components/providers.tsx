"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { Toaster } from "sonner";
import { ApiError } from "@/lib/api";

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2 } },
  }));
  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster position="top-center" toastOptions={{ style: { background: "#fbf8fc", color: "#2b2433", border: "1px solid #e9e2f2", borderRadius: 0 } }} />
    </QueryClientProvider>
  );
}
