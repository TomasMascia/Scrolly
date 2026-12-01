"use client";

import React, { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  FolderPlus,
  Heart,
  Star,
  Trash2,
  Check,
  ExternalLink,
  Calendar,
  Building2,
  Layers,
  Monitor,
  Play,
  Sparkles,
  Tag,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";
import { getYouTubeEmbedUrl } from "@/lib/catalog";
import { extractSteamAppId, extractYouTubeId, formatCompactCount } from "@/lib/gameUtils";
import { getGameSagaInfo, getSimilarGames } from "@/lib/recommendations";
import { GameCard } from "@/components/GameCard";
import { GameImage } from "@/components/GameImage";
import { ReviewLikeButton, ReviewSourceTag } from "@/components/ReviewCard";
import { PlatformIcon, type PlatformBrand } from "@/components/PlatformIcon";
import { ScrollyGameCase, ScrollyGameCaseSkeleton } from "@/components/ScrollyGameCase";
import {
  CircleActivityCard,
  StorePricesSection,
  SystemRequirementsSection,
  type StorePriceEntry,
  type SystemRequirementsData,
} from "@/components/GameExtrasSections";
import { StarRatingBadge, StarRatingSelector } from "@/components/RatingStar";
import { GroupPickerModal } from "@/components/GroupPickerModal";

interface ExternalPlatformInfo {
  usdToArsRate?: number;
  steam: {
    appId: number | null;
    ratingPercent: number | null;
    ratingOutOf10: number | null;
    ratingText: string | null;
    ratingCount: number;
    storeUrl: string | null;
    isFree: boolean;
    priceUsd?: number | null;
    priceFormatted: string | null;
    initialPriceFormatted: string | null;
    priceArs?: number | null;
    priceArsFormatted?: string | null;
    discountPercent: number;
  } | null;
  playstation: {
    ratingOutOf5: number | null;
    ratingOutOf10: number | null;
    ratingCount: number;
    platforms: string[];
    storeUrl: string;
    isFree?: boolean;
    priceUsd?: number | null;
    priceFormatted?: string | null;
    initialPriceFormatted?: string | null;
    priceArs?: number | null;
    priceArsFormatted?: string | null;
    discountPercent?: number;
  } | null;
  xbox: {
    productId: string;
    title: string;
    ratingOutOf5: number | null;
    ratingOutOf10: number | null;
    ratingCount: number;
    storeUrl: string;
    isFree?: boolean;
    priceArs?: number | null;
    priceArsFormatted?: string | null;
    initialPriceArsFormatted?: string | null;
    priceUsd?: number | null;
    priceUsdFormatted?: string | null;
    discountPercent?: number;
  } | null;
  epic?: {
    title: string;
    ratingOutOf5?: number | null;
    isFree: boolean;
    priceUsd?: number | null;
    priceFormatted: string | null;
    initialPriceFormatted: string | null;
    priceArs?: number | null;
    priceArsFormatted?: string | null;
    discountPercent: number;
    storeUrl: string;
  } | null;
  metacritic: {
    score: number;
    url: string | null;
  } | null;
  systemRequirements?: SystemRequirementsData | null;
  externalReviews?: {
    steam: Array<{
      id: string;
      platform: "steam" | "xbox";
      author: string;
      recommended: boolean | null;
      ratingOutOf5: number | null;
      hoursPlayed: number | null;
      body: string;
      helpfulCount: number;
      createdAt: string;
    }>;
    xbox: Array<{
      id: string;
      platform: "steam" | "xbox";
      author: string;
      recommended: boolean | null;
      ratingOutOf5: number | null;
      hoursPlayed: number | null;
      body: string;
      helpfulCount: number;
      createdAt: string;
    }>;
  };
  metadata: {
    developers: string[];
    publishers: string[];
    releaseDate: string | null;
    platforms: string[];
    controllerSupport: string | null;
    shortDescription: string | null;
    coverUrl?: string | null;
    trailerYoutubeId?: string | null;
    trailerVideoUrl?: string | null;
    trailerThumbnail?: string | null;
    screenshots: string[];
  };
}

const EXTERNAL_GAME_CACHE = new Map<string, ExternalPlatformInfo>();

export default function JuegoDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const {
    games,
    getGameBySlug,
    reviews,
    profile,
    groups,
    isAuthenticated,
    upsertReview,
    deleteReview,
    toggleFeaturedGame,
    isFollowing,
    isFollower,
  } = useScrolly();

  const game = getGameBySlug(slug);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [extInfo, setExtInfo] = useState<ExternalPlatformInfo | null>(() =>
    EXTERNAL_GAME_CACHE.get(slug) ?? null
  );
  const [extLoading, setExtLoading] = useState(() => !EXTERNAL_GAME_CACHE.has(slug));
  const [lightboxShot, setLightboxShot] = useState<string | null>(null);
  const [trailerPlaying, setTrailerPlaying] = useState(false);
  const [extReviewTab, setExtReviewTab] = useState<"steam" | "xbox">("steam");
  const [coverIdx, setCoverIdx] = useState(0);
  const [coverExhausted, setCoverExhausted] = useState(false);

  const storePriceEntries = useMemo<StorePriceEntry[]>(() => {
    if (!extInfo) return [];
    const list: StorePriceEntry[] = [];

    if (
      extInfo.steam &&
      (extInfo.steam.isFree || extInfo.steam.priceFormatted || extInfo.steam.priceArsFormatted)
    ) {
      list.push({
        id: "steam",
        name: "Steam",
        isFree: extInfo.steam.isFree,
        usdFormatted: extInfo.steam.priceFormatted,
        arsFormatted: extInfo.steam.priceArsFormatted ?? null,
        initialFormatted: extInfo.steam.initialPriceFormatted,
        discountPercent: extInfo.steam.discountPercent ?? 0,
        storeUrl: extInfo.steam.storeUrl,
      });
    }

    if (
      extInfo.xbox &&
      (extInfo.xbox.isFree || extInfo.xbox.priceArsFormatted)
    ) {
      list.push({
        id: "xbox",
        name: "Xbox Store",
        isFree: Boolean(extInfo.xbox.isFree),
        usdFormatted: extInfo.xbox.priceUsdFormatted ?? null,
        arsFormatted: extInfo.xbox.priceArsFormatted ?? null,
        initialFormatted: extInfo.xbox.initialPriceArsFormatted ?? null,
        discountPercent: extInfo.xbox.discountPercent ?? 0,
        storeUrl: extInfo.xbox.storeUrl,
      });
    }

    if (
      extInfo.playstation &&
      (extInfo.playstation.isFree ||
        extInfo.playstation.priceFormatted ||
        extInfo.playstation.priceArsFormatted)
    ) {
      list.push({
        id: "playstation",
        name: "PlayStation Store",
        isFree: Boolean(extInfo.playstation.isFree),
        usdFormatted: extInfo.playstation.priceFormatted ?? null,
        arsFormatted: extInfo.playstation.priceArsFormatted ?? null,
        initialFormatted: extInfo.playstation.initialPriceFormatted ?? null,
        discountPercent: extInfo.playstation.discountPercent ?? 0,
        storeUrl: extInfo.playstation.storeUrl,
      });
    }

    if (
      extInfo.epic &&
      (extInfo.epic.isFree || extInfo.epic.priceFormatted || extInfo.epic.priceArsFormatted)
    ) {
      list.push({
        id: "epic",
        name: "Epic Games",
        isFree: extInfo.epic.isFree,
        usdFormatted: extInfo.epic.priceFormatted,
        arsFormatted: extInfo.epic.priceArsFormatted ?? null,
        initialFormatted: extInfo.epic.initialPriceFormatted,
        discountPercent: extInfo.epic.discountPercent ?? 0,
        storeUrl: extInfo.epic.storeUrl,
      });
    }

    return list;
  }, [extInfo]);

  // Símbolos monocromáticos blancos de plataformas y launchers disponibles (para el título y ficha técnica)
  const platformBadges = useMemo<
    Array<{ brand: PlatformBrand; label: string; shortLabel: string; url?: string | null }>
  >(() => {
    if (!extInfo) return [];
    const list: Array<{
      brand: PlatformBrand;
      label: string;
      shortLabel: string;
      url?: string | null;
    }> = [];
    const plats = extInfo.metadata?.platforms ?? [];
    const hasWin = plats.some((p) => /windows|pc/i.test(p));
    const hasMac = plats.some((p) => /mac/i.test(p));
    const hasLinux = plats.some((p) => /linux|steamos/i.test(p));
    const psModels = plats.filter((p) => /^PS/i.test(p));

    if (hasWin) list.push({ brand: "windows", label: "Windows (PC)", shortLabel: "Windows" });
    if (hasMac) list.push({ brand: "apple", label: "macOS", shortLabel: "macOS" });
    if (hasLinux) list.push({ brand: "linux", label: "SteamOS / Linux", shortLabel: "Linux" });
    if (extInfo.steam) {
      list.push({
        brand: "steam",
        label: "Steam",
        shortLabel: "Steam",
        url: extInfo.steam.storeUrl,
      });
    }
    if (extInfo.playstation || psModels.length > 0 || plats.some((p) => /playstation/i.test(p))) {
      list.push({
        brand: "playstation",
        label: psModels.length > 0 ? `PlayStation (${psModels.join(" · ")})` : "PlayStation",
        shortLabel: psModels.length > 0 ? psModels.join(" · ") : "PlayStation",
        url: extInfo.playstation?.storeUrl,
      });
    }
    if (extInfo.xbox || plats.some((p) => /xbox/i.test(p))) {
      list.push({
        brand: "xbox",
        label: "Xbox",
        shortLabel: "Xbox",
        url: extInfo.xbox?.storeUrl,
      });
    }
    if (extInfo.epic) {
      list.push({
        brand: "epic",
        label: "Epic Games",
        shortLabel: "Epic Games",
        url: extInfo.epic.storeUrl,
      });
    }
    return list;
  }, [extInfo]);

  // Solo portadas verticales oficiales desde APIs externas (Steam 600x900, Xbox Poster, PlayStation)
  const apiCoverCandidates = useMemo(() => {
    if (!game) return [] as string[];
    const immediateAppId =
      extractSteamAppId(game.image) || extractSteamAppId(game.banner);
    const resolvedAppId =
      immediateAppId || (extInfo?.steam?.appId ? String(extInfo.steam.appId) : "");

    const list: string[] = [];
    if (resolvedAppId) {
      list.push(
        `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${resolvedAppId}/library_600x900_2x.jpg`,
        `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${resolvedAppId}/library_600x900.jpg`
      );
    }
    if (extInfo?.metadata?.coverUrl) {
      list.push(extInfo.metadata.coverUrl);
    }
    return Array.from(new Set(list));
  }, [game, extInfo?.steam?.appId, extInfo?.metadata?.coverUrl]);

  const candidatesKey = apiCoverCandidates.join("|");

  useEffect(() => {
    setCoverIdx(0);
    setCoverExhausted(false);
  }, [slug, candidatesKey]);

  const gameReviews = useMemo(
    () => (game ? reviews.filter((r) => r.gameId === game.id) : []),
    [reviews, game]
  );

  const myReview = useMemo(
    () => (profile ? gameReviews.find((r) => r.userId === profile.id) : undefined),
    [gameReviews, profile]
  );

  const sagaInfo = useMemo(
    () => (game ? getGameSagaInfo(game, games) : null),
    [game, games]
  );

  const similarGames = useMemo(() => {
    if (!game) return [];
    const excludeIds = new Set<number>(sagaInfo?.otherGames.map((g) => g.id) ?? []);
    return getSimilarGames(game, games, excludeIds, 4);
  }, [game, games, sagaInfo]);

  const [rating, setRating] = useState<number>(myReview?.rating ?? 0);
  const [reviewBody, setReviewBody] = useState<string>(myReview?.body ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    setRating(myReview?.rating ?? 0);
    setReviewBody(myReview?.body ?? "");
  }, [myReview?.id, myReview?.rating, myReview?.body]);

  // Consultar calificaciones e info multiplataforma (con caché cliente instantánea)
  useEffect(() => {
    setTrailerPlaying(false);
    if (!game) return;
    const cached = EXTERNAL_GAME_CACHE.get(game.slug);
    if (cached) {
      setExtInfo(cached);
      setExtLoading(false);
      return;
    }

    let active = true;
    setExtInfo(null);
    setExtLoading(true);
    const appId = extractSteamAppId(game.image) || extractSteamAppId(game.banner);
    const existingEmbed = getYouTubeEmbedUrl(game.trailer);
    const existingYtId = extractYouTubeId(existingEmbed);
    const paramsStr = new URLSearchParams({ title: game.title, slug: game.slug });
    if (appId) paramsStr.set("steamAppId", appId);
    if (existingYtId) paramsStr.set("youtubeId", existingYtId);

    fetch(`/api/external-game?${paramsStr.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        if (data && !data.error) {
          const hasUseful = Boolean(
            data.steam ||
              data.playstation ||
              data.xbox ||
              data.metacritic ||
              data.metadata?.coverUrl ||
              data.metadata?.trailerYoutubeId ||
              data.metadata?.trailerVideoUrl
          );
          if (hasUseful) {
            EXTERNAL_GAME_CACHE.set(game.slug, data);
          }
          setExtInfo(data);
        }
        setExtLoading(false);
      })
      .catch(() => {
        if (active) setExtLoading(false);
      });

    return () => {
      active = false;
    };
  }, [game]);

  if (!game) {
    return (
      <div className="max-w-[1120px] mx-auto px-6 py-24 text-center space-y-4">
        <p className="text-sm text-[#a1a1a6]">No encontramos este juego en Scrolly.</p>
        <Link
          href="/catalogo"
          className="inline-flex items-center gap-2 text-xs text-white underline underline-offset-4"
        >
          Volver al catálogo
        </Link>
      </div>
    );
  }

  const rawEmbedUrl = getYouTubeEmbedUrl(game.trailer);
  // Priorizar el YouTube validado/buscado automáticamente por la API; si aún carga, usar el guardado; y si no hay YouTube, video MP4 oficial de Steam
  const resolvedYtId =
    extInfo?.metadata?.trailerYoutubeId ??
    (!extInfo ? extractYouTubeId(rawEmbedUrl) : null);
  const embedUrl = resolvedYtId
    ? `https://www.youtube.com/embed/${resolvedYtId}`
    : null;
  const fallbackSteamVideoUrl = !embedUrl
    ? extInfo?.metadata?.trailerVideoUrl ?? null
    : null;
  const trailerThumbUrl = resolvedYtId
    ? `https://i.ytimg.com/vi/${resolvedYtId}/hqdefault.jpg`
    : extInfo?.metadata?.trailerThumbnail || game.banner || game.image;
  const isFeaturedInProfile = Boolean(profile?.featuredGameIds.includes(game.id));
  const assignedGroups = groups.filter((g) => g.gameIds.includes(game.id));
  const displayDescription = game.description || extInfo?.metadata?.shortDescription || null;
  const activeApiCover = !coverExhausted ? apiCoverCandidates[coverIdx] ?? null : null;
  const showCoverColumn = Boolean(activeApiCover) || (extLoading && !coverExhausted);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1) {
      setFeedback("Elegí una calificación del 1 al 10 antes de publicar.");
      return;
    }
    if (!reviewBody.trim()) return;
    setSubmitting(true);
    setFeedback("");
    const res = await upsertReview(game.id, rating, "", reviewBody);
    setSubmitting(false);
    if (res.error) {
      setFeedback(res.error);
    } else {
      setFeedback("Reseña guardada. El promedio del juego se actualizó.");
    }
  };

  return (
    <div className="w-full">
      {/* Banner panorámico superior */}
      <div className="relative w-full h-[30vh] min-h-[210px] sm:h-[42vh] sm:min-h-[300px] max-h-[460px] overflow-hidden bg-[#0e0e0e]">
        <GameImage
          src={game.banner || game.image}
          alt={game.title}
          fallbackSlug={game.slug}
          priority
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#141414] via-[#141414]/45 to-black/30" />

        <div
          className={`absolute top-4 sm:top-6 left-0 right-0 mx-auto px-4 sm:px-6 ${
            showCoverColumn ? "max-w-[1400px]" : "max-w-[1120px]"
          }`}
        >
          <Link
            href="/catalogo"
            scroll={false}
            className="inline-flex items-center gap-1.5 text-xs text-[#d4d4d8] bg-black/50 backdrop-blur-md border border-white/10 px-3 py-1.5 rounded-full hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Catálogo
          </Link>
        </div>
      </div>

      {/* Contenido principal: Portada API izquierda (si existe) + Ficha central + Acciones derecha */}
      <div
        className={`mx-auto px-4 sm:px-6 -mt-20 sm:-mt-24 relative z-10 grid grid-cols-1 items-start ${
          showCoverColumn
            ? "max-w-[1400px] lg:grid-cols-[248px_minmax(0,1fr)_330px] xl:grid-cols-[276px_minmax(0,1fr)_345px] gap-7 sm:gap-8 xl:gap-10"
            : "max-w-[1120px] lg:grid-cols-[1fr_360px] gap-8 sm:gap-12"
        }`}
      >
        {/* Columna izquierda: Caja física estilo PlayStation con frente y contraportada 3D */}
        {showCoverColumn && (
          <div className="lg:sticky lg:top-24 flex justify-center lg:block">
            {activeApiCover ? (
              <ScrollyGameCase
                src={activeApiCover}
                title={game.title}
                genres={game.genre}
                description={displayDescription}
                banner={game.banner}
                fallbackImage={game.image}
                screenshots={extInfo?.metadata?.screenshots}
                ratings={{
                  scrollyAvg: game.avgRating,
                  scrollyCount: game.reviewCount,
                  playstation: extInfo?.playstation
                    ? {
                        ratingOutOf5: extInfo.playstation.ratingOutOf5,
                        ratingCount: extInfo.playstation.ratingCount,
                      }
                    : null,
                  steam: extInfo?.steam
                    ? {
                        ratingPercent: extInfo.steam.ratingPercent,
                        ratingText: extInfo.steam.ratingText,
                      }
                    : null,
                  xbox: extInfo?.xbox
                    ? {
                        ratingOutOf5: extInfo.xbox.ratingOutOf5,
                        ratingCount: extInfo.xbox.ratingCount,
                      }
                    : null,
                  epic: extInfo?.epic?.ratingOutOf5
                    ? { ratingOutOf5: extInfo.epic.ratingOutOf5 }
                    : null,
                  metacritic: extInfo?.metacritic
                    ? { score: extInfo.metacritic.score }
                    : null,
                }}
                developer={extInfo?.metadata?.developers?.[0] ?? null}
                releaseDate={extInfo?.metadata?.releaseDate ?? null}
                platforms={extInfo?.metadata?.platforms ?? []}
                onError={() => {
                  if (coverIdx < apiCoverCandidates.length - 1) {
                    setCoverIdx((idx) => idx + 1);
                  } else {
                    setCoverExhausted(true);
                  }
                }}
              />
            ) : (
              <ScrollyGameCaseSkeleton />
            )}
          </div>
        )}

        {/* Columna central: Ficha, calificaciones multiplataforma, capturas, tráiler y reseñas */}
        <div className="space-y-9 min-w-0 lg:pt-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {game.genre.map((gen) => (
                <span
                  key={gen}
                  className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#1e1e20] border border-white/10 text-[#c8c8cc]"
                >
                  {gen}
                </span>
              ))}
              {extInfo?.steam?.priceFormatted ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full bg-white/[0.07] text-[#e4e4e7]">
                  <PlatformIcon brand="steam" className="w-3 h-3 text-white" />
                  <span>{extInfo.steam.priceFormatted}</span>
                  {extInfo.steam.discountPercent > 0 && (
                    <span className="text-emerald-400 font-medium">
                      -{extInfo.steam.discountPercent}%
                    </span>
                  )}
                </span>
              ) : game.price === 0 ? (
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 text-white">
                  Free to Play
                </span>
              ) : (
                <span className="text-[11px] text-[#7a7a80] ml-1">
                  Ref. US${game.price.toFixed(2)}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
                {game.title}
              </h1>
              {platformBadges.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {platformBadges.map((p) => {
                    const chipClass =
                      "w-7 h-7 rounded-lg border border-white/10 bg-white/[0.05] text-white/90 hover:text-white hover:border-white/30 hover:bg-white/[0.1] transition-all flex items-center justify-center";
                    return p.url ? (
                      <a
                        key={p.brand}
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={p.label}
                        className={chipClass}
                      >
                        <PlatformIcon brand={p.brand} className="w-3.5 h-3.5" title={p.label} />
                      </a>
                    ) : (
                      <span key={p.brand} title={p.label} className={chipClass}>
                        <PlatformIcon brand={p.brand} className="w-3.5 h-3.5" title={p.label} />
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Calificación principal Scrolly */}
            <div className="flex items-center gap-4 pt-1">
              <StarRatingBadge
                rating={game.avgRating}
                count={game.reviewCount}
                size="lg"
                showOutOf
              />
            </div>

            {displayDescription && (
              <p className="text-sm text-[#b4b4ba] leading-relaxed max-w-2xl">
                {displayDescription}
              </p>
            )}
          </div>

          {/* CALIFICACIONES EN OTRAS PLATAFORMAS (Scrolly + PlayStation + Steam + Xbox + Metacritic) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] uppercase tracking-[0.2em] text-[#8e8e93]">
                Calificaciones por plataforma
              </h2>
              {extLoading && (
                <span className="text-[11px] text-[#6e6e73]">
                  Consultando PlayStation, Steam, Xbox y Epic...
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
              {/* Scrolly (siempre visible) */}
              <div className="min-w-0 overflow-hidden rounded-xl border border-white/15 bg-[#1a1a1d] p-4 flex flex-col justify-between">
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#a1a1a6] truncate">
                  Scrolly
                </p>
                <div className="mt-2 flex items-baseline gap-1 min-w-0">
                  <Star className="w-4 h-4 text-[#f5c518] fill-[#f5c518] self-center mr-0.5 shrink-0" />
                  <span className="text-xl font-semibold text-white tabular-nums truncate">
                    {game.avgRating > 0 ? game.avgRating.toFixed(1) : "—"}
                  </span>
                  {game.avgRating > 0 && (
                    <span className="text-[11px] text-[#7a7a80] shrink-0">/10</span>
                  )}
                </div>
                <p className="text-[11px] text-[#7a7a80] mt-1 truncate">
                  {game.reviewCount} {game.reviewCount === 1 ? "reseña" : "reseñas"}
                </p>
              </div>

              {/* Mientras consulta las APIs, muestra esqueletos discretos */}
              {extLoading && (
                <>
                  <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.06] bg-[#171719] p-4 space-y-2.5">
                    <div className="h-2.5 w-16 rounded bg-white/[0.06] animate-pulse" />
                    <div className="h-6 w-14 rounded bg-white/[0.06] animate-pulse" />
                    <div className="h-2.5 w-20 rounded bg-white/[0.04] animate-pulse" />
                  </div>
                  <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.06] bg-[#171719] p-4 space-y-2.5">
                    <div className="h-2.5 w-14 rounded bg-white/[0.06] animate-pulse" />
                    <div className="h-6 w-16 rounded bg-white/[0.06] animate-pulse" />
                    <div className="h-2.5 w-20 rounded bg-white/[0.04] animate-pulse" />
                  </div>
                </>
              )}

              {/* PlayStation (solo si tiene valoración real /5) */}
              {!extLoading && extInfo?.playstation?.ratingOutOf5 && (
                <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.07] bg-[#171719] p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                    <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#8e8e93] truncate">
                      <PlatformIcon brand="playstation" className="w-3.5 h-3.5 text-white" />
                      <span className="truncate">PlayStation</span>
                    </p>
                    {extInfo.playstation.storeUrl && (
                      <a
                        href={extInfo.playstation.storeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Ver en PlayStation Store"
                        className="text-[#6e6e73] hover:text-white transition-colors shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1 min-w-0">
                    <Star className="w-3.5 h-3.5 text-sky-400 fill-sky-400 self-center mr-0.5 shrink-0" />
                    <span className="text-xl font-semibold text-white tabular-nums truncate">
                      {extInfo.playstation.ratingOutOf5.toFixed(1)}
                    </span>
                    <span className="text-[11px] text-[#7a7a80] shrink-0">/5</span>
                  </div>
                  <p className="text-[11px] text-[#8e8e93] mt-1 truncate">
                    {extInfo.playstation.ratingOutOf10?.toFixed(1)}/10 ·{" "}
                    {formatCompactCount(extInfo.playstation.ratingCount)} votos
                  </p>
                </div>
              )}

              {/* Steam (siempre porcentaje positivo real) */}
              {!extLoading && extInfo?.steam?.ratingPercent && (
                <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.07] bg-[#171719] p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                    <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#8e8e93] truncate">
                      <PlatformIcon brand="steam" className="w-3.5 h-3.5 text-white" />
                      <span className="truncate">Steam</span>
                    </p>
                    {extInfo.steam.storeUrl && (
                      <a
                        href={extInfo.steam.storeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Ver en Steam"
                        className="text-[#6e6e73] hover:text-white transition-colors shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1 min-w-0">
                    <span className="text-xl font-semibold text-white tabular-nums truncate">
                      {extInfo.steam.ratingPercent}%
                    </span>
                    <span className="text-[11px] text-[#7a7a80] shrink-0">pos.</span>
                  </div>
                  <p className="text-[11px] text-[#8e8e93] mt-1 truncate">
                    {extInfo.steam.ratingText ||
                      `${formatCompactCount(extInfo.steam.ratingCount)} reseñas`}
                  </p>
                </div>
              )}

              {/* Xbox (solo si tiene valoración real /5) */}
              {!extLoading && extInfo?.xbox?.ratingOutOf5 && (
                <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.07] bg-[#171719] p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                    <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#8e8e93] truncate">
                      <PlatformIcon brand="xbox" className="w-3.5 h-3.5 text-white" />
                      <span className="truncate">Xbox</span>
                    </p>
                    {extInfo.xbox.storeUrl && (
                      <a
                        href={extInfo.xbox.storeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Ver en Xbox Store"
                        className="text-[#6e6e73] hover:text-white transition-colors shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1 min-w-0">
                    <Star className="w-3.5 h-3.5 text-emerald-400 fill-emerald-400 self-center mr-0.5 shrink-0" />
                    <span className="text-xl font-semibold text-white tabular-nums truncate">
                      {extInfo.xbox.ratingOutOf5.toFixed(1)}
                    </span>
                    <span className="text-[11px] text-[#7a7a80] shrink-0">/5</span>
                  </div>
                  <p className="text-[11px] text-[#8e8e93] mt-1 truncate">
                    {extInfo.xbox.ratingOutOf10?.toFixed(1)}/10 ·{" "}
                    {formatCompactCount(extInfo.xbox.ratingCount)} votos
                  </p>
                </div>
              )}

              {/* Epic Games (solo si tiene valoración real /5 — el precio va en Precios por tienda) */}
              {!extLoading && extInfo?.epic?.ratingOutOf5 && (
                <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.07] bg-[#171719] p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                    <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#8e8e93] truncate">
                      <PlatformIcon brand="epic" className="w-3.5 h-3.5 text-white" />
                      <span className="truncate">Epic Games</span>
                    </p>
                    {extInfo.epic.storeUrl && (
                      <a
                        href={extInfo.epic.storeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Ver en Epic Games Store"
                        className="text-[#6e6e73] hover:text-white transition-colors shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1 min-w-0">
                    <Star className="w-3.5 h-3.5 text-white fill-white self-center mr-0.5 shrink-0" />
                    <span className="text-xl font-semibold text-white tabular-nums truncate">
                      {extInfo.epic.ratingOutOf5.toFixed(1)}
                    </span>
                    <span className="text-[11px] text-[#7a7a80] shrink-0">/5</span>
                  </div>
                  <p className="text-[11px] text-[#8e8e93] mt-1 truncate">Valoración Epic</p>
                </div>
              )}

              {/* Metacritic (solo si tiene puntaje) */}
              {!extLoading && extInfo?.metacritic && (
                <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.07] bg-[#171719] p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                    <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#8e8e93] truncate">
                      <PlatformIcon brand="metacritic" className="w-3.5 h-3.5 text-white" />
                      <span className="truncate">Metacritic</span>
                    </p>
                    {extInfo.metacritic.url && (
                      <a
                        href={extInfo.metacritic.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Ver en Metacritic"
                        className="text-[#6e6e73] hover:text-white transition-colors shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1 min-w-0">
                    <span className="text-xl font-semibold text-white tabular-nums truncate">
                      {extInfo.metacritic.score}
                    </span>
                    <span className="text-[11px] text-[#7a7a80] shrink-0">/100</span>
                  </div>
                  <p className="text-[11px] text-[#8e8e93] mt-1 truncate">Crítica prensa</p>
                </div>
              )}
            </div>

            {/* Ficha técnica editorial rediseñada (Estudio · Lanzamiento · Plataformas con logos blancos) */}
            {extInfo?.metadata &&
              (extInfo.metadata.developers.length > 0 ||
                extInfo.metadata.releaseDate ||
                platformBadges.length > 0) && (
                <div className="relative rounded-2xl border border-white/[0.09] bg-gradient-to-br from-[#1b1b20] via-[#161619] to-[#121215] overflow-hidden shadow-lg">
                  <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                  <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06]">
                    {extInfo.metadata.developers.length > 0 && (
                      <div className="p-4 flex items-start gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-white/[0.05] border border-white/[0.08] flex items-center justify-center shrink-0 mt-0.5">
                          <Building2 className="w-4 h-4 text-white/80" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[10px] uppercase tracking-[0.2em] text-[#7a7a80]">
                            Estudio
                          </p>
                          <p className="text-xs sm:text-[13px] font-medium text-white mt-0.5 truncate">
                            {extInfo.metadata.developers[0]}
                          </p>
                          {extInfo.metadata.publishers[0] &&
                            extInfo.metadata.publishers[0] !== extInfo.metadata.developers[0] && (
                              <p className="text-[10px] text-[#7a7a80] mt-0.5 truncate">
                                Pub. {extInfo.metadata.publishers[0]}
                              </p>
                            )}
                        </div>
                      </div>
                    )}

                    {extInfo.metadata.releaseDate && (
                      <div className="p-4 flex items-start gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-white/[0.05] border border-white/[0.08] flex items-center justify-center shrink-0 mt-0.5">
                          <Calendar className="w-4 h-4 text-white/80" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[10px] uppercase tracking-[0.2em] text-[#7a7a80]">
                            Lanzamiento
                          </p>
                          <p className="text-xs sm:text-[13px] font-medium text-white mt-0.5 truncate">
                            {extInfo.metadata.releaseDate}
                          </p>
                        </div>
                      </div>
                    )}

                    {platformBadges.length > 0 && (
                      <div className="p-4 flex items-start gap-3 min-w-0">
                        <div className="min-w-0 w-full">
                          <p className="text-[10px] uppercase tracking-[0.2em] text-[#7a7a80]">
                            Disponible en
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {platformBadges.map((p) => (
                              <span
                                key={`meta-${p.brand}`}
                                title={p.label}
                                className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.09] bg-white/[0.04] px-2 py-1 text-[11px] text-[#e4e4e7]"
                              >
                                <PlatformIcon brand={p.brand} className="w-3 h-3 text-white" />
                                <span>{p.shortLabel}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
          </section>

          {/* Precios por tienda (ARS + USD) */}
          {!extLoading && (
            <StorePricesSection
              entries={storePriceEntries}
              usdToArsRate={extInfo?.usdToArsRate}
            />
          )}

          {/* Galería de capturas HD desde Steam */}
          {extInfo?.metadata?.screenshots && extInfo.metadata.screenshots.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-[11px] uppercase tracking-[0.2em] text-[#8e8e93]">
                Capturas del juego
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {extInfo.metadata.screenshots.map((shot, i) => (
                  <button
                    key={shot}
                    type="button"
                    onClick={() => setLightboxShot(shot)}
                    className="aspect-video rounded-md overflow-hidden border border-white/[0.07] bg-[#181818] hover:border-white/25 transition-all cursor-pointer"
                  >
                    <img
                      src={shot}
                      alt={`${game.title} captura ${i + 1}`}
                      loading="lazy"
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                    />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Tráiler oficial (YouTube validado / buscado automáticamente o video MP4 de Steam) */}
          {(embedUrl || fallbackSteamVideoUrl) && (
            <section className="space-y-3">
              <h2 className="text-[11px] uppercase tracking-[0.2em] text-[#8e8e93]">
                Tráiler oficial
              </h2>
              <div className="relative aspect-video w-full overflow-hidden rounded-md border border-white/[0.08] bg-black">
                {trailerPlaying ? (
                  embedUrl ? (
                    <iframe
                      src={`${embedUrl}?autoplay=1`}
                      title={`Tráiler de ${game.title}`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="w-full h-full"
                    />
                  ) : (
                    <video
                      src={fallbackSteamVideoUrl ?? undefined}
                      controls
                      autoPlay
                      playsInline
                      className="w-full h-full object-contain bg-black"
                    />
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => setTrailerPlaying(true)}
                    className="group relative w-full h-full cursor-pointer focus:outline-none"
                  >
                    <img
                      src={trailerThumbUrl}
                      alt={`Reproducir tráiler de ${game.title}`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover opacity-80 group-hover:opacity-95 group-hover:scale-[1.02] transition-all duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/25 flex items-center justify-center">
                      <span className="w-16 h-16 rounded-full bg-white/95 text-[#121212] flex items-center justify-center shadow-2xl group-hover:scale-110 transition-transform duration-300">
                        <Play className="w-6 h-6 fill-current ml-0.5" />
                      </span>
                    </div>
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Requisitos del sistema (estilo Steam: Windows / macOS / SteamOS + Linux) */}
          {!extLoading && extInfo?.systemRequirements && (
            <SystemRequirementsSection requirements={extInfo.systemRequirements} />
          )}

          {/* Muro de reseñas de la comunidad */}
          <section className="space-y-5 pt-4 border-t border-white/[0.06]">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-white">
                Reseñas de la comunidad{" "}
                <span className="text-[#7a7a80] font-normal">({gameReviews.length})</span>
              </h2>
            </div>

            {gameReviews.length === 0 ? (
              <div className="rounded-lg border border-white/[0.06] bg-[#181818] p-8 text-center text-sm text-[#7a7a80]">
                Todavía no hay reseñas en Scrolly para {game.title}. Sé el primero en calificarlo del 1 al 10.
              </div>
            ) : (
              <div className="space-y-4">
                {gameReviews.map((rev) => {
                  const isMine = profile?.id === rev.userId;
                  return (
                    <article
                      key={rev.id}
                      className="rounded-lg border border-white/[0.07] bg-[#181818] p-5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <Link
                          href={`/u/${rev.authorUsername}`}
                          className="flex items-center gap-3 group/author"
                        >
                          {rev.authorAvatar ? (
                            <img
                              src={rev.authorAvatar}
                              alt={rev.authorName}
                              className="w-8 h-8 rounded-full object-cover"
                            />
                          ) : (
                            <span className="w-8 h-8 rounded-full bg-white/10 text-xs font-medium text-white flex items-center justify-center uppercase">
                              {rev.authorName.charAt(0)}
                            </span>
                          )}
                          <div>
                            <p className="text-sm font-medium text-[#f2f2f2] group-hover/author:underline">
                              {rev.authorName}
                            </p>
                            <p className="text-[11px] text-[#7a7a80] flex items-center gap-1.5 flex-wrap">
                              <span>
                                @{rev.authorUsername} ·{" "}
                                {new Date(rev.createdAt).toLocaleDateString("es-AR")}
                              </span>
                              <ReviewSourceTag source={rev.source} />
                            </p>
                          </div>
                        </Link>

                        <div className="flex items-center gap-2">
                          <ReviewLikeButton reviewId={rev.id} size="md" />

                          <span className="inline-flex items-center gap-1 rounded-full bg-[#121212] border border-white/10 px-2.5 py-1 text-xs font-semibold text-white tabular-nums">
                            <Star className="w-3.5 h-3.5 text-[#f5c518] fill-[#f5c518]" />
                            {rev.rating}
                            <span className="text-[#7a7a80] font-normal">/10</span>
                          </span>
                          {isMine && (
                            <button
                              type="button"
                              onClick={() => deleteReview(rev.id)}
                              title="Eliminar mi reseña"
                              className="p-1.5 text-[#7a7a80] hover:text-red-400 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-sm text-[#b4b4ba] leading-relaxed whitespace-pre-line">
                        {rev.body}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Reseñas comunitarias externas (Steam y Xbox) */}
          {((extInfo?.externalReviews?.steam?.length ?? 0) > 0 ||
            (extInfo?.externalReviews?.xbox?.length ?? 0) > 0) && (() => {
            const steamRevs = extInfo?.externalReviews?.steam ?? [];
            const xboxRevs = extInfo?.externalReviews?.xbox ?? [];
            const activePlatform =
              extReviewTab === "xbox" && xboxRevs.length > 0
                ? "xbox"
                : steamRevs.length > 0
                ? "steam"
                : "xbox";
            const visibleExtReviews = activePlatform === "steam" ? steamRevs : xboxRevs;

            return (
              <section className="space-y-4 pt-4 border-t border-white/[0.06]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-[#7a7a80]">
                      Opiniones en tiendas externas
                    </p>
                    <h2 className="text-sm font-medium text-white mt-0.5">
                      Reseñas de jugadores en Steam y Xbox
                    </h2>
                  </div>

                  <div className="inline-flex items-center rounded-lg bg-[#18181a] p-0.5 border border-white/[0.07]">
                    {steamRevs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setExtReviewTab("steam")}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] transition-colors cursor-pointer ${
                          activePlatform === "steam"
                            ? "bg-white text-[#121212] font-medium"
                            : "text-[#9e9ea4] hover:text-white"
                        }`}
                      >
                        <PlatformIcon brand="steam" className="w-3 h-3" />
                        <span>Steam ({steamRevs.length})</span>
                      </button>
                    )}
                    {xboxRevs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setExtReviewTab("xbox")}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] transition-colors cursor-pointer ${
                          activePlatform === "xbox"
                            ? "bg-white text-[#121212] font-medium"
                            : "text-[#9e9ea4] hover:text-white"
                        }`}
                      >
                        <PlatformIcon brand="xbox" className="w-3 h-3" />
                        <span>Xbox ({xboxRevs.length})</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {visibleExtReviews.map((er) => (
                    <article
                      key={er.id}
                      className="rounded-lg border border-white/[0.06] bg-[#161618] p-4 space-y-2.5 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-[#c8c8cc] font-medium truncate">
                            {er.author}
                          </span>
                          {er.ratingOutOf5 !== null ? (
                            <span className="inline-flex items-center gap-1 text-emerald-300 font-medium shrink-0">
                              <Star className="w-3 h-3 fill-emerald-400 text-emerald-400" />
                              {er.ratingOutOf5}/5
                            </span>
                          ) : er.recommended !== null ? (
                            <span
                              className={`inline-flex items-center gap-1 font-medium shrink-0 ${
                                er.recommended ? "text-emerald-300" : "text-rose-300"
                              }`}
                            >
                              {er.recommended ? (
                                <ThumbsUp className="w-3 h-3" />
                              ) : (
                                <ThumbsDown className="w-3 h-3" />
                              )}
                              {er.recommended ? "Recomendado" : "No recomendado"}
                            </span>
                          ) : null}
                        </div>

                        <p className="text-xs text-[#a8a8b0] leading-relaxed line-clamp-5 whitespace-pre-line">
                          {er.body}
                        </p>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-[#6e6e73] pt-1 border-t border-white/[0.04]">
                        <span>
                          {er.hoursPlayed ? `${er.hoursPlayed} h jugadas` : er.platform === "xbox" ? "Xbox Store" : "Steam"}
                        </span>
                        <span>{new Date(er.createdAt).toLocaleDateString("es-AR")}</span>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );
          })()}
        </div>

        {/* Columna derecha: Acciones (Grupos, Vitrina y Formulario de reseña 1-10) */}
        <aside className="space-y-6">
          <div className="rounded-xl border border-white/[0.08] bg-[#181818] p-5 space-y-3">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#7a7a80]">
              Organizar en mi perfil
            </p>

            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              <FolderPlus className="w-4 h-4" />
              {assignedGroups.length > 0
                ? `En ${assignedGroups.length} ${assignedGroups.length === 1 ? "grupo" : "grupos"}`
                : "Agregar a un grupo"}
            </button>

            {assignedGroups.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {assignedGroups.map((g) => (
                  <span
                    key={g.id}
                    className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-white/[0.07] text-[#e4e4e7]"
                  >
                    <Check className="w-3 h-3" />
                    {g.name}
                  </span>
                ))}
              </div>
            )}

            {isAuthenticated && (
              <button
                type="button"
                disabled={!isFeaturedInProfile && !myReview}
                onClick={() => toggleFeaturedGame(game.id)}
                title={
                  !isFeaturedInProfile && !myReview
                    ? "Primero publicá una reseña de este juego para sumarlo a tu vitrina"
                    : undefined
                }
                className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md border text-xs transition-colors ${
                  isFeaturedInProfile
                    ? "border-[#f5c518]/40 bg-[#f5c518]/10 text-[#f5c518] cursor-pointer"
                    : !myReview
                    ? "border-white/[0.06] bg-[#141414] text-[#6e6e73] cursor-not-allowed"
                    : "border-white/10 bg-[#141414] text-[#d4d4d8] hover:border-white/25 hover:text-white cursor-pointer"
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 ${isFeaturedInProfile ? "fill-[#f5c518]" : ""}`}
                />
                {isFeaturedInProfile
                  ? "En mi marco de preferidos"
                  : myReview
                  ? "Fijar en mi marco de preferidos"
                  : "Reseñá este juego para fijarlo"}
              </button>
            )}
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#181818] p-5 space-y-4">
            <h2 className="text-sm font-medium text-white">
              {myReview ? "Editar tu reseña" : "Escribir reseña"}
            </h2>

            {!isAuthenticated ? (
              <div className="space-y-3">
                <p className="text-xs text-[#8e8e93] leading-relaxed">
                  Iniciá sesión con Google o Gmail para puntuar este juego del 1 al 10 y sumar tu reseña al promedio.
                </p>
                <Link
                  href="/login"
                  className="block text-center py-2.5 rounded-md border border-white/15 text-xs text-white hover:bg-white hover:text-[#121212] transition-colors"
                >
                  Iniciar sesión
                </Link>
              </div>
            ) : (
              <form onSubmit={handleReviewSubmit} className="space-y-4">
                <StarRatingSelector value={rating} onChange={setRating} />

                <div>
                  <textarea
                    rows={4}
                    required
                    value={reviewBody}
                    onChange={(e) => setReviewBody(e.target.value)}
                    placeholder="Contá qué te pareció la jugabilidad, historia, dirección artística..."
                    className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-xs text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30 resize-none"
                  />
                </div>

                {feedback && <p className="text-xs text-[#c8c8cc]">{feedback}</p>}

                <button
                  type="submit"
                  disabled={submitting || rating < 1 || !reviewBody.trim()}
                  className="w-full py-2.5 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {submitting
                    ? "Publicando..."
                    : myReview
                    ? "Actualizar reseña"
                    : "Publicar reseña"}
                </button>
              </form>
            )}
          </div>

          {/* Interacción con seguidos y seguidores que calificaron este juego (estilo Steam) */}
          <CircleActivityCard
            isAuthenticated={isAuthenticated}
            myUserId={profile?.id}
            gameReviews={gameReviews}
            isFollowing={isFollowing}
            isFollower={isFollower}
          />
        </aside>
      </div>

      {/* SECCIONES DE DESCUBRIMIENTO: SAGA + JUEGOS DEL MISMO ESTILO */}
      {(sagaInfo || similarGames.length > 0) && (
        <div
          className={`mx-auto px-4 sm:px-6 mt-12 sm:mt-16 space-y-12 sm:space-y-14 ${
            showCoverColumn ? "max-w-[1400px]" : "max-w-[1120px]"
          }`}
        >
          {/* Parte de una saga (ej. The Last of Us Part I -> recomienda Part II) */}
          {sagaInfo && (
            <section
              id="saga-section"
              className="pt-8 sm:pt-10 border-t border-white/[0.06] space-y-5 sm:space-y-6 scroll-mt-24"
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] text-[#f5c518]/90">
                    <Layers className="w-3.5 h-3.5" />
                    Parte de una saga · {sagaInfo.totalInCatalog} entregas
                  </p>
                  <h2 className="text-base sm:text-lg font-medium text-white mt-1">
                    Más de la saga {sagaInfo.name}
                  </h2>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3.5 gap-y-6 sm:gap-x-7 sm:gap-y-9">
                {sagaInfo.otherGames.map((sagaGame) => (
                  <GameCard key={sagaGame.id} game={sagaGame} showRatingAlways />
                ))}
              </div>
            </section>
          )}

          {/* Recomendaciones del mismo estilo */}
          {similarGames.length > 0 && (
            <section className="pt-8 sm:pt-10 border-t border-white/[0.06] space-y-5 sm:space-y-6">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] text-[#7a7a80]">
                  <Sparkles className="w-3.5 h-3.5 text-[#a1a1a6]" />
                  Juegos del mismo estilo
                </p>
                <h2 className="text-base sm:text-lg font-medium text-white mt-1">
                  Si te gustó {game.title}, también te pueden interesar
                </h2>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3.5 gap-y-6 sm:gap-x-7 sm:gap-y-9">
                {similarGames.map((simGame) => (
                  <GameCard key={simGame.id} game={simGame} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Lightbox de captura HD */}
      {lightboxShot && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setLightboxShot(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxShot(null)}
            className="absolute top-5 right-5 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxShot}
            alt={game.title}
            className="max-w-5xl max-h-[85vh] rounded-lg border border-white/10 shadow-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {pickerOpen && (
        <GroupPickerModal game={game} onClose={() => setPickerOpen(false)} />
      )}
    </div>
  );
}
