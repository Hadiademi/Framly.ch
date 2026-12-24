import { PageLoading } from "@/components/page-loading";

/** Dark from the start, like the page. */
export default function PricingLoading() {
  return (
    <div data-night="page">
      <PageLoading />
    </div>
  );
}
