import { NextResponse } from "next/server";

const FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
};

export interface SteamCatalogItem {
  steamAppId: number;
  title: string;
  image: string;
  banner: string;
  price: number;
  discountPercent: number;
  platforms: string[];
  storeUrl: string;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() ?? "";
  const category = searchParams.get("category") ?? "top_sellers";

  try {
    // Búsqueda en vivo en toda la base de Steam
    if (query.length >= 2) {
      const res = await fetch(
        `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
          query
        )}&l=spanish&cc=US`,
        { headers: FETCH_HEADERS, next: { revalidate: 900 } }
      );
      if (!res.ok) {
        return NextResponse.json({ items: [] });
      }
      const data = await res.json();
      type RawSearchItem = {
        id: number;
        name: string;
        price?: { final?: number; initial?: number };
        platforms?: { windows?: boolean; mac?: boolean; linux?: boolean };
      };
      const items: SteamCatalogItem[] = ((data?.items ?? []) as RawSearchItem[])
        .slice(0, 18)
        .map((it) => {
          const finalCents = it.price?.final ?? 0;
          const initCents = it.price?.initial ?? finalCents;
          const discount =
            initCents > 0 && finalCents < initCents
              ? Math.round(((initCents - finalCents) / initCents) * 100)
              : 0;
          const platforms: string[] = [];
          if (it.platforms?.windows) platforms.push("Windows");
          if (it.platforms?.mac) platforms.push("Mac");
          if (it.platforms?.linux) platforms.push("Linux");

          return {
            steamAppId: it.id,
            title: it.name,
            image: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${it.id}/capsule_616x353.jpg`,
            banner: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${it.id}/library_hero.jpg`,
            price: Math.round(finalCents) / 100,
            discountPercent: discount,
            platforms,
            storeUrl: `https://store.steampowered.com/app/${it.id}/`,
          };
        });

      return NextResponse.json({ items });
    }

    // Listas destacadas en vivo de Steam (Más vendidos, Ofertas, Lanzamientos)
    const res = await fetch(
      "https://store.steampowered.com/api/featuredcategories?l=spanish&cc=US",
      { headers: FETCH_HEADERS, next: { revalidate: 1800 } }
    );
    if (!res.ok) {
      return NextResponse.json({ items: [] });
    }
    const data = await res.json();
    const bucketKey =
      category === "specials"
        ? "specials"
        : category === "new_releases"
        ? "new_releases"
        : "top_sellers";

    type RawFeatItem = {
      id: number;
      type?: number;
      name: string;
      final_price?: number;
      discount_percent?: number;
      header_image?: string;
      large_capsule_image?: string;
      windows_available?: boolean;
      mac_available?: boolean;
      linux_available?: boolean;
    };

    const rawItems = (data?.[bucketKey]?.items ?? []) as RawFeatItem[];
    const seen = new Set<number>();
    const items: SteamCatalogItem[] = [];

    for (const it of rawItems) {
      if (!it.id || seen.has(it.id)) continue;
      if (it.type !== undefined && it.type !== 0) continue;
      if (/^(steam deck|steam machine|steam controller|valve index)/i.test(it.name)) continue;
      seen.add(it.id);
      const platforms: string[] = [];
      if (it.windows_available) platforms.push("Windows");
      if (it.mac_available) platforms.push("Mac");
      if (it.linux_available) platforms.push("Linux");

      items.push({
        steamAppId: it.id,
        title: it.name,
        image:
          it.header_image ||
          it.large_capsule_image ||
          `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${it.id}/header.jpg`,
        banner: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${it.id}/library_hero.jpg`,
        price: typeof it.final_price === "number" ? it.final_price / 100 : 0,
        discountPercent: it.discount_percent ?? 0,
        platforms,
        storeUrl: `https://store.steampowered.com/app/${it.id}/`,
      });
    }

    return NextResponse.json({ items: items.slice(0, 18) });
  } catch (err) {
    return NextResponse.json(
      { items: [], error: err instanceof Error ? err.message : "Error cargando Steam" },
      { status: 500 }
    );
  }
}
