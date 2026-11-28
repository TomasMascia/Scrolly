"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  ArrowRight,
  Star,
  Play,
  X,
  Sparkles,
  MessageSquare,
  Layers,
  Heart,
} from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";
import { GameCard } from "@/components/GameCard";
import { GameImage } from "@/components/GameImage";
import { GroupPickerModal } from "@/components/GroupPickerModal";
import { getYouTubeEmbedUrl } from "@/lib/catalog";
import type { GameWithStats } from "@/types/scrolly";

const CURATED_MOODS = [
  { id: "top", label: "Mejor calificados" },
  { id: "Mundo Abierto", label: "Mundo Abierto" },
  { id: "RPG", label: "RPG" },
  { id: "Survival Horror", label: "Survival Horror" },
  { id: "FPS", label: "FPS" },
  { id: "Indie", label: "Indie" },
  { id: "Estrategia", label: "Estrategia" },
  { id: "Cooperativo", label: "Cooperativo" },
] as const;

const MOST_SEARCHED_SLUGS = [
  "grand-theft-auto-vi",
  "marvel-s-wolverine",
  "elden-ring",
  "red-dead-redemption-2",
  "ghost-of-yotei",
  "the-last-of-us-part-i",
  "cyberpunk-2077",
  "death-stranding-2-on-the-beach",
  "doom-the-dark-ages",
  "tom-clancys-ghost-recon-breakpoint",
];

interface HeroEntry {
  game: GameWithStats;
  badge: string;
}

