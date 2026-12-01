import {
  buildCleanSearchTerm,
  KNOWN_STEAM_APP_IDS,
  PINNED_EXTERNAL_GAMES,
  titlesMatch,
  toStoreSlug,
} from "@/lib/external/matching";

export const EXTERNAL_FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  "Accept-Language": "es-AR,es;q=0.9,en;q=0.8",
};

export function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
  return fetch(url, {
    headers: EXTERNAL_FETCH_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
    next: { revalidate: 3600 },
  });
}

// =========================================================================
// UTILIDADES DE MONEDA (ARS / USD) Y REQUISITOS DE SISTEMA
// =========================================================================
let cachedUsdArsRate: { rate: number; expiresAt: number } | null = null;
const FALLBACK_USD_ARS_RATE = 1450;

export async function fetchUsdToArsRate(): Promise<number> {
  if (cachedUsdArsRate && cachedUsdArsRate.expiresAt > Date.now()) {
    return cachedUsdArsRate.rate;
  }
  try {
    const res = await fetchWithTimeout("https://dolarapi.com/v1/dolares/oficial", 2500);
    if (res.ok) {
      const json = (await res.json()) as { venta?: number; compra?: number };
      const venta = Number(json?.venta ?? json?.compra ?? 0);
      if (Number.isFinite(venta) && venta > 100) {
        cachedUsdArsRate = { rate: venta, expiresAt: Date.now() + 1000 * 60 * 60 };
        return venta;
      }
    }
  } catch {
    // Usar cotización de respaldo
  }
  return cachedUsdArsRate?.rate ?? FALLBACK_USD_ARS_RATE;
}

export function formatArsPrice(amount: number): string {
  return `AR$ ${Math.round(amount).toLocaleString("es-AR")}`;
}

export function formatUsdPrice(amount: number): string {
  return `US$ ${amount.toFixed(2)}`;
}

export function parseUsdFromFormatted(raw?: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^0-9.,]/g, "").trim();
  if (!cleaned) return null;
  // Si usa coma decimal sin punto (ej: "19,99") convertir a punto
  const normalized =
    cleaned.includes(",") && !cleaned.includes(".")
      ? cleaned.replace(",", ".")
      : cleaned.replace(/,/g, "");
  const num = Number(normalized);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export interface SystemRequirementRow {
  label?: string;
  value: string;
}

export interface PlatformSystemRequirements {
  minimum: SystemRequirementRow[];
  recommended: SystemRequirementRow[];
}

function decodeReqEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&reg;|®/g, "®")
    .replace(/&trade;|™/g, "™")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseSteamRequirementsHtml(raw?: string | null): SystemRequirementRow[] {
  if (!raw || typeof raw !== "string") return [];
  const rows: SystemRequirementRow[] = [];

  // 1. Extraer cada <li> dentro del HTML de Steam
  const liRegex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  let match: RegExpExecArray | null;
  while ((match = liRegex.exec(raw)) !== null) {
    const inner = match[1];
    const strongMatch = inner.match(/<strong[^>]*>([\s\S]*?)<\/strong>([\s\S]*)/i);
    if (strongMatch) {
      const label = decodeReqEntities(strongMatch[1].replace(/<[^>]+>/g, "")).replace(/:+$/, "").trim();
      const value = decodeReqEntities(strongMatch[2].replace(/<[^>]+>/g, "")).replace(/^:+/, "").trim();
      if (value) {
        rows.push(label ? { label, value } : { value });
      }
    } else {
      const plain = decodeReqEntities(inner.replace(/<[^>]+>/g, ""));
      if (plain) rows.push({ value: plain });
    }
  }

  // 2. Respaldo si Steam devolvió líneas separadas por <br> sin <li>
  if (rows.length === 0) {
    const lines = raw
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .split("\n")
      .map((l) => decodeReqEntities(l))
      .filter((l) => l && !/^(mínimo|minimum|recomendado|recommended):?$/i.test(l));

    for (const line of lines) {
      const colonIdx = line.indexOf(":");
      if (colonIdx > 1 && colonIdx < 32) {
        const label = line.slice(0, colonIdx).trim();
        const value = line.slice(colonIdx + 1).trim();
        if (value) rows.push({ label, value });
      } else {
        rows.push({ value: line });
      }
    }
  }

  return rows;
}

