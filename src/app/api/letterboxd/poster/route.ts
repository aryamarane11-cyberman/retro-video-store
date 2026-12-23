import { NextRequest, NextResponse } from "next/server";

const ALLOWED_HOSTS = new Set([
  "letterboxd.com",
  "www.letterboxd.com",
  "boxd.it",
]);

export async function GET(request: NextRequest) {
  const rawUri = request.nextUrl.searchParams.get("uri")?.trim() ?? "";
  if (!rawUri) {
    return NextResponse.json({ error: "Missing uri" }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUri);
  } catch {
    return NextResponse.json({ error: "Invalid uri" }, { status: 400 });
  }

  if (
    (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
    !ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())
  ) {
    return NextResponse.json({ error: "Host not allowed" }, { status: 403 });
  }

  try {
    const res = await fetch(parsed.toString(), {
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(6000),
    });

    if (res.status === 403 || res.status === 429) {
      return NextResponse.json(
        { posterUrl: null, blocked: true },
        { status: 200 }
      );
    }

    if (!res.ok) {
      return NextResponse.json(
        { posterUrl: null, blocked: false },
        { status: 200 }
      );
    }

    const html = await res.text();

    // Primary: application/ld+json "image" field (vertical 2:3 poster URL)
    const ldMatch = html.match(
      /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i
    );
    if (ldMatch) {
      const imgMatch = ldMatch[1].match(/"image"\s*:\s*"([^"]+)"/);
      if (imgMatch?.[1]) {
        return NextResponse.json(
          { posterUrl: imgMatch[1].replace(/\\u0026/g, "&") },
          {
            status: 200,
            headers: { "Cache-Control": "public, max-age=86400" },
          }
        );
      }
    }

    // Fallback: og:image meta tag
    const ogMatch = html.match(
      /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i
    );
    if (ogMatch?.[1]) {
      return NextResponse.json(
        { posterUrl: ogMatch[1].replace(/&amp;/g, "&") },
        {
          status: 200,
          headers: { "Cache-Control": "public, max-age=86400" },
        }
      );
    }

    return NextResponse.json({ posterUrl: null }, { status: 200 });
  } catch {
    return NextResponse.json({ posterUrl: null }, { status: 200 });
  }
}
