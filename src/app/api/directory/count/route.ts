import { NextResponse } from "next/server";
import { searchDirectory } from "@/lib/directory-search";

// How many the directory would show with these filters, for the button that
// applies them. Public data; "saved" alone needs the viewer's session.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { found } = await searchDirectory(
      Object.fromEntries(new URL(request.url).searchParams)
    );
    return NextResponse.json({ count: found.length });
  } catch {
    // The button then reads "Anwenden"; never leak error detail.
    return NextResponse.json({ count: null }, { status: 200 });
  }
}
