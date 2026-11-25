"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, ArrowRight, Star } from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";
import { GameCard } from "@/components/GameCard";
import { GameImage } from "@/components/GameImage";
import { GroupPickerModal } from "@/components/GroupPickerModal";
import type { GameWithStats } from "@/types/scrolly";

export default function HomePage() {
  const { games } = useScrolly();
  const [heroIndex, setHeroIndex] = useState(0);
  const [pickerGame, setPickerGame] = useState<GameWithStats | null>(null);

  const heroGames = useMemo(() => {
    const flagged = games.filter((g) => g.isHero);
    return flagged.length > 0 ? flagged : games.slice(0, 5);
  }, [games]);

  const currentHero = heroGames[heroIndex % heroGames.length];

  // Los 6 juegos principales debajo del Hero respetando el orden simétrico del boceto
  const featuredGridGames = useMemo(() => {
    const ordered = games
      .filter((g) => typeof g.homeOrder === "number")
      .sort((a, b) => (a.homeOrder ?? 99) - (b.homeOrder ?? 99));
    return ordered.length >= 6 ? ordered.slice(0, 6) : games.slice(0, 6);
  }, [games]);

  // Segunda sección curada: mejor calificados y populares de la base de datos
  const communityHighlightGames = useMemo(() => {
    const featuredIds = new Set(featuredGridGames.map((g) => g.id));
    return games
      .filter((g) => !featuredIds.has(g.id))
      .sort((a, b) => b.avgRating - a.avgRating || b.reviewCount - a.reviewCount || a.id - b.id)
      .slice(0, 9);
  }, [games, featuredGridGames]);

  const nextHero = () => setHeroIndex((i) => (i + 1) % heroGames.length);
  const prevHero = () => setHeroIndex((i) => (i - 1 + heroGames.length) % heroGames.length);

  return (
    <div className="w-full">
      {/* HERO BANNER PANORÁMICO (idéntico al espíritu cinematográfico del boceto) */}
      {currentHero && (
        <section className="relative w-full h-[56vh] min-h-[380px] max-h-[600px] overflow-hidden bg-[#0e0e0e]">
          <GameImage
            src={currentHero.banner || currentHero.image}
            alt={currentHero.title}
            className="w-full h-full object-cover object-center transition-all duration-700"
          />

          {/* Degradados suaves para integrar el banner con el fondo #141414 */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#141414] via-[#141414]/25 to-black/30" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#141414]/85 via-[#141414]/25 to-transparent" />

          {/* Contenido minimalista del Hero */}
          <div className="absolute inset-0 max-w-[1200px] mx-auto px-6 flex flex-col justify-end pb-12">
            <div className="max-w-xl space-y-3">
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#c8c8cc]">
                {currentHero.avgRating > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/60 backdrop-blur-md border border-white/10 px-2.5 py-0.5 text-[#f2f2f2] font-medium">
                    <Star className="w-3.5 h-3.5 text-[#f5c518] fill-[#f5c518]" />
                    <span className="tabular-nums">{currentHero.avgRating.toFixed(1)}</span>
                    <span className="text-[#8e8e93] font-normal">/ 10</span>
                  </span>
                )}
                {currentHero.genre.slice(0, 3).map((gen) => (
                  <span
                    key={gen}
                    className="rounded-full bg-black/45 backdrop-blur-sm border border-white/10 px-2.5 py-0.5 text-[11px] text-[#d4d4d8]"
                  >
                    {gen}
                  </span>
                ))}
              </div>

              <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-white drop-shadow-sm">
                {currentHero.title}
              </h1>

              {currentHero.description && (
                <p className="text-sm text-[#c8c8ce] line-clamp-2 max-w-lg leading-relaxed">
                  {currentHero.description}
                </p>
              )}

              <div className="flex items-center gap-3 pt-2">
                <Link
                  href={`/juego/${currentHero.slug}`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-white text-[#121212] text-xs font-medium tracking-wide hover:bg-neutral-200 transition-colors"
                >
                  Ver ficha y reseñas
                </Link>
                <button
                  type="button"
                  onClick={() => setPickerGame(currentHero)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-black/55 backdrop-blur-md border border-white/15 text-xs text-[#ededed] hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Guardar en grupo
                </button>
              </div>
            </div>

            {/* Controles discretos del carrusel */}
            {heroGames.length > 1 && (
              <div className="absolute right-6 bottom-12 hidden sm:flex items-center gap-2">
                <div className="flex items-center gap-1.5 mr-2">
                  {heroGames.map((hg, idx) => (
                    <button
                      key={hg.id}
                      type="button"
                      onClick={() => setHeroIndex(idx)}
                      aria-label={`Ver destacado ${hg.title}`}
                      className={`h-1 rounded-full transition-all cursor-pointer ${
                        idx === heroIndex % heroGames.length
                          ? "w-6 bg-white"
                          : "w-2 bg-white/30 hover:bg-white/50"
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={prevHero}
                  aria-label="Anterior"
                  className="w-8 h-8 rounded-full bg-black/50 border border-white/10 text-white/80 hover:text-white hover:border-white/30 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={nextHero}
                  aria-label="Siguiente"
                  className="w-8 h-8 rounded-full bg-black/50 border border-white/10 text-white/80 hover:text-white hover:border-white/30 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* GRILLA PRINCIPAL SIMÉTRICA DE 3 COLUMNAS (respetando el espacio limpio del boceto) */}
      <section className="max-w-[1120px] mx-auto px-6 pt-14 pb-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-12 gap-y-11">
          {featuredGridGames.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
      </section>

      {/* SEGUNDA SECCIÓN: MEJOR CALIFICADOS Y CATÁLOGO */}
      <section className="max-w-[1120px] mx-auto px-6 pt-10 border-t border-white/[0.06]">
        <div className="flex items-end justify-between mb-9">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#7a7a80]">
              Comunidad Scrolly
            </p>
            <h2 className="text-lg font-medium text-[#f2f2f2] mt-1">
              Mejor calificados y populares
            </h2>
          </div>
          <Link
            href="/catalogo"
            className="inline-flex items-center gap-1.5 text-xs text-[#a1a1a6] hover:text-white transition-colors"
          >
            <span>Ver los {games.length} juegos</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-12 gap-y-11">
          {communityHighlightGames.map((game) => (
            <GameCard key={game.id} game={game} showRatingAlways />
          ))}
        </div>
      </section>

      {pickerGame && (
        <GroupPickerModal game={pickerGame} onClose={() => setPickerGame(null)} />
      )}
    </div>
  );
}
