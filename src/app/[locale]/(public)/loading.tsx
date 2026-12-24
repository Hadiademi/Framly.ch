import { AuthShell } from "@/components/auth-shell";
import { Skeleton } from "@/components/ui/skeleton";

// The loading boundary lives in each route group, not in [locale]: a
// boundary above everything made every response stream, so even URLs that
// match no route answered 200 instead of 404 (see [...rest]/page.tsx).
export default function AuthLoading() {
  return (
    <AuthShell>
      <Skeleton className="h-[1em] w-[min(7em,90%)] text-[clamp(42px,4.5vw,76px)]" />
      <Skeleton className="h-[1em] w-[min(5em,60%)] text-[clamp(42px,4.5vw,76px)]" />
      <Skeleton className="mt-6 h-[220px] w-full" />
    </AuthShell>
  );
}