export default function HomePage() {
  const {
    games,
    reviews,
    groups,
    profile,
    isAuthenticated,
    getGameById,
    getReviewLikeCount,
    hasLikedReview,
    toggleReviewLike,
    isFollowing,
    isFollower,
  } = useScrolly();

  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [selectedMood, setSelectedMood] = useState<string>("top");
  const [pickerGame, setPickerGame] = useState<GameWithStats | null>(null);
  const [trailerGame, setTrailerGame] = useState<GameWithStats | null>(null);

  // Carrusel dinámico: combina los mejor calificados en Scrolly + los más buscados/esperados
  const heroEntries: HeroEntry[] = useMemo(() => {
    const picked: HeroEntry[] = [];
    const usedIds = new Set<number>();

    // 1. Hasta 3 juegos mejor calificados por la comunidad (promedio general)
    const topRated = [...games]
      .filter((g) => g.avgRating > 0 && g.reviewCount > 0)
      .sort((a, b) => b.avgRating - a.avgRating || b.reviewCount - a.reviewCount)
      .slice(0, 3);

    for (const g of topRated) {
      picked.push({ game: g, badge: "Mejor calificado" });
      usedIds.add(g.id);
    }

    // 2. Completar hasta 6 con los títulos más buscados / esperados (GTA VI, Wolverine, etc.)
    const bySlug = new Map(games.map((g) => [g.slug, g]));
    for (const slug of MOST_SEARCHED_SLUGS) {
      if (picked.length >= 6) break;
      const g = bySlug.get(slug);
      if (g && !usedIds.has(g.id)) {
        picked.push({ game: g, badge: "Más buscado" });
        usedIds.add(g.id);
      }
    }

    // 3. Fallback si faltan lugares
    for (const g of games) {
      if (picked.length >= 6) break;
      if (!usedIds.has(g.id)) {
        picked.push({ game: g, badge: "Destacado" });
        usedIds.add(g.id);
      }
    }

    // Intercalar un más buscado al inicio si hay empate o dejar primero el más buscado/top
    return picked;
  }, [games]);

  const activeHeroIdx = heroEntries.length > 0 ? heroIndex % heroEntries.length : 0;
  const currentEntry = heroEntries[activeHeroIdx];
  const currentHero = currentEntry?.game;

  // Auto-rotación serena cada 8 segundos (se pausa al apoyar el cursor o abrir el tráiler)
  useEffect(() => {
    if (heroEntries.length <= 1 || heroPaused || trailerGame) return;
    const timer = setInterval(() => {
      setHeroIndex((i) => (i + 1) % heroEntries.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [heroEntries.length, heroPaused, trailerGame]);

  // Sección principal interactiva por género / mejor puntuados (4x2 simétrica)
  const moodGames = useMemo(() => {
    if (selectedMood === "top") {
      return [...games]
        .sort(
          (a, b) =>
            b.avgRating - a.avgRating ||
            b.reviewCount - a.reviewCount ||
            (a.homeOrder ?? 999) - (b.homeOrder ?? 999) ||
            a.id - b.id
        )
        .slice(0, 8);
    }
    return games
      .filter((g) => g.genre.includes(selectedMood))
      .sort((a, b) => b.avgRating - a.avgRating || b.reviewCount - a.reviewCount || a.id - b.id)
      .slice(0, 8);
  }, [games, selectedMood]);

  // Reseñas principales del Inicio: prioriza las de tus seguidos/seguidores + las más likeadas
  const featuredHomeReviews = useMemo(() => {
    const scored = [...reviews].sort((a, b) => {
      const aCircle = isFollowing(a.userId) || isFollower(a.userId) ? 1 : 0;
      const bCircle = isFollowing(b.userId) || isFollower(b.userId) ? 1 : 0;
      const aLikes = getReviewLikeCount(a.id);
      const bLikes = getReviewLikeCount(b.id);
      // Puntaje combinado: círculo social + cantidad de likes + fecha reciente
      const aScore = aCircle * 5 + aLikes * 2;
      const bScore = bCircle * 5 + bLikes * 2;
      if (bScore !== aScore) return bScore - aScore;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return scored.slice(0, 3);
  }, [reviews, isFollowing, isFollower, getReviewLikeCount]);

  const totalCatalogedByMe = useMemo(() => {
    const set = new Set<number>();
    for (const grp of groups) {
      for (const id of grp.gameIds) set.add(id);
    }
    return set.size;
  }, [groups]);

  const nextHero = () => setHeroIndex((i) => (i + 1) % heroEntries.length);
  const prevHero = () => setHeroIndex((i) => (i - 1 + heroEntries.length) % heroEntries.length);

  const heroTrailerEmbed = getYouTubeEmbedUrl(currentHero?.trailer);
  const modalTrailerEmbed = getYouTubeEmbedUrl(trailerGame?.trailer);

  return (
    <div className="w-full">
      {/* 1. HERO BANNER PANORÁMICO (adaptado a celular + desktop) */}
      {currentHero && (
        <section
          onMouseEnter={() => setHeroPaused(true)}
          onMouseLeave={() => setHeroPaused(false)}
          className="relative w-full h-[60vh] min-h-[430px] sm:h-[76vh] sm:min-h-[540px] max-h-[820px] overflow-hidden bg-[#0e0e0e]"
        >
          {/* Imagen con Ken Burns sutil y encuadre balanceado para evitar recortes arriba/abajo */}
          <div key={currentHero.id} className="absolute inset-0 animate-kenburns">
            <GameImage
              src={currentHero.banner || currentHero.image}
              alt={currentHero.title}
              priority
              className="w-full h-full object-cover object-[50%_25%]"
            />
          </div>

          {/* Capas atmosféricas para fundir el banner con el fondo oscuro #141414 */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#141414] via-[#141414]/35 to-black/25" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#141414]/85 via-[#141414]/30 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#141414] to-transparent" />

          {/* Contenido del Hero */}
          <div className="relative z-10 h-full max-w-[1160px] mx-auto px-4 sm:px-6 flex flex-col justify-end pb-7 sm:pb-14">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-8">
              <div key={`copy-${currentHero.id}`} className="max-w-xl space-y-2.5 sm:space-y-3.5 animate-fade-up">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 px-2.5 py-0.5 text-[10px] uppercase tracking-[0.18em] text-[#e4e4e7]">
                    <Sparkles className="w-2.5 h-2.5 text-[#f5c518]" />
                    {currentEntry.badge}
                  </span>
                  {currentHero.avgRating > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/65 backdrop-blur-md border border-white/10 px-2.5 py-0.5 text-[#f2f2f2] font-medium">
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
                  <p className="text-sm text-[#c8c8d0] line-clamp-2 max-w-lg leading-relaxed">
                    {currentHero.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <Link
                    href={`/juego/${currentHero.slug}`}
                    className="group/cta inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-white text-[#121212] text-xs font-medium tracking-wide hover:bg-neutral-200 transition-colors"
                  >
                    <span>Ver ficha y reseñas</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover/cta:translate-x-0.5" />
                  </Link>

                  {heroTrailerEmbed && (
                    <button
                      type="button"
                      onClick={() => setTrailerGame(currentHero)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-black/55 backdrop-blur-md border border-white/15 text-xs text-[#ededed] hover:bg-white/15 hover:border-white/30 transition-colors cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Tráiler
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setPickerGame(currentHero)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-black/55 backdrop-blur-md border border-white/15 text-xs text-[#ededed] hover:bg-white/15 hover:border-white/30 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Guardar
                  </button>
                </div>
              </div>

              {/* Selector táctil móvil (puntos + flechas) */}
              {heroEntries.length > 1 && (
                <div className="flex sm:hidden items-center justify-between pt-1">
                  <div className="flex items-center gap-1.5">
                    {heroEntries.map(({ game: hg }, idx) => {
                      const isActive = idx === activeHeroIdx;
                      return (
                        <button
                          key={hg.id}
                          type="button"
                          onClick={() => setHeroIndex(idx)}
                          aria-label={`Ver ${hg.title}`}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            isActive ? "w-5 bg-white" : "w-1.5 bg-white/35"
                          }`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={prevHero}
                      aria-label="Anterior"
                      className="w-7 h-7 rounded-full bg-black/60 border border-white/15 text-white/85 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={nextHero}
                      aria-label="Siguiente"
                      className="w-7 h-7 rounded-full bg-black/60 border border-white/15 text-white/85 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Selector táctil de destacados + barra de progreso sutil (Desktop/Tablet) */}
              {heroEntries.length > 1 && (
                <div className="hidden sm:flex flex-col items-end gap-3">
                  {/* Miniaturas discretas 16:9 */}
                  <div className="flex items-center gap-2">
                    {heroEntries.map(({ game: hg }, idx) => {
                      const isActive = idx === activeHeroIdx;
                      return (
                        <button
                          key={hg.id}
                          type="button"
                          onClick={() => setHeroIndex(idx)}
                          title={hg.title}
                          className={`relative w-14 aspect-video rounded overflow-hidden border transition-all duration-300 cursor-pointer ${
                            isActive
                              ? "border-white/80 scale-105 opacity-100 shadow-lg"
                              : "border-white/15 opacity-45 hover:opacity-85"
                          }`}
                        >
                          <GameImage
                            src={hg.image}
                            alt={hg.title}
                            className="w-full h-full object-cover"
                          />
                          {isActive && !heroPaused && !trailerGame && (
                            <span
                              key={`prog-${hg.id}-${activeHeroIdx}`}
                              className="absolute bottom-0 left-0 right-0 h-[2px] bg-white animate-hero-progress"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Flechas discretas */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-[#8e8e93] tabular-nums mr-1.5">
                      {String(activeHeroIdx + 1).padStart(2, "0")} /{" "}
                      {String(heroEntries.length).padStart(2, "0")}
                    </span>
                    <button
                      type="button"
                      onClick={prevHero}
                      aria-label="Anterior"
                      className="w-7 h-7 rounded-full bg-black/55 border border-white/10 text-white/80 hover:text-white hover:border-white/30 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={nextHero}
                      aria-label="Siguiente"
                      className="w-7 h-7 rounded-full bg-black/55 border border-white/10 text-white/80 hover:text-white hover:border-white/30 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* FRANJA SUTIL DE PULSO DE LA PLATAFORMA */}
      <div className="border-y border-white/[0.05] bg-[#161618]/50">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 sm:gap-4 text-[11px] text-[#8e8e93]">
          <div className="flex items-center gap-5">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/80" />
              <strong className="text-[#e4e4e7] font-medium tabular-nums">
                {games.length}
              </strong>{" "}
              juegos catalogados
            </span>
            <span className="hidden sm:inline text-white/10">|</span>
            <span className="hidden sm:inline-flex items-center gap-1.5">
              <MessageSquare className="w-3 h-3 text-[#7a7a80]" />
              <strong className="text-[#e4e4e7] font-medium tabular-nums">
                {reviews.length}
              </strong>{" "}
              reseñas de la comunidad
            </span>
          </div>

          <Link
            href="/catalogo"
            className="inline-flex items-center gap-1 text-[#b4b4ba] hover:text-white transition-colors"
          >
            <span>Explorar catálogo completo</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* 2. EXPLORACIÓN INTERACTIVA POR GÉNERO / MEJOR CALIFICADOS (2 cols móvil, 4 cols desktop) */}
      <section className="max-w-[1240px] mx-auto px-4 sm:px-6 pt-10 pb-12 sm:pt-14 sm:pb-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-5 mb-7 sm:mb-9">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#7a7a80]">
              Descubrir
            </p>
            <h2 className="text-base sm:text-lg font-medium text-[#f2f2f2] mt-1">
              {selectedMood === "top"
                ? "Mejor calificados por la comunidad"
                : `Destacados en ${selectedMood}`}
            </h2>
          </div>

          {/* Pills minimalistas interactivas */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
            {CURATED_MOODS.map((mood) => {
              const active = selectedMood === mood.id;
              return (
                <button
                  key={mood.id}
                  type="button"
                  onClick={() => setSelectedMood(mood.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs transition-all cursor-pointer ${
                    active
                      ? "bg-white text-[#121212] font-medium"
                      : "bg-[#19191b] text-[#9e9ea4] border border-white/[0.06] hover:text-white hover:border-white/20"
                  }`}
                >
                  {mood.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          key={selectedMood}
          className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3.5 gap-y-6 sm:gap-x-7 sm:gap-y-9 animate-fade-up"
        >
          {moodGames.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              showRatingAlways={selectedMood === "top"}
            />
          ))}
        </div>
      </section>

      {/* 3. RESEÑAS DESTACADAS: MÁS LIKEADAS + SEGUIDOS Y SEGUIDORES */}
      {featuredHomeReviews.length > 0 && (
        <section className="max-w-[1240px] mx-auto px-4 sm:px-6 pt-10 pb-12 sm:pt-14 sm:pb-16 border-t border-white/[0.06]">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-7 sm:mb-9">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#7a7a80]">
                Comunidad y tu red
              </p>
              <h2 className="text-lg font-medium text-[#f2f2f2] mt-1">
                Reseñas más likeadas y de tu círculo
              </h2>
            </div>
            <Link
              href="/resenas"
              className="inline-flex items-center gap-1.5 text-xs text-[#a1a1a6] hover:text-white transition-colors"
            >
              <span>Ver todas las reseñas</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {featuredHomeReviews.map((rev) => {
              const game = getGameById(rev.gameId);
              const likeCount = getReviewLikeCount(rev.id);
              const liked = hasLikedReview(rev.id);
              const relationLabel = isFollowing(rev.userId)
                ? "Siguiendo"
                : isFollower(rev.userId)
                ? "Te sigue"
                : null;

              return (
                <article
                  key={rev.id}
                  className="group rounded-xl border border-white/[0.07] bg-[#171719] overflow-hidden flex flex-col justify-between transition-all duration-300 hover:border-white/20 hover:-translate-y-0.5"
                >
                  <div>
                    {game && (
                      <Link
                        href={`/juego/${game.slug}`}
                        className="relative block aspect-[16/8] w-full overflow-hidden bg-[#121212]"
                      >
                        <GameImage
                          src={game.image}
                          alt={game.title}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#171719] via-black/25 to-transparent" />
                        <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-end justify-between gap-2">
                          <h3 className="text-xs font-medium text-white truncate">
                            {game.title}
                          </h3>
                          <span className="inline-flex items-center gap-1 rounded-full bg-black/75 backdrop-blur-md border border-white/10 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums shrink-0">
                            <Star className="w-3 h-3 text-[#f5c518] fill-[#f5c518]" />
                            {rev.rating}
                          </span>
                        </div>
                      </Link>
                    )}

                    <div className="p-4 space-y-1.5">
                      {rev.title && (
                        <p className="text-xs font-medium text-[#ededed] line-clamp-1">
                          {rev.title}
                        </p>
                      )}
                      <p className="text-xs text-[#9e9ea4] leading-relaxed line-clamp-3">
                        &ldquo;{rev.body}&rdquo;
                      </p>
                    </div>
                  </div>

                  <div className="px-4 py-3 border-t border-white/[0.05] flex items-center justify-between gap-2 text-[11px] text-[#7a7a80]">
                    <div className="flex items-center gap-2 min-w-0">
                      <Link
                        href={`/u/${rev.authorUsername}`}
                        className="inline-flex items-center gap-2 hover:text-white transition-colors truncate"
                      >
                        {rev.authorAvatar ? (
                          <img
                            src={rev.authorAvatar}
                            alt={rev.authorName}
                            className="w-5 h-5 rounded-full object-cover"
                          />
                        ) : (
                          <span className="w-5 h-5 rounded-full bg-white/10 text-[10px] text-white flex items-center justify-center uppercase">
                            {rev.authorName.charAt(0)}
                          </span>
                        )}
                        <span className="text-[#c8c8cc] truncate">{rev.authorName}</span>
                      </Link>
                      {relationLabel && (
                        <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] text-[#b4b4ba] shrink-0">
                          {relationLabel}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleReviewLike(rev.id)}
                      title={liked ? "Quitar like" : "Dar like"}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border transition-colors shrink-0 cursor-pointer ${
                        liked
                          ? "border-rose-400/40 bg-rose-500/15 text-rose-300"
                          : "border-white/10 text-[#8e8e93] hover:text-white hover:border-white/25"
                      }`}
                    >
                      <Heart className={`w-3 h-3 ${liked ? "fill-rose-400 text-rose-400" : ""}`} />
                      <span className="tabular-nums">{likeCount}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. TARJETA FINAL PERSONALIZADA / INVITACIÓN MINIMALISTA */}
      <section className="max-w-[1240px] mx-auto px-4 sm:px-6 pt-2 sm:pt-4">
        <div className="rounded-2xl border border-white/[0.08] bg-gradient-to-r from-[#19191c] via-[#17171a] to-[#1a1a1d] px-5 py-6 sm:px-10 sm:py-9 flex flex-col sm:flex-row sm:items-center justify-between gap-5 sm:gap-6">
          {isAuthenticated && profile ? (
            <>
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full border border-white/15 bg-[#232327] overflow-hidden flex items-center justify-center shrink-0">
                  {profile.avatarUrl ? (
                    <img
                      src={profile.avatarUrl}
                      alt={profile.displayName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-base font-medium text-white uppercase">
                      {profile.displayName.charAt(0)}
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-[0.2em] text-[#7a7a80]">
                    Tu espacio en Scrolly
                  </p>
                  <h2 className="text-base font-medium text-white mt-0.5">
                    Hola, {profile.displayName}
                  </h2>
                  <p className="text-xs text-[#9e9ea4] mt-0.5 inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#7a7a80]" />
                    Tenés {totalCatalogedByMe} juegos repartidos en {groups.length} grupos.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 self-start sm:self-auto">
                <Link
                  href="/perfil"
                  className="px-5 py-2.5 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 transition-colors"
                >
                  Abrir mi perfil
                </Link>
                <Link
                  href="/catalogo"
                  className="px-4 py-2.5 rounded-md border border-white/15 text-xs text-[#e4e4e7] hover:bg-white/10 transition-colors"
                >
                  Sumar juegos
                </Link>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1.5 max-w-lg">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#7a7a80]">
                  Tu biblioteca personal
                </p>
                <h2 className="text-lg font-medium text-white">
                  Catalogá tus juegos, armá tus grupos y compartí tus reseñas
                </h2>
                <p className="text-xs text-[#9e9ea4] leading-relaxed">
                  Creá tu perfil con portada alargada, marco de preferidos y grupos a tu medida usando Google o tu Gmail.
                </p>
              </div>

              <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
                <Link
                  href="/login"
                  className="px-5 py-2.5 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 transition-colors"
                >
                  Crear cuenta
                </Link>
                <Link
                  href="/catalogo"
                  className="px-4 py-2.5 rounded-md border border-white/15 text-xs text-[#e4e4e7] hover:bg-white/10 transition-colors"
                >
                  Ver catálogo
                </Link>
              </div>
            </>
          )}
        </div>
      </section>

      {/* MODAL CINEMA DE TRÁILER RÁPIDO DESDE EL HERO */}
      {trailerGame && modalTrailerEmbed && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setTrailerGame(null)}
        >
          <div
            className="w-full max-w-4xl rounded-xl border border-white/10 bg-[#121214] overflow-hidden shadow-2xl animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#7a7a80]">
                  Tráiler oficial
                </p>
                <h3 className="text-sm font-medium text-white">{trailerGame.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setTrailerGame(null)}
                className="p-1.5 rounded-full text-[#8e8e93] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={`${modalTrailerEmbed}?autoplay=1`}
                title={`Tráiler de ${trailerGame.title}`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full"
              />
            </div>
          </div>
        </div>
      )}

      {pickerGame && (
        <GroupPickerModal game={pickerGame} onClose={() => setPickerGame(null)} />
      )}
    </div>
  );
}