// =========================================================================
// 1. STEAM PROVIDER
// =========================================================================
export async function resolveSteamAppId(
  title: string,
  normalizedSlug: string,
  explicitAppId?: string
): Promise<number | null> {
  const pinned = PINNED_EXTERNAL_GAMES[normalizedSlug];
  if (pinned?.skipSteam) return null;

  if (explicitAppId) {
    const parsed = Number(explicitAppId);
    if (parsed > 0) return parsed;
  }

  if (KNOWN_STEAM_APP_IDS[normalizedSlug]) {
    return KNOWN_STEAM_APP_IDS[normalizedSlug];
  }

  if (!title) return null;

  const cleanSearch = buildCleanSearchTerm(title);
  const searchTerms = Array.from(new Set([title, cleanSearch].filter(Boolean)));
  for (const term of searchTerms) {
    try {
      const res = await fetchWithTimeout(
        `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
          term
        )}&l=spanish&cc=US`,
        3800
      );
      if (!res.ok) continue;
      const json = await res.json();
      const items: Array<{ id: number; name: string }> = json?.items ?? [];
      const best = items.find((it) => titlesMatch(title, it.name));
      if (best) return best.id;
    } catch {
      // Probar siguiente término
    }
  }
  return null;
}

export function getSteamLandscapeCover(appId: number): string {
  return `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`;
}

export interface SteamBrowseReviewSummary {
  percentPositive: number | null;
  reviewCount: number;
  reviewScoreLabel: string | null;
}

export async function fetchSteamBrowseReviewSummary(
  appId: number
): Promise<SteamBrowseReviewSummary | null> {
  try {
    const input = JSON.stringify({
      ids: [{ appid: appId }],
      context: { language: "spanish", country_code: "AR" },
      data_request: { include_reviews: true },
    });
    const res = await fetchWithTimeout(
      `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(
        input
      )}`,
      3800
    );
    if (!res.ok) return null;
    const json = await res.json();
    const summary = json?.response?.store_items?.[0]?.reviews?.summary_filtered;
    if (!summary) return null;
    const pct = Number(summary.percent_positive ?? 0);
    const cnt = Number(summary.review_count ?? 0);
    const label =
      typeof summary.review_score_label === "string" && summary.review_score_label.trim()
        ? summary.review_score_label.trim()
        : null;
    if (pct <= 0 && cnt <= 0) return null;
    return {
      percentPositive: pct > 0 ? pct : null,
      reviewCount: cnt,
      reviewScoreLabel: label,
    };
  } catch {
    return null;
  }
}

// =========================================================================
// 2. XBOX STORE PROVIDER (AR)
// =========================================================================
export interface XboxResolvedInfo {
  productId: string;
  title: string;
  ratingOutOf5: number | null;
  ratingOutOf10: number | null;
  ratingCount: number;
  storeUrl: string;
  posterUrl: string | null;
  landscapeUrl: string | null;
  screenshots: string[];
  developer: string | null;
  publisher: string | null;
  releaseDate: string | null;
  priceArs: number | null;
  initialPriceArs: number | null;
  discountPercent: number;
  isFree: boolean;
}

interface RawXboxProduct {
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
  DisplaySkuAvailabilities?: Array<{
    Availabilities?: Array<{
      Actions?: string[];
      OrderManagementData?: {
        Price?: {
          CurrencyCode?: string;
          ListPrice?: number;
          MSRP?: number;
        };
      };
    }>;
  }>;
}

