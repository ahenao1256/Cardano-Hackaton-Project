"use client";

import { useQuery } from "@tanstack/react-query";
import { getDataSource } from "./index";
import { agentLogsQueryOptions, vaultQueryOptions } from "./queries";

/** Estado de la bóveda, con polling de 2 s. */
export function useVault() {
  return useQuery(vaultQueryOptions(getDataSource()));
}

/** Logs del agente (el más reciente primero), con polling de 2 s. */
export function useAgentLogs() {
  return useQuery(agentLogsQueryOptions(getDataSource()));
}
