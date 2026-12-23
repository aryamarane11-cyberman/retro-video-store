import { NextRequest, NextResponse } from "next/server";

const ALLOWED_EXACT_HOSTS = new Set([
  "a.ltrbxd.com",
  "s.ltrbxd.com",
  "ltrbxd.com",
  "letterboxd.com",
  "image.tmdb.org",
]);

function isAllowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return ALLOWED_EXACT_HOSTS.has(host);
}

export async function GET(request: NextRequest) {
  const rawUrl = request.nextUrl.searchParams.get("url");

  if (!rawUrl) {
    return NextResponse.json(
      { error: "Missing url parameter" },
      { status: 400 }
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json(
      { error: "Invalid url parameter" },
      { status: 400 }
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return NextResponse.json(
      { error: "Unsupported protocol" },
      { status: 400 }
    );
  }

  if (!isAllowedHost(parsed.hostname)) {
    return NextResponse.json(
      { error: "Host not allowlisted" },
      { status: 403 }
    );
  }

  try {
    const upstream = await fetch(parsed.toString(), {
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      },
      signal: AbortSignal.timeout(9000),
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Upstream returned ${upstream.status}` },
        { status: upstream.status >= 400 ? upstream.status : 502 }
      );
    }

    const contentType = upstream.headers.get("content-type") ?? "";
    if (!contentType.startsWith("image/")) {
      return NextResponse.json(
        { error: "Upstream response was not an image" },
        { status: 502 }
      );
    }

    const buffer = await upstream.arrayBuffer();
    if (buffer.byteLength === 0) {
      return NextResponse.json(
        { error: "Upstream image was empty" },
        { status: 502 }
      );
    }

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "TimeoutError";
    return NextResponse.json(
      { error: isTimeout ? "Image fetch timed out" : "Image fetch failed" },
      { status: isTimeout ? 504 : 502 }
    );
  }
}
