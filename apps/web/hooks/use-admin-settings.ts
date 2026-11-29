"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";

export function useAdminSettings() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin", "settings"], queryFn: async () => (await api<Record<string, any>>("/admin/settings")).data });
  const save = useMutation({
    mutationFn: (patch: Record<string, unknown>) => api("/admin/settings", { method: "PATCH", json: patch }),
    onSuccess: () => { toast.success("Settings saved"); qc.invalidateQueries({ queryKey: ["admin", "settings"] }); qc.invalidateQueries({ queryKey: ["settings"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  return { ...q, save };
}
