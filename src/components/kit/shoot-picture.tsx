import Image from "next/image";
import type { Place } from "@/lib/swiss-places";
import { ReliefCrop } from "./map";

/**
 * What a shoot looks like in a list: its client's own photo, or, without one,
 * the country around the place. Never a photo of something else. Fills its
 * parent (Row's `picture`, or any positioned box).
 */
export function ShootPicture({
  url,
  place,
  label,
  sizes = "200px",
  zoom,
  large,
}: {
  /** Signed URL of the first reference photo (lib/shoot-cover.ts). */
  url: string | null | undefined;
  place: Pick<Place, "x" | "y"> | null;
  /** What the map shows, "Relief rund um Thun" (reliefText); a photo is decoration here. */
  label?: string;
  sizes?: string;
  zoom?: number;
  large?: boolean;
}) {
  if (!url) return <ReliefCrop place={place} label={label} zoom={zoom} large={large} />;
  return (
    <Image
      src={url}
      alt=""
      fill
      sizes={sizes}
      className="object-cover"
      // Local Supabase answers on http://127.0.0.1, which Next refuses to fetch.
      unoptimized={url.startsWith("http://")}
    />
  );
}
