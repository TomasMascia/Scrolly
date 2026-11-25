"use client";

import React, { use, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FolderPlus, Heart, Star, Trash2, Check } from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";
import { getYouTubeEmbedUrl } from "@/lib/catalog";
import { GameImage } from "@/components/GameImage";
import { StarRatingBadge, StarRatingSelector } from "@/components/RatingStar";
import { GroupPickerModal } from "@/components/GroupPickerModal";

export default function JuegoDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const {
    getGameBySlug,
    reviews,
    profile,
    groups,
    isAuthenticated,
    upsertReview,
    deleteReview,
    toggleFeaturedGame,
  } = useScrolly();

  const game = getGameBySlug(slug);
  const [pickerOpen, setPickerOpen] = useState(false);

  const gameReviews = useMemo(
    () => (game ? reviews.filter((r) => r.gameId === game.id) : []),
    [reviews, game]
  );

  const myReview = useMemo(
    () => (profile ? gameReviews.find((r) => r.userId === profile.id) : undefined),
    [gameReviews, profile]
  );

  const [rating, setRating] = useState<number>(myReview?.rating ?? 8);
  const [reviewTitle, setReviewTitle] = useState<string>(myReview?.title ?? "");
  const [reviewBody, setReviewBody] = useState<string>(myReview?.body ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");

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

  const embedUrl = getYouTubeEmbedUrl(game.trailer);
  const isFeaturedInProfile = Boolean(profile?.featuredGameIds.includes(game.id));
  const assignedGroups = groups.filter((g) => g.gameIds.includes(game.id));

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewBody.trim()) return;
    setSubmitting(true);
    setFeedback("");
    const res = await upsertReview(game.id, rating, reviewTitle, reviewBody);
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
      <div className="relative w-full h-[42vh] min-h-[300px] max-h-[460px] overflow-hidden bg-[#0e0e0e]">
        <GameImage
          src={game.banner || game.image}
          alt={game.title}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#141414] via-[#141414]/45 to-black/30" />

        <div className="absolute top-6 left-0 right-0 max-w-[1120px] mx-auto px-6">
          <Link
            href="/catalogo"
            className="inline-flex items-center gap-1.5 text-xs text-[#d4d4d8] bg-black/50 backdrop-blur-md border border-white/10 px-3 py-1.5 rounded-full hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Catálogo
          </Link>
        </div>
      </div>

      {/* Contenido principal en 2 columnas simétricas */}
      <div className="max-w-[1120px] mx-auto px-6 -mt-20 relative z-10 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-12">
        {/* Columna izquierda: Ficha, tráiler y reseñas */}
        <div className="space-y-10">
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
              {game.price === 0 ? (
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 text-white">
                  Free to Play
                </span>
              ) : (
                <span className="text-[11px] text-[#7a7a80] ml-1">
                  Ref. US${game.price.toFixed(2)}
                </span>
              )}
            </div>

            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              {game.title}
            </h1>

            <div className="flex items-center gap-4 pt-1">
              <StarRatingBadge
                rating={game.avgRating}
                count={game.reviewCount}
                size="lg"
                showOutOf
              />
            </div>

            {game.description && (
              <p className="text-sm text-[#b4b4ba] leading-relaxed max-w-2xl">
                {game.description}
              </p>
            )}
          </div>

          {/* Tráiler embebido */}
          {embedUrl && (
            <section className="space-y-3">
              <h2 className="text-xs uppercase tracking-[0.18em] text-[#8e8e93]">
                Tráiler oficial
              </h2>
              <div className="aspect-video w-full overflow-hidden rounded-md border border-white/[0.08] bg-black">
                <iframe
                  src={embedUrl}
                  title={`Tráiler de ${game.title}`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full"
                />
              </div>
            </section>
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
                Todavía no hay reseñas para {game.title}. Sé el primero en calificarlo del 1 al 10.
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
                            <p className="text-[11px] text-[#7a7a80]">
                              @{rev.authorUsername} ·{" "}
                              {new Date(rev.createdAt).toLocaleDateString("es-AR")}
                            </p>
                          </div>
                        </Link>

                        <div className="flex items-center gap-2">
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

                      {rev.title && (
                        <h3 className="text-sm font-medium text-white">{rev.title}</h3>
                      )}
                      <p className="text-sm text-[#b4b4ba] leading-relaxed whitespace-pre-line">
                        {rev.body}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Columna derecha: Acciones (Grupos, Vitrina y Formulario de reseña 1-10) */}
        <aside className="space-y-6">
          {/* Card de Organización */}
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
                onClick={() => toggleFeaturedGame(game.id)}
                className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md border text-xs transition-colors cursor-pointer ${
                  isFeaturedInProfile
                    ? "border-[#f5c518]/40 bg-[#f5c518]/10 text-[#f5c518]"
                    : "border-white/10 bg-[#141414] text-[#d4d4d8] hover:border-white/25 hover:text-white"
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 ${isFeaturedInProfile ? "fill-[#f5c518]" : ""}`}
                />
                {isFeaturedInProfile
                  ? "En mi marco de preferidos"
                  : "Fijar en mi marco de preferidos"}
              </button>
            )}
          </div>

          {/* Card de Reseña (1 al 10 con estrella) */}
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
                  <input
                    type="text"
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    placeholder="Título breve (opcional)"
                    className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-xs text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30"
                  />
                </div>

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
                  disabled={submitting || !reviewBody.trim()}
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
        </aside>
      </div>

      {pickerOpen && (
        <GroupPickerModal game={game} onClose={() => setPickerOpen(false)} />
      )}
    </div>
  );
}
