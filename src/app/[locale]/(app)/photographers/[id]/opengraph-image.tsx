import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";
import { ratingText } from "@/components/kit/words";
import { getPublicProfile } from "./data";

// The picture of a shared link to a photographer: name, town and rating.
export const alt = "Framly photographer profile";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const PAPER = "#ffffff";
const INK = "#0a0a0a";
const QUIET = "#767672";
const ACCENT = "#c8462c";

export default async function Image({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const [profile, t, tReview] = await Promise.all([
    getPublicProfile(id),
    getTranslations({ locale, namespace: "kit" }),
    getTranslations({ locale, namespace: "review" }),
  ]);

  // A missing profile still gets a picture, just without a name on it.
  const title = profile?.name ?? "Photo & video. Direct. Across Switzerland.";
  const rating =
    profile && profile.rating.count > 0
      ? `${ratingText(t, profile.rating.avg)}, ${tReview("count", { count: profile.rating.count })}`
      : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: PAPER,
          color: INK,
          padding: "72px 80px",
          fontFamily: "sans-serif",
          letterSpacing: -2,
        }}
      >
        <div style={{ display: "flex", fontSize: 44, fontWeight: 600 }}>
          Framly<span style={{ color: ACCENT }}>.</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 88, lineHeight: 1.08 }}>
          <div style={{ display: "flex", fontWeight: 600 }}>{title}</div>
          {profile?.city ? (
            <div style={{ display: "flex", color: QUIET }}>{profile.city}</div>
          ) : null}
          {rating ? (
            <div style={{ display: "flex", marginTop: 28, fontSize: 36, letterSpacing: -1 }}>
              {rating}
            </div>
          ) : null}
        </div>
      </div>
    ),
    size
  );
}
