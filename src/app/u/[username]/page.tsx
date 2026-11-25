"use client";

import React, { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Pin, Sparkles, Star } from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";
import type { PublicProfileBundle } from "@/types/scrolly";
import { GameCard } from "@/components/GameCard";

export default function PublicProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = use(params);
  const { fetchPublicProfile, getGameById, profile: me } = useScrolly();

  const [bundle, setBundle] = useState<PublicProfileBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"vitrina" | "grupos" | "resenas">("vitrina");
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPublicProfile(username).then((res) => {
      if (!active) return;
      setBundle(res);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [username, fetchPublicProfile]);

  const featuredGames = useMemo(
    () =>
      (bundle?.profile.featuredGameIds ?? [])
        .map((id) => getGameById(id))
        .filter((g): g is NonNullable<typeof g> => Boolean(g)),
    [bundle, getGameById]
  );

  const featuredReviews = useMemo(() => {
    if (!bundle) return [];
    const pinned = bundle.reviews.filter((r) =>
      bundle.profile.featuredReviewIds.includes(r.id)
    );
    return pinned.length > 0 ? pinned : bundle.reviews.slice(0, 2);
  }, [bundle]);

  const activeGroup = useMemo(() => {
    if (!bundle || bundle.groups.length === 0) return null;
    return bundle.groups.find((g) => g.id === selectedGroupId) ?? bundle.groups[0];
  }, [bundle, selectedGroupId]);

  if (loading) {
    return (
      <div className="max-w-[1120px] mx-auto px-6 py-24 text-center text-xs text-[#7a7a80]">
        Cargando perfil de @{username}...
      </div>
    );
  }

  if (!bundle) {
    return (
      <div className="max-w-md mx-auto px-6 py-28 text-center space-y-4">
        <h1 className="text-lg font-medium text-white">Perfil no encontrado</h1>
        <p className="text-xs text-[#8e8e93]">
          No encontramos ningún usuario con el nombre @{username}.
        </p>
        <Link
          href="/resenas"
          className="inline-flex items-center gap-1.5 text-xs text-white underline underline-offset-4"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Volver a reseñas
        </Link>
      </div>
    );
  }

  const { profile, groups, reviews } = bundle;
  const isMe = me?.id === profile.id;
  const avgScore =
    reviews.length > 0
      ? Math.round((reviews.reduce((a, b) => a + b.rating, 0) / reviews.length) * 10) / 10
      : 0;

  const activeGroupGames = (activeGroup?.gameIds ?? [])
    .map((id) => getGameById(id))
    .filter((g): g is NonNullable<typeof g> => Boolean(g));

  return (
    <div className="w-full">
      {/* Portada alargada 3:1 */}
      <div className="relative w-full max-w-[1200px] mx-auto sm:px-6 sm:pt-6">
        <div className="relative w-full aspect-[3/1] min-h-[160px] max-h-[300px] sm:rounded-xl overflow-hidden bg-[#1a1a1c] border border-white/[0.07]">
          {profile.bannerUrl ? (
            <img
              src={profile.bannerUrl}
              alt={`Portada de ${profile.displayName}`}
              style={{ objectPosition: `50% ${profile.bannerPosition ?? 50}%` }}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-r from-[#1b1b1f] via-[#24242a] to-[#16161a]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/15" />
        </div>

        <div className="px-6 sm:px-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-14 relative z-10">
            <div className="flex items-end gap-4">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 border-[#141414] bg-[#222225] overflow-hidden flex items-center justify-center shadow-xl">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.displayName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-3xl font-medium text-white uppercase">
                    {profile.displayName.charAt(0)}
                  </span>
                )}
              </div>
              <div className="pb-1">
                <h1 className="text-xl sm:text-2xl font-semibold text-white">
                  {profile.displayName}
                </h1>
                <p className="text-xs text-[#8e8e93]">@{profile.username}</p>
              </div>
            </div>

            {isMe && (
              <Link
                href="/perfil"
                className="inline-flex items-center px-4 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 transition-colors self-start sm:self-auto"
              >
                Editar mi perfil
              </Link>
            )}
          </div>

          {profile.bio && (
            <p className="mt-4 text-sm text-[#b4b4ba] max-w-2xl leading-relaxed">
              {profile.bio}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-6 text-xs text-[#8e8e93]">
            <span>
              <strong className="text-white font-medium">{groups.length}</strong> grupos públicos
            </span>
            <span>
              <strong className="text-white font-medium">{reviews.length}</strong> reseñas
            </span>
            {avgScore > 0 && (
              <span className="inline-flex items-center gap-1">
                <Star className="w-3.5 h-3.5 text-[#f5c518] fill-[#f5c518]" />
                <strong className="text-white font-medium">{avgScore.toFixed(1)}</strong> promedio
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Pestañas */}
      <div className="max-w-[1120px] mx-auto px-6 mt-10">
        <div className="flex items-center gap-8 border-b border-white/[0.07]">
          {(
            [
              { id: "vitrina", label: "Vitrina" },
              { id: "grupos", label: `Grupos (${groups.length})` },
              { id: "resenas", label: `Reseñas (${reviews.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`pb-3.5 text-xs tracking-wide relative transition-colors cursor-pointer ${
                activeTab === t.id
                  ? "text-white font-medium"
                  : "text-[#8e8e93] hover:text-white"
              }`}
            >
              {t.label}
              {activeTab === t.id && (
                <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-white" />
              )}
            </button>
          ))}
        </div>

        {/* Vitrina */}
        {activeTab === "vitrina" && (
          <section className="mt-8 rounded-2xl border border-white/[0.09] bg-gradient-to-b from-[#1a1a1c] to-[#151517] p-6 sm:p-8 space-y-7">
            <div className="flex items-center gap-2.5 border-b border-white/[0.06] pb-4">
              <Sparkles className="w-4 h-4 text-[#f5c518]" />
              <h2 className="text-base font-medium text-white">
                {profile.showcaseTitle || "Preferidos"}
              </h2>
            </div>

            {featuredGames.length === 0 ? (
              <p className="text-xs text-[#7a7a80] py-6 text-center">
                Este usuario todavía no fijó juegos en su vitrina.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-9">
                {featuredGames.map((g) => (
                  <GameCard key={g.id} game={g} showRatingAlways />
                ))}
              </div>
            )}

            {featuredReviews.length > 0 && (
              <div className="pt-6 border-t border-white/[0.06] space-y-4">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#7a7a80] inline-flex items-center gap-1.5">
                  <Pin className="w-3 h-3" />
                  Reseñas destacadas
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {featuredReviews.map((rev) => {
                    const game = getGameById(rev.gameId);
                    return (
                      <div
                        key={rev.id}
                        className="rounded-lg border border-white/[0.07] bg-[#141414] p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          {game && (
                            <Link
                              href={`/juego/${game.slug}`}
                              className="text-xs font-medium text-white hover:underline truncate"
                            >
                              {game.title}
                            </Link>
                          )}
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-white">
                            <Star className="w-3.5 h-3.5 text-[#f5c518] fill-[#f5c518]" />
                            {rev.rating}/10
                          </span>
                        </div>
                        {rev.title && (
                          <p className="text-xs font-medium text-[#d4d4d8]">{rev.title}</p>
                        )}
                        <p className="text-xs text-[#9e9ea4] leading-relaxed">{rev.body}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Grupos públicos */}
        {activeTab === "grupos" && (
          <section className="mt-8 space-y-6">
            {groups.length === 0 ? (
              <p className="py-16 text-center text-xs text-[#7a7a80]">
                Este usuario no tiene grupos públicos todavía.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {groups.map((grp) => (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => setSelectedGroupId(grp.id)}
                      className={`px-4 py-2 rounded-full text-xs transition-colors cursor-pointer ${
                        activeGroup?.id === grp.id
                          ? "bg-white text-[#121212] font-medium"
                          : "bg-[#1a1a1a] text-[#a1a1a6] border border-white/[0.07] hover:text-white"
                      }`}
                    >
                      {grp.name} ({grp.gameIds.length})
                    </button>
                  ))}
                </div>

                {activeGroupGames.length === 0 ? (
                  <p className="py-12 text-center text-xs text-[#7a7a80]">
                    Sin juegos en este grupo.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-10">
                    {activeGroupGames.map((g) => (
                      <GameCard key={g.id} game={g} />
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* Reseñas */}
        {activeTab === "resenas" && (
          <section className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
            {reviews.map((rev) => {
              const game = getGameById(rev.gameId);
              return (
                <div
                  key={rev.id}
                  className="rounded-xl border border-white/[0.07] bg-[#181818] p-5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    {game && (
                      <Link
                        href={`/juego/${game.slug}`}
                        className="text-sm font-medium text-white hover:underline truncate"
                      >
                        {game.title}
                      </Link>
                    )}
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-white">
                      <Star className="w-3.5 h-3.5 text-[#f5c518] fill-[#f5c518]" />
                      {rev.rating}/10
                    </span>
                  </div>
                  {rev.title && (
                    <p className="text-xs font-medium text-[#d4d4d8]">{rev.title}</p>
                  )}
                  <p className="text-xs text-[#a1a1a6] leading-relaxed">{rev.body}</p>
                </div>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}
