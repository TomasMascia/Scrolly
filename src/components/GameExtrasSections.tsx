"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Cpu, ExternalLink, Star, Tag, Users } from "lucide-react";
import { PlatformIcon, type PlatformBrand } from "@/components/PlatformIcon";
import type { Review } from "@/types/scrolly";
import type { PlatformSystemRequirements } from "@/lib/external/providers";

// ============================================================================
// 1. TU CÍRCULO EN ESTE JUEGO (estilo "Amigos que juegan a este juego" de Steam)
// ============================================================================
interface CircleActivityCardProps {
  isAuthenticated: boolean;
  myUserId?: string | null;
  gameReviews: Review[];
  isFollowing: (userId: string) => boolean;
  isFollower: (userId: string) => boolean;
}

export function CircleActivityCard({
  isAuthenticated,
  myUserId,
  gameReviews,
  isFollowing,
  isFollower,
}: CircleActivityCardProps) {
  const circleReviews = useMemo(() => {
    if (!isAuthenticated) return [];
    return gameReviews
      .filter((r) => r.userId !== myUserId && (isFollowing(r.userId) || isFollower(r.userId)))
      .map((r) => {
        const following = isFollowing(r.userId);
        const follower = isFollower(r.userId);
        const relation =
          following && follower ? "Mutuo" : following ? "Seguido" : "Te sigue";
        return { review: r, relation };
      });
  }, [isAuthenticated, myUserId, gameReviews, isFollowing, isFollower]);

  const circleAvg = useMemo(() => {
    if (circleReviews.length === 0) return 0;
    const sum = circleReviews.reduce((acc, item) => acc + item.review.rating, 0);
    return Math.round((sum / circleReviews.length) * 10) / 10;
  }, [circleReviews]);

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#181818] p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] uppercase tracking-[0.18em] text-[#7a7a80] inline-flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-[#8e8e93]" />
          Tu círculo en este juego
        </p>
        {circleReviews.length > 0 && (
          <span className="text-[11px] text-[#8e8e93] tabular-nums">
            {circleReviews.length}
          </span>
        )}
      </div>

      {!isAuthenticated ? (
        <p className="text-xs text-[#7a7a80] leading-relaxed">
          Iniciá sesión para ver quiénes de tus seguidos y seguidores calificaron este juego.
        </p>
      ) : circleReviews.length === 0 ? (
        <p className="text-xs text-[#7a7a80] leading-relaxed">
          Todavía nadie de tus seguidos o seguidores calificó este juego.
        </p>
      ) : (
        <div className="space-y-3.5">
          {/* Promedio del círculo */}
          <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#141416] px-3 py-2 text-xs">
            <span className="text-[#9e9ea4]">
              {circleReviews.length === 1
                ? "1 persona de tu círculo lo calificó"
                : `${circleReviews.length} personas de tu círculo lo calificaron`}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-white tabular-nums shrink-0 ml-2">
              <Star className="w-3 h-3 text-[#f5c518] fill-[#f5c518]" />
              {circleAvg.toFixed(1)}
            </span>
          </div>

          {/* Lista destacada (hasta 5) */}
          <div className="space-y-2.5">
            {circleReviews.slice(0, 5).map(({ review, relation }) => (
              <Link
                key={review.id}
                href={`/u/${review.authorUsername}`}
                className="group flex items-center justify-between gap-2.5 rounded-lg p-1.5 -mx-1.5 hover:bg-white/[0.04] transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {review.authorAvatar ? (
                    <img
                      src={review.authorAvatar}
                      alt={review.authorName}
                      className="w-8 h-8 rounded-md object-cover border border-white/10 shrink-0"
                    />
                  ) : (
                    <span className="w-8 h-8 rounded-md bg-white/10 border border-white/10 text-xs font-medium text-white flex items-center justify-center uppercase shrink-0">
                      {review.authorName.charAt(0)}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#e4e4e7] group-hover:text-white truncate">
                      {review.authorName}
                    </p>
                    <p className="text-[10px] text-[#7a7a80] truncate">{relation}</p>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1 rounded-full bg-[#121214] border border-white/10 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums shrink-0">
                  <Star className="w-2.5 h-2.5 text-[#f5c518] fill-[#f5c518]" />
                  {review.rating}
                </span>
              </Link>
            ))}
          </div>

          {/* Tira de avatares extra si hay más de 5 */}
          {circleReviews.length > 5 && (
            <div className="pt-2 border-t border-white/[0.05] space-y-2">
              <p className="text-[11px] text-[#7a7a80]">
                +{circleReviews.length - 5} más también lo calificaron
              </p>
              <div className="flex flex-wrap gap-1.5">
                {circleReviews.slice(5, 17).map(({ review }) => (
                  <Link
                    key={review.id}
                    href={`/u/${review.authorUsername}`}
                    title={`${review.authorName} · ${review.rating}/10`}
                    className="w-7 h-7 rounded overflow-hidden border border-white/15 hover:border-white/50 transition-colors bg-[#1f1f22] flex items-center justify-center text-[10px] text-white uppercase"
                  >
                    {review.authorAvatar ? (
                      <img
                        src={review.authorAvatar}
                        alt={review.authorName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      review.authorName.charAt(0)
                    )}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. PRECIOS POR TIENDA (Steam en USD + Pesos ARS, Xbox, PlayStation, Epic)
// ============================================================================
export interface StorePriceEntry {
  id: "steam" | "xbox" | "playstation" | "epic";
  name: string;
  isFree: boolean;
  usdFormatted: string | null;
  arsFormatted: string | null;
  initialFormatted: string | null;
  discountPercent: number;
  storeUrl: string | null;
}

interface StorePricesSectionProps {
  entries: StorePriceEntry[];
  usdToArsRate?: number;
}

export function StorePricesSection({ entries, usdToArsRate }: StorePricesSectionProps) {
  if (entries.length === 0) return null;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[11px] uppercase tracking-[0.2em] text-[#8e8e93] inline-flex items-center gap-1.5">
          <Tag className="w-3.5 h-3.5 text-[#7a7a80]" />
          Precios por tienda
        </h2>
        {usdToArsRate && (
          <span className="text-[10px] text-[#6e6e73] tabular-nums">
            Ref. USD oficial ≈ AR$ {Math.round(usdToArsRate).toLocaleString("es-AR")}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
        {entries.map((store) => {
          const primary = store.isFree
            ? "Gratis"
            : store.arsFormatted || store.usdFormatted || "Disponible";
          const secondary = store.isFree
            ? "Free to Play"
            : store.arsFormatted && store.usdFormatted
            ? store.usdFormatted
            : null;

          return (
            <div
              key={store.id}
              className="min-w-0 overflow-hidden rounded-xl border border-white/[0.07] bg-[#171719] px-4 py-3.5 flex items-center justify-between gap-3 hover:border-white/15 transition-colors"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <PlatformIcon brand={store.id} className="w-3.5 h-3.5 text-white" />
                  <span className="text-xs font-medium text-[#e4e4e7] truncate">
                    {store.name}
                  </span>
                  {store.discountPercent > 0 && !store.isFree && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/25 text-[10px] font-semibold text-emerald-300 tabular-nums shrink-0">
                      -{store.discountPercent}%
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <span className="text-sm sm:text-base font-semibold text-white tabular-nums">
                    {primary}
                  </span>
                  {secondary && (
                    <span className="text-xs text-[#9e9ea4] tabular-nums">{secondary}</span>
                  )}
                  {store.initialFormatted && store.discountPercent > 0 && (
                    <span className="text-[11px] text-[#6e6e73] line-through tabular-nums">
                      {store.initialFormatted}
                    </span>
                  )}
                </div>
              </div>

              {store.storeUrl && (
                <a
                  href={store.storeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-white/10 bg-white/[0.04] text-[11px] text-[#d4d4d8] hover:text-white hover:border-white/25 transition-colors shrink-0"
                >
                  <span>Ver</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ============================================================================
// 3. REQUISITOS DEL SISTEMA (estilo Steam: Windows / macOS / SteamOS + Linux)
// ============================================================================
export interface SystemRequirementsData {
  windows?: PlatformSystemRequirements;
  mac?: PlatformSystemRequirements;
  linux?: PlatformSystemRequirements;
}

export function SystemRequirementsSection({
  requirements,
}: {
  requirements?: SystemRequirementsData | null;
}) {
  const tabs = useMemo(() => {
    const list: Array<{
      id: "windows" | "mac" | "linux";
      brand: PlatformBrand;
      label: string;
      data: PlatformSystemRequirements;
    }> = [];
    if (requirements?.windows) {
      list.push({ id: "windows", brand: "windows", label: "Windows", data: requirements.windows });
    }
    if (requirements?.mac) {
      list.push({ id: "mac", brand: "apple", label: "macOS", data: requirements.mac });
    }
    if (requirements?.linux) {
      list.push({ id: "linux", brand: "linux", label: "SteamOS + Linux", data: requirements.linux });
    }
    return list;
  }, [requirements]);

  const [selectedTab, setSelectedTab] = useState<"windows" | "mac" | "linux">("windows");

  if (tabs.length === 0) return null;

  const active = tabs.find((t) => t.id === selectedTab) ?? tabs[0];
  const hasMin = active.data.minimum.length > 0;
  const hasRec = active.data.recommended.length > 0;

  return (
    <section className="space-y-3">
      <h2 className="text-[11px] uppercase tracking-[0.2em] text-[#8e8e93] inline-flex items-center gap-1.5">
        <Cpu className="w-3.5 h-3.5 text-[#7a7a80]" />
        Requisitos del sistema
      </h2>

      <div className="rounded-xl border border-white/[0.07] bg-[#161618] overflow-hidden">
        {/* Pestañas estilo Steam */}
        <div className="flex items-center gap-1 border-b border-white/[0.07] bg-[#131315] px-3 pt-2 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const isCurrent = tab.id === active.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs rounded-t-md transition-colors shrink-0 cursor-pointer ${
                  isCurrent
                    ? "bg-[#161618] text-white font-medium border-t border-x border-white/[0.08] -mb-px"
                    : "text-[#8e8e93] hover:text-white"
                }`}
              >
                <PlatformIcon brand={tab.brand} className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Mínimos y Recomendados */}
        <div
          className={`p-4 sm:p-5 grid grid-cols-1 ${
            hasMin && hasRec ? "md:grid-cols-2" : ""
          } gap-5 sm:gap-6`}
        >
          {hasMin && (
            <div className="space-y-2.5 min-w-0">
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#8e8e93]">
                Mínimo
              </p>
              <ul className="space-y-1.5 text-xs leading-relaxed">
                {active.data.minimum.map((row, idx) => (
                  <li key={idx} className="text-[#c8c8d0] break-words">
                    {row.label && (
                      <span className="text-[#8e8e93] font-medium">{row.label}: </span>
                    )}
                    <span>{row.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {hasRec && (
            <div
              className={`space-y-2.5 min-w-0 ${
                hasMin ? "md:border-l md:border-white/[0.06] md:pl-6" : ""
              }`}
            >
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#8e8e93]">
                Recomendado
              </p>
              <ul className="space-y-1.5 text-xs leading-relaxed">
                {active.data.recommended.map((row, idx) => (
                  <li key={idx} className="text-[#c8c8d0] break-words">
                    {row.label && (
                      <span className="text-[#8e8e93] font-medium">{row.label}: </span>
                    )}
                    <span>{row.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