export async function fetchXboxInfo(
  title: string,
  normalizedSlug: string
): Promise<XboxResolvedInfo | null> {
  const pinned = PINNED_EXTERNAL_GAMES[normalizedSlug];
  const cleanSearch = buildCleanSearchTerm(title) || title;

  const url = pinned?.xboxProductId
    ? `https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${pinned.xboxProductId}&market=AR&languages=es-AR&MS-CV=DGU1mcuYo0WMMp+F.1`
    : title
    ? `https://displaycatalog.mp.microsoft.com/v7.0/productFamilies/Games/products?query=${encodeURIComponent(
        cleanSearch
      )}&market=AR&languages=es-AR&fieldsTemplate=Browse&platformDependenciesName=Windows.Xbox&$top=8`
    : null;

  if (!url) return null;

  try {
    const res = await fetchWithTimeout(url, 4500);
    if (!res.ok) return null;
    const json = await res.json();
    const products = (json?.Products ?? []) as RawXboxProduct[];
    if (products.length === 0) return null;

    const matching = pinned?.xboxProductId
      ? products.slice(0, 1)
      : products.filter((p) => {
          const pt = p.LocalizedProperties?.[0]?.ProductTitle ?? "";
          return titlesMatch(title, pt);
        });

    const matchedProd =
      matching.find((p) => {
        const usage = p.MarketProperties?.[0]?.UsageData ?? [];
        const allTime = usage.find((u) => u.AggregateTimeSpan === "AllTime") ?? usage[0];
        return typeof allTime?.AverageRating === "number" && allTime.AverageRating > 0;
      }) ?? matching[0];

    if (!matchedProd?.ProductId) return null;

    const loc = matchedProd.LocalizedProperties?.[0];
    const imgs = loc?.Images ?? [];
    const normUri = (u: string) => (u.startsWith("//") ? `https:${u}` : u);

    const posterImg =
      imgs.find((i) => i.ImagePurpose === "Poster" && i.Uri) ??
      imgs.find((i) => i.ImagePurpose === "BoxArt" && i.Uri) ??
      imgs.find((i) => i.ImagePurpose === "BrandedKeyArt" && i.Uri);

    const landscapeImg =
      imgs.find((i) => i.ImagePurpose === "SuperHeroArt" && i.Uri) ??
      imgs.find((i) => i.ImagePurpose === "TitledHeroArt" && i.Uri) ??
      imgs.find((i) => i.ImagePurpose === "BrandedKeyArt" && i.Uri) ??
      imgs.find((i) => i.ImagePurpose === "FeaturePromotionalSquareArt" && i.Uri) ??
      posterImg;

    const screenshots = imgs
      .filter((i) => i.ImagePurpose === "Screenshot" && i.Uri)
      .slice(0, 6)
      .map((i) => normUri(i.Uri!));

    let releaseDate: string | null = null;
    const rawRelease = matchedProd.MarketProperties?.[0]?.OriginalReleaseDate;
    if (rawRelease) {
      const parsedDate = new Date(rawRelease);
      if (
        !Number.isNaN(parsedDate.getTime()) &&
        parsedDate.getFullYear() >= 1980 &&
        parsedDate.getFullYear() <= 2035
      ) {
        releaseDate = parsedDate.toLocaleDateString("es-AR", {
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

    // Extraer precio oficial en ARS si DisplaySkuAvailabilities viene en la respuesta
    let priceArs: number | null = null;
    let initialPriceArs: number | null = null;
    let discountPercent = 0;
    let isFree = false;

    for (const sku of matchedProd.DisplaySkuAvailabilities ?? []) {
      for (const avail of sku.Availabilities ?? []) {
        const actions = avail.Actions ?? [];
        if (actions.length > 0 && !actions.includes("Purchase")) continue;
        const p = avail.OrderManagementData?.Price;
        if (!p || typeof p.ListPrice !== "number") continue;
        if (p.CurrencyCode && p.CurrencyCode !== "ARS") continue;

        if (p.ListPrice === 0 && (p.MSRP ?? 0) === 0) {
          isFree = true;
          priceArs = 0;
          break;
        }
        if (p.ListPrice > 0) {
          priceArs = p.ListPrice;
          initialPriceArs = typeof p.MSRP === "number" && p.MSRP > p.ListPrice ? p.MSRP : null;
          if (initialPriceArs && initialPriceArs > priceArs) {
            discountPercent = Math.round(((initialPriceArs - priceArs) / initialPriceArs) * 100);
          }
          break;
        }
      }
      if (priceArs !== null || isFree) break;
    }

    return {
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
      posterUrl: posterImg?.Uri ? normUri(posterImg.Uri) : null,
      landscapeUrl: landscapeImg?.Uri ? normUri(landscapeImg.Uri) : null,
      screenshots,
      developer: loc?.DeveloperName ?? null,
      publisher: loc?.PublisherName ?? null,
      releaseDate,
      priceArs,
      initialPriceArs,
      discountPercent,
      isFree,
    };
  } catch {
    return null;
  }
}

// =========================================================================
// 3. PLAYSTATION STORE PROVIDER (AR)
// =========================================================================
export interface PlayStationResolvedInfo {
  ratingOutOf5: number | null;
  ratingOutOf10: number | null;
  ratingCount: number;
  platforms: string[];
  coverUrl: string | null;
  landscapeUrl: string | null;
  storeUrl: string;
  priceUsd: number | null;
  priceFormatted: string | null;
  initialPriceFormatted: string | null;
  discountPercent: number;
  isFree: boolean;
}

export async function fetchPlayStationInfo(
  title: string,
  slugHint?: string
): Promise<PlayStationResolvedInfo | null> {
  const cleanTitle = buildCleanSearchTerm(title);
  const candidateSlugs = Array.from(
    new Set(
      [
        slugHint ? toStoreSlug(slugHint) : "",
        toStoreSlug(title),
        cleanTitle ? toStoreSlug(cleanTitle) : "",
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
      const pageOgImage =
        html.match(
          /<meta[^>]+property="og:image"[^>]+content="(https:\/\/[^"]+)"/i
        )?.[1] ?? null;

      let ratingOutOf5: number | null = null;
      let ratingOutOf10: number | null = null;
      let ratingCount = 0;
      let platforms: string[] = [];
      let coverUrl: string | null = null;
      let landscapeUrl: string | null = pageOgImage;
      let storeUrl = pageUrl;
      let priceUsd: number | null = null;
      let priceFormatted: string | null = null;
      let initialPriceFormatted: string | null = null;
      let discountPercent = 0;
      let isFree = false;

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
            const heroM =
              storeHtml.match(
                /"role"\s*:\s*"(?:GAMEHUB_COVER_ART|BACKGROUND_LAYER_ART|EDITION_KEY_ART)"[^}]*?"url"\s*:\s*"(https:\/\/image\.api\.playstation\.com\/[^"]+)"/
              ) || coverM;

            if (coverM?.[1]) coverUrl = coverM[1];
            if (heroM?.[1]) landscapeUrl = heroM[1];

            if (avgM?.[1]) {
              const parsed = Number(avgM[1]);
              if (Number.isFinite(parsed) && parsed > 0) {
                ratingOutOf5 = Math.round(parsed * 100) / 100;
                ratingOutOf10 = Math.round(parsed * 2 * 10) / 10;
              }
            }
            if (cntM?.[1]) ratingCount = Number(cntM[1]) || 0;
            if (platM?.[1]) {
              platforms = platM[1]
                .split(",")
                .map((p) => p.replace(/["'\s]/g, ""))
                .filter((p) => /^(PS4|PS5|PSVR2?)$/i.test(p));
            }

            // Extraer precio oficial de PlayStation Store AR (en USD)
            const basePriceRaw = storeHtml.match(/"basePrice"\s*:\s*"([^"]+)"/)?.[1] ?? null;
            const discPriceRaw = storeHtml.match(/"discountedPrice"\s*:\s*"([^"]+)"/)?.[1] ?? null;
            const discTextRaw = storeHtml.match(/"discountText"\s*:\s*"([^"]+)"/)?.[1] ?? null;
            const activePriceRaw = discPriceRaw || basePriceRaw;
            if (activePriceRaw) {
              if (/gratis|free/i.test(activePriceRaw)) {
                isFree = true;
                priceUsd = 0;
                priceFormatted = "Gratis";
              } else {
                const parsedUsd = parseUsdFromFormatted(activePriceRaw);
                if (parsedUsd !== null && parsedUsd > 0) {
                  priceUsd = parsedUsd;
                  priceFormatted = formatUsdPrice(parsedUsd);
                  const baseUsd = parseUsdFromFormatted(basePriceRaw);
                  if (baseUsd && baseUsd > parsedUsd) {
                    initialPriceFormatted = formatUsdPrice(baseUsd);
                    discountPercent = Math.round(((baseUsd - parsedUsd) / baseUsd) * 100);
                  } else if (discTextRaw) {
                    const pctM = discTextRaw.match(/(\d+)\s*%/);
                    if (pctM?.[1]) discountPercent = Number(pctM[1]) || 0;
                  }
                }
              }
            }
          }
        } catch {
          // Seguir con datos de la página principal de PlayStation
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
        coverUrl: coverUrl ?? pageOgImage,
        landscapeUrl: landscapeUrl ?? coverUrl,
        storeUrl,
        priceUsd,
        priceFormatted,
        initialPriceFormatted,
        discountPercent,
        isFree,
      };
    } catch {
      // Probar siguiente slug candidato
    }
  }

  return null;
}

