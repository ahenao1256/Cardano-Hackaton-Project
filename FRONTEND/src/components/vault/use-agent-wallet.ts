"use client";

import { useQuery } from "@tanstack/react-query";
import { getDataSource } from "@/lib/data";

/** Wallet del agente del backend (`GET /api/wallet/agent-info`); no cambia durante la sesión. */
export function useAgentWallet() {
  return useQuery({
    queryKey: ["agent-wallet"],
    queryFn: () => getDataSource().getAgentWallet(),
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
  });
}
