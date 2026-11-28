"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Star, Plus, X, Pin, Search, Heart } from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";
import { GameImage } from "@/components/GameImage";
import { StarRatingSelector } from "@/components/RatingStar";

export default function ResenasPage() {
  const {
    games,
    reviews,
    profile,
    isAuthenticated,
    getGameById,
    upsertReview,
    toggleFeaturedReview,
    getReviewLikeCount,
    hasLikedReview,
    toggleReviewLike,
  } = useScrolly();

  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"recent" | "liked" | "highest" | "lowest">("recent");
  const [modalOpen, setModalOpen] = useState(false);

  // Form nueva reseña (arranca sin calificar = 0)
  const [selectedGameId, setSelectedGameId] = useState<number>(games[0]?.id ?? 1);
  const [rating, setRating] = useState<number>(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = reviews.filter((r) => {
      const game = getGameById(r.gameId);
      if (!q) return true;
      return (
        game?.title.toLowerCase().includes(q) ||
        r.authorName.toLowerCase().includes(q) ||
        r.body.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortBy === "liked") {
      sorted.sort((a, b) => getReviewLikeCount(b.id) - getReviewLikeCount(a.id));
    } else if (sortBy === "highest") sorted.sort((a, b) => b.rating - a.rating);
    else if (sortBy === "lowest") sorted.sort((a, b) => a.rating - b.rating);
    else sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return sorted;
  }, [reviews, query, sortBy, getGameById, getReviewLikeCount]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1) {
      setError("Elegí una calificación del 1 al 10 antes de publicar.");
      return;
    }
    if (!body.trim()) return;
    setSaving(true);
    setError("");
    const res = await upsertReview(selectedGameId, rating, title, body);
    setSaving(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setRating(0);
    setTitle("");
    setBody("");
    setModalOpen(false);
  };

  return (
    <div className="max-w-[1120px] mx-auto px-4 sm:px-6 pt-6 sm:pt-12">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 sm:pb-8 border-b border-white/[0.06]">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#7a7a80]">
            Comunidad · Escala 1 al 10 ★
          </p>
          <h1 className="text-2xl font-medium text-white mt-1">
            Reseñas de usuarios{" "}
            <span className="text-sm font-normal text-[#7a7a80] ml-1.5 tabular-nums">
              ({filtered.length})
            </span>
          </h1>
        </div>

        {isAuthenticated ? (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 transition-colors self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Escribir reseña
          </button>
        ) : (
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-white/15 text-xs text-white hover:bg-white hover:text-[#121212] transition-colors self-start sm:self-auto"
          >
            Iniciá sesión para reseñar
          </Link>
        )}
      </div>

      {/* Filtros */}
      <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6e6e73] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar reseñas por juego, autor o texto..."
            className="w-full bg-[#1a1a1a] border border-white/[0.08] rounded-md pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/25"
          />
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "recent" | "liked" | "highest" | "lowest")}
          className="bg-[#1a1a1a] border border-white/[0.08] rounded-md px-3.5 py-2.5 text-xs text-[#e4e4e7] focus:outline-none cursor-pointer"
        >
          <option value="recent" className="bg-[#181818]">Más recientes</option>
          <option value="liked" className="bg-[#181818]">Más likeadas ♥</option>
          <option value="highest" className="bg-[#181818]">Mayor calificación ★</option>
          <option value="lowest" className="bg-[#181818]">Menor calificación ★</option>
        </select>
      </div>

      {/* Feed simétrico */}
      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
        {filtered.map((rev) => {
          const game = getGameById(rev.gameId);
          const isMine = profile?.id === rev.userId;
          const isPinned = Boolean(profile?.featuredReviewIds.includes(rev.id));

          return (
            <article
              key={rev.id}
              className="rounded-xl border border-white/[0.07] bg-[#181818] overflow-hidden flex flex-col justify-between transition-colors hover:border-white/15"
            >
              <div>
                {/* Cabecera con juego 16:9 */}
                {game && (
                  <Link
                    href={`/juego/${game.slug}`}
                    className="group flex items-center gap-3 sm:gap-4 p-3.5 sm:p-4 border-b border-white/[0.06] bg-[#151515]"
                  >
                    <div className="w-20 sm:w-24 aspect-video rounded overflow-hidden bg-[#121212] shrink-0">
                      <GameImage
                        src={game.image}
                        alt={game.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h2 className="text-sm font-medium text-white group-hover:underline underline-offset-4 truncate">
                        {game.title}
                      </h2>
                      <p className="text-[11px] text-[#7a7a80] mt-0.5 truncate">
                        {game.genre.join(" · ")}
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-1 rounded-full bg-black/60 border border-white/10 px-2.5 py-1 text-xs font-semibold text-white tabular-nums shrink-0">
                      <Star className="w-3.5 h-3.5 text-[#f5c518] fill-[#f5c518]" />
                      {rev.rating}
                      <span className="text-[#7a7a80] font-normal">/10</span>
                    </div>
                  </Link>
                )}

                {/* Cuerpo de reseña */}
                <div className="p-5 space-y-2.5">
                  {rev.title && (
                    <h3 className="text-sm font-medium text-[#f2f2f2]">{rev.title}</h3>
                  )}
                  <p className="text-sm text-[#a8a8b0] leading-relaxed whitespace-pre-line">
                    {rev.body}
                  </p>
                </div>
              </div>

              {/* Pie de reseña */}
              <div className="px-5 py-3.5 border-t border-white/[0.05] flex items-center justify-between text-xs text-[#7a7a80]">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/u/${rev.authorUsername}`}
                    className="inline-flex items-center gap-2 hover:text-white transition-colors"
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
                    <span className="text-[#c8c8cc] hover:text-white">{rev.authorName}</span>
                  </Link>
                  <span>·</span>
                  <span>{new Date(rev.createdAt).toLocaleDateString("es-AR")}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleReviewLike(rev.id)}
                    title={hasLikedReview(rev.id) ? "Quitar like" : "Dar like"}
                    className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                      hasLikedReview(rev.id)
                        ? "border-rose-400/40 bg-rose-500/15 text-rose-300"
                        : "border-white/10 text-[#8e8e93] hover:text-white hover:border-white/25"
                    }`}
                  >
                    <Heart
                      className={`w-3 h-3 ${
                        hasLikedReview(rev.id) ? "fill-rose-400 text-rose-400" : ""
                      }`}
                    />
                    <span className="tabular-nums">{getReviewLikeCount(rev.id)}</span>
                  </button>

                  {isMine && (
                    <button
                      type="button"
                      onClick={() => toggleFeaturedReview(rev.id)}
                      className={`inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded transition-colors cursor-pointer ${
                        isPinned
                          ? "text-[#f5c518] bg-[#f5c518]/10"
                          : "text-[#8e8e93] hover:text-white"
                      }`}
                    >
                      <Pin className="w-3 h-3" />
                      {isPinned ? "Fijada en perfil" : "Fijar en perfil"}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Modal nueva reseña */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-white/10 bg-[#181818] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-medium text-white">Nueva reseña</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-[#7a7a80] hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePublish} className="space-y-4">
              <div>
                <label className="block text-xs text-[#a1a1a6] mb-1">Juego</label>
                <select
                  value={selectedGameId}
                  onChange={(e) => setSelectedGameId(Number(e.target.value))}
                  className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2.5 text-sm text-white focus:outline-none focus:border-white/30"
                >
                  {games.map((g) => (
                    <option key={g.id} value={g.id} className="bg-[#181818]">
                      {g.title}
                    </option>
                  ))}
                </select>
              </div>

              <StarRatingSelector value={rating} onChange={setRating} />

              <div>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Título de tu reseña (opcional)"
                  className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-sm text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30"
                />
              </div>

              <div>
                <textarea
                  rows={4}
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Compartí tu opinión con la comunidad..."
                  className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-sm text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30 resize-none"
                />
              </div>

              {error && <p className="text-xs text-red-400">{error}</p>}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs text-[#a1a1a6] hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || rating < 1 || !body.trim()}
                  className="px-5 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 disabled:opacity-40 cursor-pointer"
                >
                  {saving ? "Publicando..." : "Publicar reseña"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