// =========================================================================
// 4. EPIC GAMES STORE PROVIDER (Precios, Gratis de la semana y Catálogo)
// =========================================================================
export interface EpicResolvedInfo {
  title: string;
  isFree: boolean;
  priceFormatted: string | null;
  initialPriceFormatted: string | null;
  discountPercent: number;
  storeUrl: string;
}

export interface EpicCatalogItem {
  id: string;
  title: string;
  image: string;
  description: string;
  isFree: boolean;
  priceFormatted: string;
  initialPriceFormatted: string | null;
  discountPercent: number;
  storeUrl: string;
}

interface RawEpicFreeElement {
  id?: string;
  title?: string;
  description?: string;
  productSlug?: string | null;
  urlSlug?: string | null;
  catalogNs?: { mappings?: Array<{ pageSlug?: string }> };
  offerMappings?: Array<{ pageSlug?: string }>;
  keyImages?: Array<{ type?: string; url?: string }>;
  price?: {
    totalPrice?: {
      discountPrice?: number;
      originalPrice?: number;
      fmtPrice?: { originalPrice?: string; discountPrice?: string };
    };
  };
  promotions?: {
    promotionalOffers?: Array<{
      promotionalOffers?: Array<{
        startDate?: string;
        endDate?: string;
        discountSetting?: { discountPercentage?: number };
      }>;
    }>;
  } | null;
}

