import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";

const ALLOWED_MODELS = new Set(["taxi.glb", "parking.glb", "building.glb"]);

function modelExists(fileName: string): boolean {
  if (!ALLOWED_MODELS.has(fileName)) {
    return false;
  }
  const fullPath = path.join(process.cwd(), "public", "models", fileName);
  try {
    return fs.statSync(fullPath).isFile();
  } catch {
    return false;
  }
}

export async function HEAD(request: NextRequest) {
  const file = request.nextUrl.searchParams.get("file") ?? "";
  const exists = modelExists(file);
  return new NextResponse(null, {
    status: 200,
    headers: {
      "X-Model-Available": exists ? "true" : "false",
      "Cache-Control": "public, max-age=300",
    },
  });
}

export async function GET(request: NextRequest) {
  const file = request.nextUrl.searchParams.get("file");
  if (file) {
    const exists = modelExists(file);
    return NextResponse.json(
      { file, exists },
      {
        status: 200,
        headers: {
          "X-Model-Available": exists ? "true" : "false",
          "Cache-Control": "public, max-age=300",
        },
      }
    );
  }

  return NextResponse.json(
    {
      taxi: modelExists("taxi.glb"),
      parking: modelExists("parking.glb"),
      building: modelExists("building.glb"),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=300",
      },
    }
  );
}
