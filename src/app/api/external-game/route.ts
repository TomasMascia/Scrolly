import { NextResponse } from "next/server";
import { normalizeText } from "@/lib/gameUtils";
import {
  buildCleanSearchTerm,
  PINNED_EXTERNAL_GAMES,
  titlesMatch,
  toStoreSlug,
  translateSteamVerdict,
} from "@/lib/external/matching";
import {
  fetchEpicGameInfo,
  fetchPlayStationInfo,
  fetchSteamBrowseReviewSummary,
  fetchSteamCommunityReviews,
  fetchUsdToArsRate,
  fetchWithTimeout,
  fetchXboxCommunityReviews,
  fetchXboxInfo,
  formatArsPrice,
  formatUsdPrice,
  parseSteamRequirementsHtml,
  parseUsdFromFormatted,
  resolveSteamAppId,
  resolveTrailerYoutubeId,
  type PlatformSystemRequirements,
} from "@/lib/external/providers";

const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutos
const MAX_CACHE_ENTRIES = 400;
const MEMORY_CACHE = new Map<string, { payload: unknown; expiresAt: number }>();

const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
};

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store",
};

interface RawSteamRequirements {
  minimum?: string;
  recommended?: string;
}

interface RawSteamAppData {
  developers?: string[];
  publishers?: string[];
  release_date?: { date?: string; coming_soon?: boolean };
  metacritic?: { score?: number; url?: string };
  price_overview?: {
    currency?: string;
    initial?: number;
    final?: number;
    final_formatted?: string;
    initial_formatted?: string;
    discount_percent?: number;
  };
  is_free?: boolean;
  platforms?: { windows?: boolean; mac?: boolean; linux?: boolean };
  pc_requirements?: RawSteamRequirements | unknown[];
  mac_requirements?: RawSteamRequirements | unknown[];
  linux_requirements?: RawSteamRequirements | unknown[];
  recommendations?: { total?: number };
  screenshots?: Array<{ path_thumbnail?: string; path_full?: string }>;
  movies?: Array<{
    thumbnail?: string;
    mp4?: { max?: string; "480"?: string };
    webm?: { max?: string; "480"?: string };
  }>;
  short_description?: string;
  controller_support?: string;
}