let epicFreeCache: { items: EpicCatalogItem[]; expiresAt: number } | null = null;

export async function fetchEpicFreeGames(): Promise<EpicCatalogItem[]> {
  if (epicFreeCache && epicFreeCache.expiresAt > Date.now()) {
    return epicFreeCache.items;
  }
  try {
    const res = await fetchWithTimeout(
      "https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=es-ES&country=AR&allowCountries=AR",
      4500
    );
    if (!res.ok) return [];
    const json = await res.json();
    const elements: RawEpicFreeElement[] =
      json?.data?.Catalog?.searchStore?.elements ?? [];

    const now = Date.now();
    const items: EpicCatalogItem[] = [];

    for (const el of elements) {
      if (!el.title) continue;
      const promoOffers = el.promotions?.promotionalOffers?.[0]?.promotionalOffers ?? [];
      const activeFree = promoOffers.some((offer) => {
        const start = offer.startDate ? Date.parse(offer.startDate) : 0;
        const end = offer.endDate ? Date.parse(offer.endDate) : 0;
        const pct = offer.discountSetting?.discountPercentage;
        return pct === 0 && start <= now && end >= now;
      });
      const discountPrice = el.price?.totalPrice?.discountPrice ?? -1;
      const isCurrentlyFree = activeFree || discountPrice === 0;
      if (!isCurrentlyFree) continue;

      const imgs = el.keyImages ?? [];
      const wideImg =
        imgs.find((i) => i.type === "OfferImageWide" && i.url) ??
        imgs.find((i) => i.type === "DieselStoreFrontWide" && i.url) ??
        imgs.find((i) => i.type === "Thumbnail" && i.url) ??
        imgs[0];

      const slug =
        el.catalogNs?.mappings?.[0]?.pageSlug ||
        el.offerMappings?.[0]?.pageSlug ||
        el.productSlug?.replace(/\/home$/, "") ||
        el.urlSlug ||
        "";

      items.push({
        id: el.id || slug || el.title,
        title: el.title,
        image: wideImg?.url ?? "",
        description: el.description ?? "",
        isFree: true,
        priceFormatted: "Gratis en Epic",
        initialPriceFormatted: el.price?.totalPrice?.fmtPrice?.originalPrice ?? null,
        discountPercent: 100,
        storeUrl: slug
          ? `https://store.epicgames.com/es-ES/p/${slug}`
          : `https://store.epicgames.com/es-ES/browse?q=${encodeURIComponent(el.title)}`,
      });
    }

    if (items.length > 0) {
      epicFreeCache = { items, expiresAt: Date.now() + 1000 * 60 * 15 };
    }
    return items;
  } catch {
    return [];
  }
}

