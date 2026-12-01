import { NextResponse } from "next/server";
import { normalizeText } from "@/lib/gameUtils";
import { toStoreSlug } from "@/lib/external/matching";
import { resolveExternalCoverChain } from "@/lib/external/providers";

const CACHE_TTL_MS = 1000 * 60 * 60; // 1 hora en memoria
const MAX_CACHE = 500;
const COVER_CACHE = new Map<
  string,
  { url: string; source: "steam" | "xbox" | "playstation"; expiresAt: number }
>();

/**
 * Endpoint liviano de respaldo de portadas cuando un juego no tiene `image` en nuestra DB
 * o la URL guardada falló al cargar.
 * Orden estricto: Steam -> Xbox -> PlayStation.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const title = searchParams.get("title")?.trim() ?? "";
  const slug = searchParams.get("slug")?.trim() ?? "";
  const steamAppId = searchParams.get("steamAppId")?.trim() ?? "";

  if (!title && !slug && !steamAppId) {
    return NextResponse.json({ url: null, source: null }, { status: 400 });
  }

  const key = `${slug ? toStoreSlug(slug) : normalizeText(title)}::${steamAppId}`;
  const cached = COVER_CACHE.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(
      { url: cached.url, source: cached.source },
      { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } }
    );
  }

  const resolved = await resolveExternalCoverChain(title, slug, steamAppId);
  if (resolved) {
    if (COVER_CACHE.size >= MAX_CACHE) {
      const oldest = COVER_CACHE.keys().next().value;
      if (oldest) COVER_CACHE.delete(oldest);
    }
    COVER_CACHE.set(key, { ...resolved, expiresAt: Date.now() + CACHE_TTL_MS });
    return NextResponse.json(resolved, {
      headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
    });
  }

  return NextResponse.json(
    { url: null, source: null },
    { headers: { "Cache-Control": "no-store" } }
  );
}
