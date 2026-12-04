"use client";

import { createContext, useContext } from "react";
import type { AdminQueues } from "@/lib/staff-nav";

export const AdminQueuesContext = createContext<AdminQueues>({});

export function useAdminQueues() {
  return useContext(AdminQueuesContext);
}
