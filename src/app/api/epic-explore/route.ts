import { NextResponse } from "next/server";
import {
  type EpicCatalogItem,
  fetchEpicFreeGames,
  fetchWithTimeout,
} from "@/lib/external/providers";

export type { EpicCatalogItem };

const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600",
};

/**
 * Endpoint en vivo para explorar juegos de Epic Games Store:
 * - category=free_games -> Juegos gratis oficiales de la semana en Epic
 * - category=deals      -> Ofertas destacadas en Epic Games Store (CheapShark storeID=25)
 * - q=...               -> Búsqueda en vivo dentro de Epic Games Store
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const category = searchParams.get("category")?.trim() ?? "free_games";

  try {
    if (!q && category === "free_games") {
      const items = await fetchEpicFreeGames();
      return NextResponse.json({ items }, { headers: CACHE_HEADERS });
    }

    const params = new URLSearchParams({
      storeID: "25", // Epic Games Store en CheapShark
      pageSize: "24",
      sortBy: q ? "Title" : "Savings",
    });
    if (q) {
      params.set("title", q);
    } else {
      params.set("onSale", "1");
    }

    const res = await fetchWithTimeout(
      `https://www.cheapshark.com/api/1.0/deals?${params.toString()}`,
      4500
    );
    if (!res.ok) {
      return NextResponse.json({ items: [] }, { headers: { "Cache-Control": "no-store" } });
    }

    const deals = (await res.json()) as Array<Record<string, string>>;
    const seen = new Set<string>();
    const items: EpicCatalogItem[] = [];

    for (const d of deals) {
      const title = d.title?.trim();
      if (!title) continue;
      const key = title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const sale = Number(d.salePrice ?? 0);
      const normal = Number(d.normalPrice ?? 0);
      const discount = Math.round(Number(d.savings ?? 0));

      items.push({
        id: d.dealID || d.gameID || key,
        title,
        image: d.thumb || "",
        description:
          discount > 0
            ? `Oferta en Epic Games Store (-${discount}%).`
            : "Disponible en Epic Games Store.",
        isFree: sale === 0,
        priceFormatted: sale === 0 ? "Gratis" : `US$${sale.toFixed(2)}`,
        initialPriceFormatted: normal > sale ? `US$${normal.toFixed(2)}` : null,
        discountPercent: discount > 0 ? discount : 0,
        storeUrl: `https://store.epicgames.com/es-ES/browse?q=${encodeURIComponent(title)}`,
      });
    }

    return NextResponse.json({ items }, { headers: CACHE_HEADERS });
  } catch {
    return NextResponse.json({ items: [] }, { status: 500 });
  }
}
