import { NextResponse } from "next/server";

const FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  "Accept-Language": "es-AR,es;q=0.9,en;q=0.8",
};

const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutos en memoria del servidor
const MAX_CACHE_ENTRIES = 300;
const MEMORY_CACHE = new Map<string, { payload: unknown; expiresAt: number }>();

const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
};

function fetchWithTimeout(url: string, timeoutMs = 2400): Promise<Response> {
  return fetch(url, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
    next: { revalidate: 3600 },
  });
}

function normalizeTitle(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function toPsSlug(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Pines exactos para títulos que no están en Steam o tienen spin-offs confusos
interface PinnedExternalGame {
  xboxProductId: string;
  xboxStoreUrl: string;
  skipSteam?: boolean;
  skipCheapShark?: boolean;
}

const PINNED_EXTERNAL_GAMES: Record<string, PinnedExternalGame> = {
  "grand-theft-auto-vi": {
    xboxProductId: "9PN8DW2WTFF8",
    xboxStoreUrl:
      "https://www.xbox.com/es-AR/games/store/grand-theft-auto-vi-ultimate-edition/9pn8dw2wtff8",
    skipSteam: true,
    skipCheapShark: true,
  },
  minecraft: {
    xboxProductId: "9NXP44L49SHJ",
    xboxStoreUrl:
      "https://www.xbox.com/es-ar/games/store/minecraft-java-bedrock-edition-for-pc/9nxp44l49shj",
    skipSteam: true,
    skipCheapShark: true,
  },
};

const EDITION_NOISE_WORDS = new Set([
  "edition",
  "deluxe",
  "ultimate",
  "standard",
  "complete",
  "definitive",
  "goty",
  "remastered",
  "remake",
  "enhanced",
  "legacy",
  "collection",
  "director",
  "directors",
  "cut",
  "for",
  "pc",
  "windows",
  "xbox",
  "series",
  "x",
  "s",
  "one",
  "ps5",
  "ps4",
  "base",
  "game",
  "bundle",
  "digital",
  "launch",
  "special",
  "gold",
  "platinum",
  "anniversary",
  "java",
  "bedrock",
  "the",
  "of",
  "and",
]);

const SPINOFF_WORDS = new Set([
  "legends",
  "dungeons",
  "story",
  "mode",
  "earth",
  "vr",
  "vfr",
  "demo",
  "trial",
  "beta",
  "prologue",
  "soundtrack",
  "ost",
  "artbook",
  "dlc",
  "season",
  "pass",
  "expansion",
  "pack",
  "upgrade",
  "skin",
  "starter",
  "coins",
  "points",
  "credits",
  "wars",
  "tactics",
  "online",
  "mobile",
  "arena",
  "kart",
  "party",
  "survivors",
  "nightreign",
  "silksong",
  "ragnarok",
  "requiem",
  "village",
  "eternal",
  "infinite",
  "miles",
  "morales",
  "below",
  "zero",
  "alyx",
  "origins",
  "odyssey",
  "valhalla",
  "mirage",
  "shadows",
  "wildlands",
  "breakpoint",
]);

function titlesMatch(query: string, candidate: string): boolean {
  const a = normalizeTitle(query);
  const b = normalizeTitle(candidate);
  if (!a || !b) return false;
  if (a === b) return true;

  const tokensA = a.split(" ");
  const tokensB = b.split(" ");

  // 1. Coincidencia estricta de números/entregas en AMBAS direcciones
  // Evita que "Portal" traiga "Portal 2", "Hades" traiga "Hades II" o "GTA VI" traiga "GTA V"
  const seqRegex = /^(\d{1,2}|i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv|xvi)$/;
  const numsA = tokensA.filter((t) => seqRegex.test(t));
  const numsB = tokensB.filter((t) => seqRegex.test(t));
  if (numsA.join(" ") !== numsB.join(" ")) {
    return false;
  }

  // 2. Bloquear spin-offs o ediciones derivadas que NO están en el título buscado
  // (ej. "Minecraft" NO debe traer "Minecraft Legends" ni "Minecraft Dungeons")
  const setA = new Set(tokensA);
  for (const t of tokensB) {
    if (SPINOFF_WORDS.has(t) && !setA.has(t)) {
      return false;
    }
  }

  // 3. Comparar palabras núcleo (ignorando sufijos de edición/plataforma)
  const coreA = tokensA.filter((w) => w.length > 1 && !EDITION_NOISE_WORDS.has(w));
  const coreB = tokensB.filter((w) => w.length > 1 && !EDITION_NOISE_WORDS.has(w));
  if (coreA.length === 0 || coreB.length === 0) return false;

  const setCoreB = new Set(coreB);
  const matchedA = coreA.filter((w) => setCoreB.has(w)).length;
  if (matchedA / coreA.length < 0.85) return false;

  // Para títulos cortos (1 palabra núcleo como "Minecraft", "DOOM", "Hades", "Portal"),
  // exigir que el candidato NO tenga palabras núcleo extra no pedidas
  const setCoreA = new Set(coreA);
  const extraInB = coreB.filter((w) => !setCoreA.has(w)).length;
  if (coreA.length === 1 && extraInB > 0) return false;
  if (extraInB > 1) return false;

  return true;
}

function translateSteamVerdict(text?: string | null): string | null {
  if (!text) return null;
  const map: Record<string, string> = {
    "Overwhelmingly Positive": "Extremadamente positivas",
    "Very Positive": "Muy positivas",
    "Positive": "Positivas",
    "Mostly Positive": "Mayormente positivas",
    "Mixed": "Variadas",
    "Mostly Negative": "Mayormente negativas",
    "Negative": "Negativas",
    "Very Negative": "Muy negativas",
    "Overwhelmingly Negative": "Extremadamente negativas",
  };
  return map[text] ?? text;
}

async function fetchPlayStationInfo(title: string, slugHint?: string) {
  const candidateSlugs = Array.from(
    new Set(
      [
        slugHint ? toPsSlug(slugHint) : "",
        toPsSlug(title),
      ].filter((s) => s.length >= 2)
    )
  ).slice(0, 2);

  for (const psSlug of candidateSlugs) {
    try {
      const pageUrl = `https://www.playstation.com/es-ar/games/${psSlug}/`;
      const pageRes = await fetchWithTimeout(pageUrl, 2000);
      if (!pageRes.ok) continue;

      const html = await pageRes.text();
      const conceptMatch =
        html.match(/"conceptId"\s*:\s*"?(\d+)"?/i) || html.match(/concept\/(\d+)/i);
      const productMatch = html.match(
        /https:\/\/store\.playstation\.com\/[a-z-]+\/product\/([A-Za-z0-9_-]+)/i
      );

      let ratingOutOf5: number | null = null;
      let ratingOutOf10: number | null = null;
      let ratingCount = 0;
      let platforms: string[] = [];
      let coverUrl: string | null = null;
      let storeUrl = pageUrl;

      const targetStoreUrl = conceptMatch?.[1]
        ? `https://store.playstation.com/es-ar/concept/${conceptMatch[1]}`
        : productMatch?.[0] ?? null;

      if (targetStoreUrl) {
        storeUrl = targetStoreUrl;
        try {
          const storeRes = await fetchWithTimeout(targetStoreUrl, 2000);
          if (storeRes.ok) {
            const storeHtml = await storeRes.text();
            const avgM = storeHtml.match(/"averageRating"\s*:\s*"?([0-9.]+)"?/);
            const cntM = storeHtml.match(/"totalRatingsCount"\s*:\s*(\d+)/);
            const platM = storeHtml.match(/"platforms"\s*:\s*\[([^\]]+)\]/);
            const coverM =
              storeHtml.match(
                /"role"\s*:\s*"(?:MASTER|PORTRAIT_BANNER|GAMEHUB_COVER_ART)"[^}]*?"url"\s*:\s*"(https:\/\/image\.api\.playstation\.com\/[^"]+)"/
              ) ||
              storeHtml.match(
                /"url"\s*:\s*"(https:\/\/image\.api\.playstation\.com\/[^"]+)"[^}]*?"role"\s*:\s*"(?:MASTER|PORTRAIT_BANNER|GAMEHUB_COVER_ART)"/
              );

            if (coverM?.[1]) {
              coverUrl = coverM[1];
            }

            if (avgM?.[1]) {
              const parsed = Number(avgM[1]);
              if (Number.isFinite(parsed) && parsed > 0) {
                ratingOutOf5 = Math.round(parsed * 100) / 100;
                ratingOutOf10 = Math.round(parsed * 2 * 10) / 10;
              }
            }
            if (cntM?.[1]) {
              ratingCount = Number(cntM[1]) || 0;
            }
            if (platM?.[1]) {
              platforms = platM[1]
                .split(",")
                .map((p) => p.replace(/["'\s]/g, ""))
                .filter((p) => /^(PS4|PS5|PSVR2?)$/i.test(p));
            }
          }
        } catch {
          // Seguir con la página oficial de PlayStation si falla store.playstation.com
        }
      }

      if (platforms.length === 0) {
        if (/\bPS5\b/.test(html)) platforms.push("PS5");
        if (/\bPS4\b/.test(html)) platforms.push("PS4");
      }

      return {
        ratingOutOf5,
        ratingOutOf10,
        ratingCount,
        platforms: Array.from(new Set(platforms)),
        coverUrl,
        storeUrl,
      };
    } catch {
      // Intentar siguiente slug candidato
    }
  }

  return null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const title = searchParams.get("title")?.trim() ?? "";
  const slugHint = searchParams.get("slug")?.trim() ?? "";
  const explicitAppId = searchParams.get("steamAppId")?.trim() ?? "";

  if (!title && !explicitAppId) {
    return NextResponse.json({ error: "Falta title o steamAppId" }, { status: 400 });
  }

  const normalizedSlug = slugHint ? toPsSlug(slugHint) : toPsSlug(title);
  const pinned = PINNED_EXTERNAL_GAMES[normalizedSlug] ?? null;

  const cacheKey = `v2::${normalizedSlug || normalizeTitle(title)}::${explicitAppId}`;
  const cached = MEMORY_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.payload, { headers: CACHE_HEADERS });
  }

  try {
    // 1. Resolver Steam App ID (saltearlo si el juego original no está en Steam, ej. Minecraft / GTA VI)
    let steamAppId: number | null =
      pinned?.skipSteam ? null : explicitAppId ? Number(explicitAppId) || null : null;

    if (!pinned?.skipSteam && !steamAppId && title) {
      try {
        const searchRes = await fetchWithTimeout(
          `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
            title
          )}&l=spanish&cc=US`,
          2200
        );
        if (searchRes.ok) {
          const searchJson = await searchRes.json();
          const items: Array<{ id: number; name: string }> = searchJson?.items ?? [];
          const best = items.find((it) => titlesMatch(title, it.name)) ?? items[0];
          if (best && titlesMatch(title, best.name)) {
            steamAppId = best.id;
          }
        }
      } catch {
        // Ignorar fallo de búsqueda Steam
      }
    }

    // 2. Consultar en paralelo con timeout estricto: Steam, CheapShark, Xbox (exacto si está pineado) y PlayStation Store AR
    const [steamDetailsRes, cheapSharkRes, xboxRes, psRes] = await Promise.allSettled([
      steamAppId
        ? fetchWithTimeout(
            `https://store.steampowered.com/api/appdetails?appids=${steamAppId}&l=spanish&cc=US`,
            2500
          ).then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null),

      title && !pinned?.skipCheapShark
        ? fetchWithTimeout(
            `https://www.cheapshark.com/api/1.0/deals?title=${encodeURIComponent(
              title
            )}&pageSize=6&exact=0`,
            2500
          ).then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null),

      pinned?.xboxProductId
        ? fetchWithTimeout(
            `https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${pinned.xboxProductId}&market=AR&languages=es-AR&MS-CV=DGU1mcuYo0WMMp+F.1`,
            2800
          ).then((r) => (r.ok ? r.json() : null))
        : title
        ? fetchWithTimeout(
            `https://displaycatalog.mp.microsoft.com/v7.0/productFamilies/Games/products?query=${encodeURIComponent(
              title
            )}&market=AR&languages=es-AR&fieldsTemplate=Browse&platformDependenciesName=Windows.Xbox&$top=5`,
            2500
          ).then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null),

      title ? fetchPlayStationInfo(title, slugHint) : Promise.resolve(null),
    ]);

    // Parse Steam Details
    let steamData: Record<string, unknown> | null = null;
    if (steamDetailsRes.status === "fulfilled" && steamDetailsRes.value && steamAppId) {
      const entry = steamDetailsRes.value[String(steamAppId)];
      if (entry?.success && entry?.data) {
        steamData = entry.data;
      }
    }

    // Parse CheapShark
    let csMatch: Record<string, string> | null = null;
    if (cheapSharkRes.status === "fulfilled" && Array.isArray(cheapSharkRes.value)) {
      const list = cheapSharkRes.value as Array<Record<string, string>>;
      csMatch =
        (steamAppId
          ? list.find((d) => String(d.steamAppID) === String(steamAppId))
          : null) ??
        list.find((d) => titlesMatch(title, d.title ?? "") && Number(d.steamRatingPercent) > 0) ??
        list.find((d) => titlesMatch(title, d.title ?? "")) ??
        null;

      if (!steamAppId && csMatch?.steamAppID) {
        steamAppId = Number(csMatch.steamAppID) || null;
      }
    }

    // Parse Xbox Official Store Rating, Poster Cover, Screenshots & Metadata
    let xboxCoverUrl: string | null = null;
    let xboxScreenshots: string[] = [];
    let xboxDeveloper: string | null = null;
    let xboxPublisher: string | null = null;
    let xboxReleaseDate: string | null = null;
    let xbox: {
      productId: string;
      title: string;
      ratingOutOf5: number | null;
      ratingOutOf10: number | null;
      ratingCount: number;
      storeUrl: string;
    } | null = null;

    if (xboxRes.status === "fulfilled" && xboxRes.value?.Products) {
      type XboxProduct = {
        ProductId?: string;
        LocalizedProperties?: Array<{
          ProductTitle?: string;
          DeveloperName?: string;
          PublisherName?: string;
          Images?: Array<{ ImagePurpose?: string; Uri?: string }>;
        }>;
        MarketProperties?: Array<{
          OriginalReleaseDate?: string;
          UsageData?: Array<{
            AggregateTimeSpan?: string;
            AverageRating?: number;
            RatingCount?: number;
          }>;
        }>;
      };
      const products = xboxRes.value.Products as XboxProduct[];
      const matchedProd = pinned?.xboxProductId
        ? products[0]
        : products.find((p) => {
            const pt = p.LocalizedProperties?.[0]?.ProductTitle ?? "";
            return titlesMatch(title, pt);
          });

      if (matchedProd?.ProductId) {
        const loc = matchedProd.LocalizedProperties?.[0];
        const imgs = loc?.Images ?? [];
        const normalizeXboxUri = (u: string) => (u.startsWith("//") ? `https:${u}` : u);

        const posterImg =
          imgs.find((i) => i.ImagePurpose === "Poster" && i.Uri) ??
          imgs.find((i) => i.ImagePurpose === "BoxArt" && i.Uri) ??
          imgs.find((i) => i.ImagePurpose === "BrandedKeyArt" && i.Uri);
        if (posterImg?.Uri) {
          xboxCoverUrl = normalizeXboxUri(posterImg.Uri);
        }

        xboxScreenshots = imgs
          .filter((i) => i.ImagePurpose === "Screenshot" && i.Uri)
          .slice(0, 6)
          .map((i) => normalizeXboxUri(i.Uri!));

        if (loc?.DeveloperName) xboxDeveloper = loc.DeveloperName;
        if (loc?.PublisherName) xboxPublisher = loc.PublisherName;

        const rawRelease = matchedProd.MarketProperties?.[0]?.OriginalReleaseDate;
        if (rawRelease) {
          const parsedDate = new Date(rawRelease);
          if (!Number.isNaN(parsedDate.getTime()) && parsedDate.getFullYear() >= 1980 && parsedDate.getFullYear() <= 2035) {
            xboxReleaseDate = parsedDate.toLocaleDateString("es-AR", {
              day: "numeric",
              month: "short",
              year: "numeric",
            });
          }
        }

        const usageList = matchedProd.MarketProperties?.[0]?.UsageData ?? [];
        const allTime =
          usageList.find((u) => u.AggregateTimeSpan === "AllTime") ?? usageList[0];
        const hasRating =
          Boolean(allTime) &&
          typeof allTime?.AverageRating === "number" &&
          allTime.AverageRating > 0;

        if (hasRating || pinned?.xboxProductId) {
          xbox = {
            productId: matchedProd.ProductId,
            title: loc?.ProductTitle ?? title,
            ratingOutOf5: hasRating
              ? Math.round((allTime!.AverageRating as number) * 10) / 10
              : null,
            ratingOutOf10: hasRating
              ? Math.round((allTime!.AverageRating as number) * 2 * 10) / 10
              : null,
            ratingCount: hasRating ? allTime?.RatingCount ?? 0 : 0,
            storeUrl:
              pinned?.xboxStoreUrl ??
              `https://www.xbox.com/es-AR/games/store/p/${matchedProd.ProductId}`,
          };
        }
      }
    }

    const playstation = psRes.status === "fulfilled" ? psRes.value : null;

    const sd = steamData as {
      developers?: string[];
      publishers?: string[];
      release_date?: { date?: string; coming_soon?: boolean };
      metacritic?: { score?: number; url?: string };
      price_overview?: {
        final_formatted?: string;
        initial_formatted?: string;
        discount_percent?: number;
      };
      is_free?: boolean;
      platforms?: { windows?: boolean; mac?: boolean; linux?: boolean };
      recommendations?: { total?: number };
      screenshots?: Array<{ path_thumbnail?: string; path_full?: string }>;
      short_description?: string;
      controller_support?: string;
    } | null;

    const steamPercent = csMatch?.steamRatingPercent ? Number(csMatch.steamRatingPercent) : 0;
    const steamCount = csMatch?.steamRatingCount
      ? Number(csMatch.steamRatingCount)
      : sd?.recommendations?.total ?? 0;

    const steam =
      steamAppId || steamPercent > 0
        ? {
            appId: steamAppId,
            ratingPercent: steamPercent > 0 ? steamPercent : null,
            ratingOutOf10: steamPercent > 0 ? Math.round((steamPercent / 10) * 10) / 10 : null,
            ratingText: translateSteamVerdict(csMatch?.steamRatingText),
            ratingCount: steamCount,
            storeUrl: steamAppId ? `https://store.steampowered.com/app/${steamAppId}/` : null,
            isFree: Boolean(sd?.is_free),
            priceFormatted: sd?.price_overview?.final_formatted ?? null,
            initialPriceFormatted: sd?.price_overview?.initial_formatted ?? null,
            discountPercent: sd?.price_overview?.discount_percent ?? 0,
          }
        : null;

    const mcScore = sd?.metacritic?.score ?? (csMatch?.metacriticScore ? Number(csMatch.metacriticScore) : 0);
    const metacritic =
      mcScore > 0
        ? {
            score: mcScore,
            url:
              sd?.metacritic?.url ??
              (csMatch?.metacriticLink
                ? `https://www.metacritic.com${csMatch.metacriticLink}`
                : null),
          }
        : null;

    const platforms: string[] = [];
    if (sd?.platforms?.windows) platforms.push("PC (Windows)");
    if (sd?.platforms?.mac) platforms.push("macOS");
    if (sd?.platforms?.linux) platforms.push("SteamOS / Linux");
    if (playstation?.platforms?.length) {
      for (const p of playstation.platforms) {
        if (!platforms.includes(p)) platforms.push(p);
      }
    } else if (playstation) {
      platforms.push("PlayStation");
    }
    if (xbox) platforms.push("Xbox");

    const steamScreenshots = (sd?.screenshots ?? [])
      .slice(0, 6)
      .map((s) => s.path_full || s.path_thumbnail)
      .filter((u): u is string => Boolean(u));

    const payload = {
      steam,
      playstation,
      xbox,
      metacritic,
      metadata: {
        developers:
          sd?.developers && sd.developers.length > 0
            ? sd.developers
            : xboxDeveloper
            ? [xboxDeveloper]
            : [],
        publishers:
          sd?.publishers && sd.publishers.length > 0
            ? sd.publishers
            : xboxPublisher
            ? [xboxPublisher]
            : [],
        releaseDate: sd?.release_date?.date ?? xboxReleaseDate ?? null,
        platforms,
        controllerSupport: sd?.controller_support ?? null,
        shortDescription: sd?.short_description ?? null,
        coverUrl: xboxCoverUrl ?? playstation?.coverUrl ?? null,
        screenshots: steamScreenshots.length > 0 ? steamScreenshots : xboxScreenshots,
      },
    };

    if (MEMORY_CACHE.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = MEMORY_CACHE.keys().next().value;
      if (oldestKey) MEMORY_CACHE.delete(oldestKey);
    }
    MEMORY_CACHE.set(cacheKey, { payload, expiresAt: Date.now() + CACHE_TTL_MS });

    return NextResponse.json(payload, { headers: CACHE_HEADERS });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error consultando APIs externas" },
      { status: 500 }
    );
  }
}