export async function fetchEpicGameInfo(title: string): Promise<EpicResolvedInfo | null> {
  if (!title) return null;
  const cleanSearch = buildCleanSearchTerm(title) || title;

  // 1. Revisar primero si está gratis esta semana en Epic Games
  const freeList = await fetchEpicFreeGames();
  const freeMatch = freeList.find((item) => titlesMatch(title, item.title));
  if (freeMatch) {
    return {
      title: freeMatch.title,
      isFree: true,
      priceFormatted: "Gratis hoy",
      initialPriceFormatted: freeMatch.initialPriceFormatted,
      discountPercent: 100,
      storeUrl: freeMatch.storeUrl,
    };
  }

  // 2. Consultar catálogo oficial de Epic Games Store vía CheapShark (storeID=25)
  try {
    const res = await fetchWithTimeout(
      `https://www.cheapshark.com/api/1.0/deals?storeID=25&title=${encodeURIComponent(
        cleanSearch
      )}&pageSize=6&exact=0`,
      4000
    );
    if (!res.ok) return null;
    const deals = (await res.json()) as Array<Record<string, string>>;
    if (!Array.isArray(deals) || deals.length === 0) return null;

    const best = deals.find((d) => titlesMatch(title, d.title ?? ""));
    if (!best) return null;

    const sale = Number(best.salePrice ?? 0);
    const normal = Number(best.normalPrice ?? 0);
    const savings = Math.round(Number(best.savings ?? 0));

    return {
      title: best.title || title,
      isFree: sale === 0,
      priceFormatted: sale === 0 ? "Gratis" : `US$${sale.toFixed(2)}`,
      initialPriceFormatted: normal > sale ? `US$${normal.toFixed(2)}` : null,
      discountPercent: savings > 0 ? savings : 0,
      storeUrl: `https://store.epicgames.com/es-ES/browse?q=${encodeURIComponent(best.title || title)}`,
    };
  } catch {
    return null;
  }
}

// =========================================================================
// 5. RESEÑAS COMUNITARIAS EXTERNAS (STEAM Y XBOX)
// =========================================================================
export interface ExternalCommunityReview {
  id: string;
  platform: "steam" | "xbox";
  author: string;
  recommended: boolean | null;
  ratingOutOf5: number | null;
  hoursPlayed: number | null;
  body: string;
  helpfulCount: number;
  createdAt: string;
}

export async function fetchSteamCommunityReviews(
  appId: number
): Promise<ExternalCommunityReview[]> {
  const fetchLang = async (lang: "spanish" | "english") => {
    const res = await fetchWithTimeout(
      `https://store.steampowered.com/appreviews/${appId}?json=1&language=${lang}&filter=summary&num_per_page=4&purchase_type=all`,
      4000
    );
    if (!res.ok) return [];
    const json = await res.json();
    const list = (json?.reviews ?? []) as Array<{
      recommendationid?: string;
      author?: { steamid?: string; playtime_forever?: number };
      review?: string;
      voted_up?: boolean;
      votes_up?: number;
      timestamp_created?: number;
    }>;

    return list
      .filter((r) => r.review && r.review.trim().length >= 12)
      .slice(0, 4)
      .map((r) => ({
        id: `steam-${r.recommendationid ?? Math.random()}`,
        platform: "steam" as const,
        author: r.author?.steamid
          ? `Steam #${String(r.author.steamid).slice(-5)}`
          : "Jugador de Steam",
        recommended: Boolean(r.voted_up),
        ratingOutOf5: null,
        hoursPlayed:
          typeof r.author?.playtime_forever === "number" && r.author.playtime_forever > 0
            ? Math.round((r.author.playtime_forever / 60) * 10) / 10
            : null,
        body: (r.review ?? "")
          .replace(/\[\/?(?:b|i|u|h1|h2|h3|spoiler|quote|code|list|\*|url[^\]]*)\]/gi, "")
          .trim()
          .slice(0, 520),
        helpfulCount: Number(r.votes_up ?? 0),
        createdAt: r.timestamp_created
          ? new Date(r.timestamp_created * 1000).toISOString()
          : new Date().toISOString(),
      }));
  };

  try {
    const spanish = await fetchLang("spanish");
    if (spanish.length > 0) return spanish;
    return await fetchLang("english");
  } catch {
    return [];
  }
}

