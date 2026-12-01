import { NextResponse } from "next/server";
import { fetchWithTimeout } from "@/lib/external/providers";

export interface SteamImportedReviewItem {
  appId: number;
  gameTitle: string;
  headerImage?: string;
  genres?: string[];
  shortDescription?: string;
  recommended: boolean;
  hoursPlayed: number | null;
  body: string;
  dateText: string;
  suggestedRating: number;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parseSteamInput(raw: string): { type: "profiles" | "id"; value: string } | null {
  const clean = raw.trim();
  if (!clean) return null;

  const profileUrlMatch = clean.match(/steamcommunity\.com\/profiles\/(\d{17})/i);
  if (profileUrlMatch?.[1]) return { type: "profiles", value: profileUrlMatch[1] };

  const customUrlMatch = clean.match(/steamcommunity\.com\/id\/([^/?#]+)/i);
  if (customUrlMatch?.[1]) return { type: "id", value: customUrlMatch[1] };

  if (/^\d{17}$/.test(clean)) return { type: "profiles", value: clean };

  if (/^[A-Za-z0-9_-]{2,64}$/.test(clean)) return { type: "id", value: clean };

  return null;
}

function parseSteamRecommendedHtml(html: string): SteamImportedReviewItem[] {
  const items: SteamImportedReviewItem[] = [];
  // Evita cortar por `review_box_content` — solo el contenedor principal `review_box`
  const blocks = html.split(/class="review_box(?:\s[^"]*)?"/i).slice(1);

  for (const block of blocks) {
    const appMatch =
      block.match(/steamcommunity\.com\/app\/(\d+)/i) ??
      block.match(/\/recommended\/(\d+)/i) ??
      block.match(/\/app\/(\d+)/i);
    if (!appMatch?.[1]) continue;
    const appId = Number(appMatch[1]);
    if (!appId) continue;

    const recommended = !/icon_thumbsDown|No recomendado|Not Recommended/i.test(block);

    const hoursBlock =
      block.match(/<div\s+class="hours[^"]*"[^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? "";
    const hoursMatch = hoursBlock.match(/([0-9][0-9.,]*)\s*(?:hrs?|horas?|h)\b/i);
    const hoursPlayed = hoursMatch?.[1]
      ? Number(hoursMatch[1].replace(/,/g, "")) || null
      : null;

    const dateMatch =
      block.match(/<div\s+class="posted[^"]*"[^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? "";
    const dateText = decodeHtmlEntities(dateMatch);

    // Steam suele incluir espacio final en `class="content "` y puede contener divs internos (spoilers, bbcode)
    const bodyMatch =
      block.match(
        /<div\s+class="content[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<div\s+class="posted/i
      )?.[1] ??
      block.match(/<div\s+class="content[^"]*"[^>]*>([\s\S]*?)<\/div>/i)?.[1] ??
      "";
    const body = decodeHtmlEntities(bodyMatch);

    if (!body) continue;

    items.push({
      appId,
      gameTitle: `Steam App #${appId}`,
      recommended,
      hoursPlayed,
      body,
      dateText,
      suggestedRating: recommended ? 8 : 4,
    });
  }

  return items;
}

async function fetchSteamAppMeta(appId: number): Promise<{
  name?: string;
  headerImage?: string;
  genres?: string[];
  shortDescription?: string;
} | null> {
  try {
    const res = await fetchWithTimeout(
      `https://store.steampowered.com/api/appdetails?appids=${appId}&l=spanish`,
      4000
    );
    if (!res.ok) return null;
    const json = await res.json();
    const entry = json?.[String(appId)];
    if (!entry?.success || !entry.data) return null;
    const d = entry.data;
    return {
      name: typeof d.name === "string" ? d.name.trim() : undefined,
      headerImage: typeof d.header_image === "string" ? d.header_image : undefined,
      genres: Array.isArray(d.genres)
        ? d.genres
            .map((g: { description?: string }) => g?.description)
            .filter((x: unknown): x is string => typeof x === "string")
            .slice(0, 3)
        : undefined,
      shortDescription:
        typeof d.short_description === "string"
          ? decodeHtmlEntities(d.short_description)
          : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Trae las reseñas públicas publicadas por un usuario en Steam (hasta 3 páginas = ~30 reseñas)
 * usando su SteamID64 (obtenido por Steam OpenID) o su link/ID de perfil público.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawInput = searchParams.get("steamId")?.trim() ?? "";

  const parsed = parseSteamInput(rawInput);
  if (!parsed) {
    return NextResponse.json(
      { error: "Ingresá tu SteamID64, nombre de perfil o link completo de Steam." },
      { status: 400 }
    );
  }

  const baseUrl = `https://steamcommunity.com/${parsed.type}/${encodeURIComponent(
    parsed.value
  )}/recommended/`;

  try {
    const pages = await Promise.allSettled([
      fetchWithTimeout(`${baseUrl}?p=1&l=spanish`, 5500).then((r) => (r.ok ? r.text() : "")),
      fetchWithTimeout(`${baseUrl}?p=2&l=spanish`, 5500).then((r) => (r.ok ? r.text() : "")),
      fetchWithTimeout(`${baseUrl}?p=3&l=spanish`, 5500).then((r) => (r.ok ? r.text() : "")),
    ]);

    const firstHtml = pages[0].status === "fulfilled" ? pages[0].value : "";
    if (!firstHtml) {
      return NextResponse.json(
        { error: "No pudimos leer ese perfil de Steam. Verificá que el link o ID sea correcto." },
        { status: 404 }
      );
    }

    if (
      /The specified profile could not be found|No se pudo encontrar el perfil especificado/i.test(
        firstHtml
      )
    ) {
      return NextResponse.json(
        { error: "No encontramos ese perfil de Steam. Revisá tu SteamID o URL." },
        { status: 404 }
      );
    }

    if (/profile_private_info|This profile is private|Este perfil es privado/i.test(firstHtml)) {
      return NextResponse.json(
        {
          error:
            "Tu perfil de Steam está configurado como privado. Cambiá la privacidad de tu perfil y detalles de juegos a Público un momento para sincronizar tus reseñas.",
          isPrivate: true,
        },
        { status: 403 }
      );
    }

    const personaMatch =
      firstHtml.match(/class="whiteLink persona_name_text_content"[^>]*>([\s\S]*?)<\/a>/i) ??
      firstHtml.match(/<title>Steam Community :: ([^<:]+?)(?:\s*::|\s*<\/title>)/i);
    const personaName = personaMatch?.[1] ? decodeHtmlEntities(personaMatch[1]) : parsed.value;

    const seenApps = new Set<number>();
    const allReviews: SteamImportedReviewItem[] = [];

    for (const p of pages) {
      if (p.status !== "fulfilled" || !p.value) continue;
      for (const item of parseSteamRecommendedHtml(p.value)) {
        if (!seenApps.has(item.appId)) {
          seenApps.add(item.appId);
          allReviews.push(item);
        }
      }
    }

    // Completar el título real y portada de cada juego desde Steam Store appdetails en paralelo
    if (allReviews.length > 0) {
      const metaResults = await Promise.allSettled(
        allReviews.map((rev) => fetchSteamAppMeta(rev.appId))
      );
      for (let i = 0; i < allReviews.length; i++) {
        const res = metaResults[i];
        if (res.status === "fulfilled" && res.value) {
          if (res.value.name) allReviews[i].gameTitle = res.value.name;
          if (res.value.headerImage) allReviews[i].headerImage = res.value.headerImage;
          if (res.value.genres?.length) allReviews[i].genres = res.value.genres;
          if (res.value.shortDescription) {
            allReviews[i].shortDescription = res.value.shortDescription;
          }
        }
      }
    }

    return NextResponse.json({
      personaName,
      steamRef: parsed.value,
      reviews: allReviews,
    });
  } catch {
    return NextResponse.json(
      { error: "Error conectando con Steam Community. Intentá nuevamente en unos segundos." },
      { status: 500 }
    );
  }
}
