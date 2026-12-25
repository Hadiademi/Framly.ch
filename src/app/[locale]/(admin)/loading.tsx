import { PageLoading } from "@/components/page-loading";

// Only the admin pages have a loading boundary: their lists take a while. All
// other pages are ready sooner than the 300 ms React keeps a skeleton standing,
// so there it would only slow them down (see components/app-link.tsx). Never
// one in [locale]: above everything it made every response stream, and URLs
// that match no route answered 200 instead of 404 (see [...rest]/page.tsx).
export default PageLoading;