function extractPlatformReqs(
  raw?: RawSteamRequirements | unknown[]
): PlatformSystemRequirements | null {
  if (!raw || Array.isArray(raw)) return null;
  const minimum = parseSteamRequirementsHtml(raw.minimum);
  const recommended = parseSteamRequirementsHtml(raw.recommended);
  if (minimum.length === 0 && recommended.length === 0) return null;
  return { minimum, recommended };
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

  const normalizedSlug = slugHint ? toStoreSlug(slugHint) : toStoreSlug(title);
  const pinned = PINNED_EXTERNAL_GAMES[normalizedSlug] ?? null;

  const cacheKey = `v8::${normalizedSlug || normalizeText(title)}::${explicitAppId}::${existingYoutubeId}`;
  const cached = MEMORY_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.payload, { headers: CACHE_HEADERS });
  }

  try {
    const cleanSearch = buildCleanSearchTerm(title) || title;

    // 1. Resolver Steam App ID (reutilizando providers.ts)
    let steamAppId = await resolveSteamAppId(title, normalizedSlug, explicitAppId);

    // 2. Consultar en paralelo: Steam AR details, Steam porcentaje oficial, Steam reviews, CheapShark, Xbox, PlayStation, Epic Games, YouTube y cotización ARS
    const [
      steamDetailsRes,
      steamSummaryRes,
      steamReviewsRes,
      cheapSharkRes,
      xboxRes,
      psRes,
      epicRes,
      ytTrailerRes,
      usdArsRateRes,
    ] = await Promise.allSettled([
      steamAppId
        ? fetchWithTimeout(
            `https://store.steampowered.com/api/appdetails?appids=${steamAppId}&l=spanish&cc=AR`,
            4500
          ).then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null),

      steamAppId ? fetchSteamBrowseReviewSummary(steamAppId) : Promise.resolve(null),

      steamAppId ? fetchSteamCommunityReviews(steamAppId) : Promise.resolve([]),

      title && !pinned?.skipCheapShark
        ? fetchWithTimeout(
            `https://www.cheapshark.com/api/1.0/deals?title=${encodeURIComponent(
              cleanSearch
            )}&pageSize=8&exact=0`,
            4500
          ).then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null),

      fetchXboxInfo(title, normalizedSlug),
      title ? fetchPlayStationInfo(title, slugHint) : Promise.resolve(null),
      title ? fetchEpicGameInfo(title) : Promise.resolve(null),
      title ? resolveTrailerYoutubeId(cleanSearch, existingYoutubeId) : Promise.resolve(null),
      fetchUsdToArsRate(),
    ]);

    // Parse Steam
    let sd: RawSteamAppData | null = null;
    if (steamDetailsRes.status === "fulfilled" && steamDetailsRes.value && steamAppId) {
      const entry = steamDetailsRes.value[String(steamAppId)];
      if (entry?.success && entry?.data) sd = entry.data as RawSteamAppData;
    }

    // Parse CheapShark
    let csMatch: Record<string, string> | null = null;
    if (cheapSharkRes.status === "fulfilled" && Array.isArray(cheapSharkRes.value)) {
      const list = cheapSharkRes.value as Array<Record<string, string>>;
      csMatch =
        (steamAppId ? list.find((d) => String(d.steamAppID) === String(steamAppId)) : null) ??
        list.find((d) => titlesMatch(title, d.title ?? "") && Number(d.steamRatingPercent) > 0) ??
        list.find((d) => titlesMatch(title, d.title ?? "")) ??
        null;

      if (!pinned?.skipSteam && !steamAppId && csMatch?.steamAppID) {
        steamAppId = Number(csMatch.steamAppID) || null;
      }
    }

    const xboxFull = xboxRes.status === "fulfilled" ? xboxRes.value : null;
    const playstation = psRes.status === "fulfilled" ? psRes.value : null;
    const epicRaw = epicRes.status === "fulfilled" ? epicRes.value : null;
    const resolvedYoutubeId = ytTrailerRes.status === "fulfilled" ? ytTrailerRes.value : null;
    const usdToArsRate =
      usdArsRateRes.status === "fulfilled" && usdArsRateRes.value > 0
        ? usdArsRateRes.value
        : 1450;
    const steamReviews = steamReviewsRes.status === "fulfilled" ? steamReviewsRes.value : [];
    const xboxReviews = xboxFull?.productId
      ? await fetchXboxCommunityReviews(xboxFull.productId)
      : [];

    const steamSummary = steamSummaryRes.status === "fulfilled" ? steamSummaryRes.value : null;
    const steamPercent =
      steamSummary?.percentPositive ??
      (csMatch?.steamRatingPercent ? Number(csMatch.steamRatingPercent) : 0);
    const steamCount =
      steamSummary?.reviewCount ||
      (csMatch?.steamRatingCount ? Number(csMatch.steamRatingCount) : 0) ||
      sd?.recommendations?.total ||
      0;
    const steamVerdict =
      steamSummary?.reviewScoreLabel ?? translateSteamVerdict(csMatch?.steamRatingText);

    // Precios de Steam Argentina (USD oficial + conversión en pesos argentinos ARS)
    const steamPriceUsd =
      typeof sd?.price_overview?.final === "number" && sd.price_overview.final > 0
        ? sd.price_overview.final / 100
        : parseUsdFromFormatted(sd?.price_overview?.final_formatted);
    const steamInitialUsd =
      typeof sd?.price_overview?.initial === "number" && sd.price_overview.initial > 0
        ? sd.price_overview.initial / 100
        : parseUsdFromFormatted(sd?.price_overview?.initial_formatted);
    const steamPriceArs =
      steamPriceUsd !== null && steamPriceUsd > 0 ? Math.round(steamPriceUsd * usdToArsRate) : null;

    const steam =
      steamAppId || steamPercent > 0
        ? {
            appId: steamAppId,
            ratingPercent: steamPercent > 0 ? steamPercent : null,
            ratingOutOf10: steamPercent > 0 ? Math.round((steamPercent / 10) * 10) / 10 : null,
            ratingText: steamVerdict,
            ratingCount: steamCount,
            storeUrl: steamAppId ? `https://store.steampowered.com/app/${steamAppId}/` : null,
            isFree: Boolean(sd?.is_free),
            priceUsd: steamPriceUsd,
            priceFormatted: sd?.is_free
              ? "Gratis"
              : steamPriceUsd !== null && steamPriceUsd > 0
              ? formatUsdPrice(steamPriceUsd)
              : sd?.price_overview?.final_formatted ?? null,
            initialPriceFormatted:
              steamInitialUsd !== null && steamPriceUsd !== null && steamInitialUsd > steamPriceUsd
                ? formatUsdPrice(steamInitialUsd)
                : sd?.price_overview?.initial_formatted ?? null,
            priceArs: steamPriceArs,
            priceArsFormatted: steamPriceArs !== null ? formatArsPrice(steamPriceArs) : null,
            discountPercent: sd?.price_overview?.discount_percent ?? 0,
          }
        : null;

    // Precios de Xbox Store AR (nativo en ARS + equivalente en USD)
    const xboxPriceUsd =
      xboxFull?.priceArs && xboxFull.priceArs > 0
        ? Math.round((xboxFull.priceArs / usdToArsRate) * 100) / 100
        : null;

    const xbox =
      xboxFull && (xboxFull.ratingOutOf5 !== null || pinned?.xboxProductId || xboxFull.posterUrl)
        ? {
            productId: xboxFull.productId,
            title: xboxFull.title,
            ratingOutOf5: xboxFull.ratingOutOf5,
            ratingOutOf10: xboxFull.ratingOutOf10,
            ratingCount: xboxFull.ratingCount,
            storeUrl: xboxFull.storeUrl,
            isFree: xboxFull.isFree,
            priceArs: xboxFull.priceArs,
            priceArsFormatted: xboxFull.isFree
              ? "Gratis"
              : xboxFull.priceArs !== null && xboxFull.priceArs > 0
              ? formatArsPrice(xboxFull.priceArs)
              : null,
            initialPriceArsFormatted:
              xboxFull.initialPriceArs && xboxFull.priceArs && xboxFull.initialPriceArs > xboxFull.priceArs
                ? formatArsPrice(xboxFull.initialPriceArs)
                : null,
            priceUsd: xboxPriceUsd,
            priceUsdFormatted: xboxPriceUsd !== null ? formatUsdPrice(xboxPriceUsd) : null,
            discountPercent: xboxFull.discountPercent,
          }
        : null;

    // Precios de Epic Games (USD + conversión a ARS)
    const epicPriceUsd = epicRaw && !epicRaw.isFree ? parseUsdFromFormatted(epicRaw.priceFormatted) : null;
    const epicPriceArs =
      epicPriceUsd !== null && epicPriceUsd > 0 ? Math.round(epicPriceUsd * usdToArsRate) : null;
    const epic = epicRaw
      ? {
          ...epicRaw,
          priceUsd: epicPriceUsd,
          priceFormatted: epicRaw.isFree
            ? epicRaw.priceFormatted || "Gratis"
            : epicPriceUsd !== null && epicPriceUsd > 0
            ? formatUsdPrice(epicPriceUsd)
            : epicRaw.priceFormatted,
          priceArs: epicPriceArs,
          priceArsFormatted: epicPriceArs !== null ? formatArsPrice(epicPriceArs) : null,
        }
      : null;

    // Precios de PlayStation Store AR (USD + conversión a ARS)
    const psPriceArs =
      playstation?.priceUsd && playstation.priceUsd > 0
        ? Math.round(playstation.priceUsd * usdToArsRate)
        : null;

    const mcScore =
      sd?.metacritic?.score ?? (csMatch?.metacriticScore ? Number(csMatch.metacriticScore) : 0);
    const metacritic =
      mcScore > 0
        ? {
            score: mcScore,
            url:
              sd?.metacritic?.url ??
              (csMatch?.metacriticLink ? `https://www.metacritic.com${csMatch.metacriticLink}` : null),
          }
        : null;

    const winReqs = extractPlatformReqs(sd?.pc_requirements);
    const macReqs = extractPlatformReqs(sd?.mac_requirements);
    const linuxReqs = extractPlatformReqs(sd?.linux_requirements);
    const systemRequirements =
      winReqs || macReqs || linuxReqs
        ? {
            ...(winReqs ? { windows: winReqs } : {}),
            ...(macReqs ? { mac: macReqs } : {}),
            ...(linuxReqs ? { linux: linuxReqs } : {}),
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

    const firstSteamMovie = sd?.movies?.[0] ?? null;
    const steamTrailerUrl =
      firstSteamMovie?.mp4?.max ||
      firstSteamMovie?.mp4?.["480"] ||
      firstSteamMovie?.webm?.max ||
      firstSteamMovie?.webm?.["480"] ||
      null;

    const payload = {
      usdToArsRate,
      steam,
      playstation: playstation
        ? {
            ratingOutOf5: playstation.ratingOutOf5,
            ratingOutOf10: playstation.ratingOutOf10,
            ratingCount: playstation.ratingCount,
            platforms: playstation.platforms,
            storeUrl: playstation.storeUrl,
            isFree: playstation.isFree,
            priceUsd: playstation.priceUsd,
            priceFormatted: playstation.priceFormatted,
            initialPriceFormatted: playstation.initialPriceFormatted,
            priceArs: psPriceArs,
            priceArsFormatted: psPriceArs !== null ? formatArsPrice(psPriceArs) : null,
            discountPercent: playstation.discountPercent,
          }
        : null,
      xbox,
      epic,
      metacritic,
      systemRequirements,
      externalReviews: {
        steam: steamReviews,
        xbox: xboxReviews,
      },
      metadata: {
        developers:
          sd?.developers && sd.developers.length > 0
            ? sd.developers
            : xboxFull?.developer
            ? [xboxFull.developer]
            : [],
        publishers:
          sd?.publishers && sd.publishers.length > 0
            ? sd.publishers
            : xboxFull?.publisher
            ? [xboxFull.publisher]
            : [],
        releaseDate: sd?.release_date?.date ?? xboxFull?.releaseDate ?? null,
        platforms,
        controllerSupport: sd?.controller_support ?? null,
        shortDescription: sd?.short_description ?? null,
        coverUrl: xboxFull?.posterUrl ?? playstation?.coverUrl ?? null,
        trailerYoutubeId: resolvedYoutubeId,
        trailerVideoUrl: steamTrailerUrl,
        trailerThumbnail: firstSteamMovie?.thumbnail ?? null,
        screenshots: steamScreenshots.length > 0 ? steamScreenshots : xboxFull?.screenshots ?? [],
      },
    };

    const hasAnyUsefulData = Boolean(
      steam ||
        playstation ||
        xbox ||
        epic ||
        metacritic ||
        payload.metadata.coverUrl ||
        resolvedYoutubeId ||
        steamTrailerUrl ||
        steamReviews.length > 0 ||
        xboxReviews.length > 0
    );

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
