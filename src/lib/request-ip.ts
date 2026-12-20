import { headers } from "next/headers";

/** Best-effort client IP from proxy headers; "unknown" if none is present. */
export async function getRequestIp(): Promise<string> {
  const h = await headers();
  return (
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    "unknown"
  );
}
