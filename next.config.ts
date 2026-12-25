import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

// Low-risk, enforcing site-wide security headers. These don't change app
// behavior — they just tell browsers to be stricter about how the site is
// embedded/loaded.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
];

// Derive the configured Supabase origin (both REST and realtime schemes) from
// env at build time so connect-src can be explicit rather than relying only
// on the broad `https:`/`wss:` fallback below. This matters for local/
// self-hosted Supabase over plain HTTP (ws://127.0.0.1:54321 realtime), which
// a `wss:`-only policy would silently block.
function supabaseConnectOrigins(): string[] {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return [];
  try {
    const u = new URL(url);
    const wsProtocol = u.protocol === "https:" ? "wss:" : "ws:";
    return [`${u.protocol}//${u.host}`, `${wsProtocol}//${u.host}`];
  } catch {
    return [];
  }
}

/**
 * The only place the image optimizer fetches from: our own storage. A pattern
 * for every Supabase project would let anybody resize their pictures on our
 * bill.
 */
function storagePattern() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return [];
  const { protocol, hostname, port } = new URL(url);
  return [
    {
      protocol: protocol === "http:" ? ("http" as const) : ("https" as const),
      hostname,
      port,
      pathname: "/storage/v1/object/**",
    },
  ];
}

/** Next refuses to fetch from this computer unless told otherwise. */
const localSupabase = /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""
);

// Content-Security-Policy: allows self + Supabase REST/realtime (https:/wss:,
// plus the exact configured origin so local ws:// Supabase also works) +
// images from data:/blob:/https: (avatars, Unsplash, Supabase storage) +
// inline styles (Tailwind runtime) + Next's inline hydration scripts. Verified
// against a production build (landing, login, /home, directory, shoot detail,
// messages, pricing) with zero console violations, so it ships enforcing
// rather than report-only.
const cspDirectives = [
  "default-src 'self'",
  // 'unsafe-eval' ONLY in development — React dev mode uses eval() for
  // debugging (HMR/callstacks); production React never does, so prod ships
  // without it (stricter). Omitting it in dev breaks `next dev` with CSP
  // eval violations.
  `script-src 'self' 'unsafe-inline'${
    process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"
  }`,
  "style-src 'self' 'unsafe-inline'",
  // Like connect-src below, img-src needs the EXPLICIT configured Supabase
  // origin for local/self-hosted stacks over plain HTTP: storage public URLs
  // are `http://127.0.0.1:54321/...` locally, and the `https:` source alone
  // silently blocks them (thumbnails render as empty boxes only in local
  // testing). Hosted Supabase is https and was always covered; production
  // policy is unchanged by this addition.
  [
    "img-src",
    "'self'",
    "data:",
    "blob:",
    "https:",
    ...supabaseConnectOrigins().filter((o) => o.startsWith("http:")),
  ].join(" "),
  ["connect-src", "'self'", "https:", "wss:", ...supabaseConnectOrigins()].join(" "),
  "font-src 'self' data:",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // File uploads (portfolio, cover, avatar, shoot refs) travel through
      // server actions as FormData. The framework default is 1MB, which
      // silently rejected any normal phone photo BEFORE our own validation
      // (5MB, clean "invalid_file" error) could run. 6MB = app cap + headroom.
      bodySizeLimit: "6mb",
    },
  },
  images: {
    remotePatterns: storagePattern(),
    dangerouslyAllowLocalIP: localSupabase,
    // The default sizes plus 16 px, for the previews (src/lib/portfolio-photo.ts).
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [...securityHeaders, { key: "Content-Security-Policy", value: cspDirectives }],
      },
      {
        // The landing page's relief pictures (2-4 MB). Files in /public are
        // revalidated on every visit by default; these never change, a new
        // set goes into a new folder (v2).
        source: "/relief/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