export async function fetchXboxCommunityReviews(
  productId: string
): Promise<ExternalCommunityReview[]> {
  try {
    const res = await fetchWithTimeout(
      `https://ratings-prod.ak.store.core.microsoft.com/v1.0/products/${productId}/reviews?market=AR&languages=es-AR&$top=4`,
      3500
    );
    if (!res.ok) return [];
    const json = await res.json();
    const list = (json?.Reviews ?? json?.reviews ?? []) as Array<{
      ReviewId?: string;
      UserName?: string;
      Rating?: number;
      ReviewTitle?: string;
      ReviewText?: string;
      HelpfulPositive?: number;
      SubmittedTime?: string;
    }>;

    return list
      .filter((r) => r.ReviewText && r.ReviewText.trim().length >= 8)
      .slice(0, 4)
      .map((r) => ({
        id: `xbox-${r.ReviewId ?? Math.random()}`,
        platform: "xbox" as const,
        author: r.UserName || "Jugador de Xbox",
        recommended: typeof r.Rating === "number" ? r.Rating >= 4 : null,
        ratingOutOf5: typeof r.Rating === "number" ? r.Rating : null,
        hoursPlayed: null,
        body: [r.ReviewTitle, r.ReviewText].filter(Boolean).join(" — ").slice(0, 520),
        helpfulCount: Number(r.HelpfulPositive ?? 0),
        createdAt: r.SubmittedTime || new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

// =========================================================================
// 6. YOUTUBE TRAILER VALIDATION & SEARCH PROVIDER
// =========================================================================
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
    const matches = html.matchAll(
      /"videoRenderer"\s*:\s*\{"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"/g
    );
    for (const m of matches) {
      if (m[1]) return m[1];
    }
    const fallback = html.match(/"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"/);
    return fallback?.[1] ?? null;
  } catch {
    return null;
  }
}

export async function resolveTrailerYoutubeId(
  title: string,
  existingYoutubeId?: string
): Promise<string | null> {
  if (existingYoutubeId && /^[A-Za-z0-9_-]{11}$/.test(existingYoutubeId)) {
    const ok = await checkYouTubeEmbeddable(existingYoutubeId);
    if (ok) return existingYoutubeId;
  }
  return searchYouTubeTrailer(title);
}

// =========================================================================
// 5. RESOLUTOR EN CASCADA DE PORTADA: Steam -> Xbox -> PlayStation
// =========================================================================
export async function resolveExternalCoverChain(
  title: string,
  slugHint?: string,
  explicitSteamAppId?: string
): Promise<{ url: string; source: "steam" | "xbox" | "playstation" } | null> {
  const normalizedSlug = slugHint ? toStoreSlug(slugHint) : toStoreSlug(title);

  // 1. Intentar Steam primero
  const steamAppId = await resolveSteamAppId(title, normalizedSlug, explicitSteamAppId);
  if (steamAppId) {
    return {
      url: getSteamLandscapeCover(steamAppId),
      source: "steam",
    };
  }

  // 2. Si no está en Steam, buscar en Xbox Store
  const xbox = await fetchXboxInfo(title, normalizedSlug);
  const xboxImg = xbox?.landscapeUrl ?? xbox?.posterUrl ?? null;
  if (xboxImg) {
    return { url: xboxImg, source: "xbox" };
  }

  // 3. Si tampoco está en Xbox, buscar en PlayStation Store
  const ps = await fetchPlayStationInfo(title, slugHint);
  const psImg = ps?.landscapeUrl ?? ps?.coverUrl ?? null;
  if (psImg) {
    return { url: psImg, source: "playstation" };
  }

  return null;
}
