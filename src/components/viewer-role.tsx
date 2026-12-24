"use client";

import { createContext, useContext, type ReactNode } from "react";

type Role = "client" | "photographer";

const ViewerRole = createContext<Role | null>(null);

/** Tells the loading states below who is looking (null: a visitor). */
export function ViewerRoleProvider({
  role,
  children,
}: {
  role: Role | null;
  children: ReactNode;
}) {
  return <ViewerRole value={role}>{children}</ViewerRole>;
}

/** One loading state for clients, another for everybody else. */
export function ByRole({ client, others }: { client: ReactNode; others: ReactNode }) {
  return useContext(ViewerRole) === "client" ? client : others;
}
