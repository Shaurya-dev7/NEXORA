"use client";

import { useQuery } from "@tanstack/react-query";
import { useAppAuth } from "@/hooks/useAppAuth";
import { useAuthSync } from "@/hooks/useAuthSync";
import { nexoraApi } from "@/lib/api";

export function useEscrowsList() {
  const { ready, authenticated, getAccessToken } = useAppAuth();
  const { syncedUser, isSynced } = useAuthSync();

  return useQuery({
    queryKey: ["escrows", syncedUser?.id ?? null, isSynced],
    enabled: ready && authenticated && isSynced,
    queryFn: async () => {
      const token = await getAccessToken();
      if (!token) throw new Error("Missing authentication token");
      const data = await nexoraApi.listEscrows(token);
      return data.escrows;
    }
  });
}

export function useEscrowDetail(id: string) {
  const { ready, authenticated, getAccessToken } = useAppAuth();
  const { syncedUser, isSynced } = useAuthSync();

  return useQuery({
    queryKey: ["escrow", id, syncedUser?.id ?? null, isSynced],
    enabled: ready && authenticated && isSynced && Boolean(id),
    refetchInterval: 15_000,
    queryFn: async () => {
      const token = await getAccessToken();
      if (!token) throw new Error("Missing authentication token");
      const data = await nexoraApi.getEscrow(token, id);
      return data.escrow;
    }
  });
}
