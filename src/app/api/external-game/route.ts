import { NextResponse } from "next/server";

const FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  "Accept-Language": "es-AR,es;q=0.9,en;q=0.8",
};

const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutos en memoria del servidor
const MAX_CACHE_ENTRIES = 400;
const MEMORY_CACHE = new Map<string, { payload: unknown; expiresAt: number }>();

const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
};

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store",
};

function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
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
    .replace(/[™®©]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function stripPlatformTags(str: string): string {
  return str
    // Quitar etiquetas de consola/plataforma antes de detectar números (evita que "Series X|S" se confunda con X = 10)
    .replace(/\b(xbox\s+series\s+x\s*\|\s*s|xbox\s+series\s+x\s*\/\s*s|xbox\s+series\s+x|xbox\s+series\s+s|xbox\s+one|ps5|ps4|for\s+windows|for\s+pc|pc\s+edition)\b/gi, " ")
    .replace(/\b(tom\s+clancy['’]?s|sid\s+meier['’]?s|marvel['’]?s)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function toPsSlug(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’™®©]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Pines exactos para títulos que no están en Steam o tienen spin-offs confusos
interface PinnedExternalGame {
  xboxProductId?: string;
  xboxStoreUrl?: string;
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
  "alan-wake-2": {
    skipSteam: true,
    skipCheapShark: true,
  },
};

// Steam App IDs exactos para los juegos insignia cuyas portadas de catálogo no vienen de CDN de Steam
const KNOWN_STEAM_APP_IDS: Record<string, number> = {
  "tom-clancys-ghost-recon-breakpoint": 2231380,
  "the-evil-within": 268050,
  "civilization-vi": 289070,
  "the-last-of-us-part-i": 1888930,
  "the-last-of-us-part-ii": 2531310,
  "grand-theft-auto-v": 271590,
  "the-witcher-3-wild-hunt": 292030,
  "red-dead-redemption-2": 1174180,
  "elden-ring": 1245620,
  "god-of-war": 1593500,
  "cyberpunk-2077": 1091500,
  "hollow-knight": 367520,
  "baldurs-gate-3": 1086940,
  "hogwarts-legacy": 990080,
  "resident-evil-4-remake": 2050650,
  "marvels-spider-man-remastered": 1817070,
  "dark-souls-iii": 374320,
  "sekiro-shadows-die-twice": 814380,
  "forza-horizon-5": 1551360,
  "doom-eternal": 782330,
  "ghost-of-tsushima-directors-cut": 2215430,
  "horizon-zero-dawn": 1151640,
  cuphead: 268910,
  "dead-cells": 588650,
  hades: 1145360,
  celeste: 504230,
  "portal-2": 620,
  "half-life-alyx": 546560,
  "apex-legends": 1172470,
  "counter-strike-2": 730,
  "dota-2": 570,
  "fallout-new-vegas": 22380,
  terraria: 105600,
  "stardew-valley": 413150,
  "monster-hunter-world": 582010,
  "devil-may-cry-5": 601150,
  subnautica: 264710,
  "sea-of-thieves": 1172620,
  "no-mans-sky": 275850,
  "left-4-dead-2": 550,
  "helldivers-2": 553850,
  "black-myth-wukong": 2358720,
  palworld: 1623730,
  "lies-of-p": 1627720,
  "armored-core-vi-fires-of-rubicon": 1888160,
  starfield: 1716740,
  rust: 252490,
  "the-forest": 242760,
  "sons-of-the-forest": 1326470,
  phasmophobia: 739630,
  "project-zomboid": 108600,
  "deep-rock-galactic": 548430,
  "payday-2": 218620,
  "street-fighter-6": 1364780,
  "tekken-8": 1778820,
  "a-plague-tale": 752590,
  "nier-automata": 524220,
  "persona-5-royal": 1687950,
  "final-fantasy-vii-remake-intergrade": 1462040,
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
  "premium",
  "cross",
  "gen",
  "the",
  "of",
  "and",
  "part",
  "parte",
]);

const SPINOFF_WORDS = new Set([
  "legends",
  "dungeons",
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
  "upgrade",
  "skin",
  "starter",
  "coins",
  "points",
  "credits",
  "wars",
  "tactics",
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

const ROMAN_TO_ARABIC: Record<string, string> = {
  i: "1",
  ii: "2",
  iii: "3",
  iv: "4",
  v: "5",
  vi: "6",
  vii: "7",
  viii: "8",
  ix: "9",
  x: "10",
  xi: "11",
  xii: "12",
  xiii: "13",
  xiv: "14",
  xv: "15",
  xvi: "16",
};

function extractSeqNumbers(tokens: string[]): string[] {
  const nums: string[] = [];
  for (const t of tokens) {
    if (ROMAN_TO_ARABIC[t]) {
      nums.push(ROMAN_TO_ARABIC[t]);
    } else if (/^\d{1,2}$/.test(t)) {
      nums.push(String(Number(t)));
    }
  }
  return nums;
}

function titlesMatch(query: string, candidate: string): boolean {
  const a = normalizeTitle(stripPlatformTags(query));
  const b = normalizeTitle(stripPlatformTags(candidate));
  if (!a || !b) return false;
  if (a === b) return true;

  const tokensA = a.split(" ");
  const tokensB = b.split(" ");

  // 1. Coincidencia estricta de entregas en AMBAS direcciones (normalizando romanos <-> arábigos)
  // "Dark Souls III" == "Dark Souls 3", pero "GTA VI" != "GTA V" y "Portal" != "Portal 2"
  const numsA = extractSeqNumbers(tokensA);
  const numsB = extractSeqNumbers(tokensB);
  if (numsA.join(" ") !== numsB.join(" ")) {
    return false;
  }

  // 2. Bloquear spin-offs o contenido extra (DLC, OST, Demo, Legends, Dungeons, etc.) no presentes en el título buscado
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
  if (matchedA / coreA.length < 0.8) return false;

  // Para títulos de 1 sola palabra núcleo (ej. "Minecraft", "Hades", "Portal"), exigir 0 palabras extra
  const setCoreA = new Set(coreA);
  const extraInB = coreB.filter((w) => !setCoreA.has(w)).length;
  if (coreA.length === 1 && extraInB > 0) return false;
  if (extraInB > 2) return false;

  return true;
}

function buildCleanSearchTerm(title: string): string {
  return title
    .replace(/\b(remastered|remake|definitive edition|complete edition|director['’]?s cut|intergrade|game of the year|goty)\b/gi, "")
    .replace(/\s*\(\d{4}\)\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function translateSteamVerdict(text?: string | null): string | null {
  if (!text) return null;
  const map: Record<string, string> = {
    "Overwhelmingly Positive": "Extremadamente positivas",
    "Very Positive": "Muy positivas",
    Positive: "Positivas",
    "Mostly Positive": "Mayormente positivas",
    Mixed: "Variadas",
    "Mostly Negative": "Mayormente negativas",
    Negative: "Negativas",
    "Very Negative": "Muy negativas",
    "Overwhelmingly Negative": "Extremadamente negativas",
  };
  return map[text] ?? text;
}

async function checkYouTubeEmbeddable(videoId: string): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${videoId}`
      )}&format=json`,
      2500
    );
    return res.ok;
  } catch {
    // Si falla por red puntual, asumir que puede funcionar antes de descartarlo
    return true;
  }
}

async function searchYouTubeTrailer(title: string): Promise<string | null> {
  try {
    const q = `${title} official game trailer`;
    const res = await fetchWithTimeout(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&hl=es`,
      3800
    );
    if (!res.ok) return null;
    const html = await res.text();
    // Buscar el primer videoRenderer real en ytInitialData (ignora shorts/anuncios)
    const matches = html.matchAll(/"videoRenderer"\s*:\s*\{"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"/g);
    for (const m of matches) {
      if (m[1]) return m[1];
    }
    const fallback = html.match(/"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"/);
    return fallback?.[1] ?? null;
  } catch {
    return null;
  }
}

async function resolveTrailerYoutubeId(
  title: string,
  existingYoutubeId?: string
): Promise<string | null> {
  if (existingYoutubeId && /^[A-Za-z0-9_-]{11}$/.test(existingYoutubeId)) {
    const ok = await checkYouTubeEmbeddable(existingYoutubeId);
    if (ok) return existingYoutubeId;
  }
  return searchYouTubeTrailer(title);
}

async function fetchPlayStationInfo(title: string, slugHint?: string) {
  const cleanTitle = buildCleanSearchTerm(title);
  const candidateSlugs = Array.from(
    new Set(
      [
        slugHint ? toPsSlug(slugHint) : "",
        toPsSlug(title),
        cleanTitle ? toPsSlug(cleanTitle) : "",
      ].filter((s) => s.length >= 2)
    )
  ).slice(0, 2);

  for (const psSlug of candidateSlugs) {
    try {
      const pageUrl = `https://www.playstation.com/es-ar/games/${psSlug}/`;
      const pageRes = await fetchWithTimeout(pageUrl, 4000);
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
          const storeRes = await fetchWithTimeout(targetStoreUrl, 4000);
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
              ) ||
              storeHtml.match(
                /<meta[^>]+property="og:image"[^>]+content="(https:\/\/image\.api\.playstation\.com\/[^"]+)"/i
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
  const existingYoutubeId = searchParams.get("youtubeId")?.trim() ?? "";

  if (!title && !explicitAppId) {
    return NextResponse.json({ error: "Falta title o steamAppId" }, { status: 400 });
  }

  const normalizedSlug = slugHint ? toPsSlug(slugHint) : toPsSlug(title);
  const pinned = PINNED_EXTERNAL_GAMES[normalizedSlug] ?? null;

  const cacheKey = `v4::${normalizedSlug || normalizeTitle(title)}::${explicitAppId}::${existingYoutubeId}`;
  const cached = MEMORY_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.payload, { headers: CACHE_HEADERS });
  }

  try {
    const cleanSearch = buildCleanSearchTerm(title) || title;

    // 1. Resolver Steam App ID (URL -> mapa curado -> búsqueda en Steam)
    let steamAppId: number | null = pinned?.skipSteam
      ? null
      : explicitAppId
      ? Number(explicitAppId) || null
      : KNOWN_STEAM_APP_IDS[normalizedSlug] ?? null;

    if (!pinned?.skipSteam && !steamAppId && title) {
      const searchTerms = Array.from(new Set([title, cleanSearch].filter(Boolean)));
      for (const term of searchTerms) {
        try {
          const searchRes = await fetchWithTimeout(
            `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
              term
            )}&l=spanish&cc=US`,
            4000
          );
          if (searchRes.ok) {
            const searchJson = await searchRes.json();
            const items: Array<{ id: number; name: string }> = searchJson?.items ?? [];
            const best = items.find((it) => titlesMatch(title, it.name));
            if (best) {
              steamAppId = best.id;
              break;
            }
          }
        } catch {
          // Intentar siguiente término
        }
      }
    }

    // 2. Consultar en paralelo: Steam, CheapShark, Xbox, PlayStation y Tráiler YouTube válido
    const [steamDetailsRes, cheapSharkRes, xboxRes, psRes, ytTrailerRes] = await Promise.allSettled([
      steamAppId
        ? fetchWithTimeout(
            `https://store.steampowered.com/api/appdetails?appids=${steamAppId}&l=spanish&cc=US`,
            4500
          ).then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null),

      title && !pinned?.skipCheapShark
        ? fetchWithTimeout(
            `https://www.cheapshark.com/api/1.0/deals?title=${encodeURIComponent(
              cleanSearch
            )}&pageSize=8&exact=0`,
            4500
          ).then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null),

      pinned?.xboxProductId
        ? fetchWithTimeout(
            `https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${pinned.xboxProductId}&market=AR&languages=es-AR&MS-CV=DGU1mcuYo0WMMp+F.1`,
            4500
          ).then((r) => (r.ok ? r.json() : null))
        : title
        ? fetchWithTimeout(
            `https://displaycatalog.mp.microsoft.com/v7.0/productFamilies/Games/products?query=${encodeURIComponent(
              cleanSearch
            )}&market=AR&languages=es-AR&fieldsTemplate=Browse&platformDependenciesName=Windows.Xbox&$top=8`,
            4500
          ).then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null),

      title ? fetchPlayStationInfo(title, slugHint) : Promise.resolve(null),

      title ? resolveTrailerYoutubeId(cleanSearch, existingYoutubeId) : Promise.resolve(null),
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

      if (!pinned?.skipSteam && !steamAppId && csMatch?.steamAppID) {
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
      const matchingProducts = pinned?.xboxProductId
        ? products.slice(0, 1)
        : products.filter((p) => {
            const pt = p.LocalizedProperties?.[0]?.ProductTitle ?? "";
            return titlesMatch(title, pt);
          });

      // Preferir el producto Xbox que tenga calificación o portada Poster
      const matchedProd =
        matchingProducts.find((p) => {
          const usage = p.MarketProperties?.[0]?.UsageData ?? [];
          const allTime = usage.find((u) => u.AggregateTimeSpan === "AllTime") ?? usage[0];
          return typeof allTime?.AverageRating === "number" && allTime.AverageRating > 0;
        }) ?? matchingProducts[0];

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
          if (
            !Number.isNaN(parsedDate.getTime()) &&
            parsedDate.getFullYear() >= 1980 &&
            parsedDate.getFullYear() <= 2035
          ) {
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

        if (hasRating || pinned?.xboxProductId || xboxCoverUrl) {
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
      movies?: Array<{
        thumbnail?: string;
        mp4?: { max?: string; "480"?: string };
        webm?: { max?: string; "480"?: string };
      }>;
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

    const mcScore =
      sd?.metacritic?.score ?? (csMatch?.metacriticScore ? Number(csMatch.metacriticScore) : 0);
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

    const resolvedYoutubeId =
      ytTrailerRes.status === "fulfilled" ? ytTrailerRes.value : null;
    const firstSteamMovie = sd?.movies?.[0] ?? null;
    const steamTrailerUrl =
      firstSteamMovie?.mp4?.max ||
      firstSteamMovie?.mp4?.["480"] ||
      firstSteamMovie?.webm?.max ||
      firstSteamMovie?.webm?.["480"] ||
      null;
    const steamTrailerThumb = firstSteamMovie?.thumbnail ?? null;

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
        trailerYoutubeId: resolvedYoutubeId,
        trailerVideoUrl: steamTrailerUrl,
        trailerThumbnail: steamTrailerThumb,
        screenshots: steamScreenshots.length > 0 ? steamScreenshots : xboxScreenshots,
      },
    };

    const hasAnyUsefulData = Boolean(
      steam ||
        playstation ||
        xbox ||
        metacritic ||
        payload.metadata.coverUrl ||
        resolvedYoutubeId ||
        steamTrailerUrl
    );

    // NUNCA cachear respuestas completamente vacías (por ejemplo, si hubo un timeout puntual)
    if (hasAnyUsefulData) {
      if (MEMORY_CACHE.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = MEMORY_CACHE.keys().next().value;
        if (oldestKey) MEMORY_CACHE.delete(oldestKey);
      }
      MEMORY_CACHE.set(cacheKey, { payload, expiresAt: Date.now() + CACHE_TTL_MS });
      return NextResponse.json(payload, { headers: CACHE_HEADERS });
    }

    return NextResponse.json(payload, { headers: NO_CACHE_HEADERS });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error consultando APIs externas" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
