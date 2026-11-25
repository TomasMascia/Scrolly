"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Search,
  Plus,
  X,
  SlidersHorizontal,
  Mail,
  Send,
  Copy,
  Check,
  ShieldCheck,
} from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";
import { getAllGenres } from "@/lib/catalog";
import { GameCard } from "@/components/GameCard";

type SortMode = "featured" | "rating" | "reviews" | "title";

const ADMIN_EMAIL = "tomasgump6@gmail.com";
const PAGE_SIZE = 24;

export default function CatalogoPage() {
  const { games, profile, addGame, notify } = useScrolly();
  const [query, setQuery] = useState("");
  const [selectedGenre, setSelectedGenre] = useState<string>("Todos");
  const [sortBy, setSortBy] = useState<SortMode>("featured");
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  // Modales
  const [showSuggestModal, setShowSuggestModal] = useState(false);
  const [showAdminAddModal, setShowAdminAddModal] = useState(false);

  // Form Sugerencia de juego (envío a tomasgump6@gmail.com)
  const [suggestTitle, setSuggestTitle] = useState("");
  const [suggestPlatform, setSuggestPlatform] = useState("");
  const [suggestNote, setSuggestNote] = useState("");
  const [copiedMsg, setCopiedMsg] = useState(false);

  // Form Admin para agregar juego directo a la base
  const [newTitle, setNewTitle] = useState("");
  const [newGenres, setNewGenres] = useState("");
  const [newImage, setNewImage] = useState("");
  const [newTrailer, setNewTrailer] = useState("");
  const [newPrice, setNewPrice] = useState("0");
  const [newDesc, setNewDesc] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const isAdmin =
    Boolean(profile?.email) &&
    profile!.email!.trim().toLowerCase() === ADMIN_EMAIL;

  const genres = useMemo(() => ["Todos", ...getAllGenres(games)], [games]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = games.filter((g) => {
      const matchesGenre =
        selectedGenre === "Todos" || g.genre.includes(selectedGenre);
      const matchesQuery =
        !q ||
        g.title.toLowerCase().includes(q) ||
        g.genre.some((gen) => gen.toLowerCase().includes(q));
      return matchesGenre && matchesQuery;
    });

    const sorted = [...list];
    if (sortBy === "rating") {
      sorted.sort((a, b) => b.avgRating - a.avgRating || b.reviewCount - a.reviewCount);
    } else if (sortBy === "reviews") {
      sorted.sort((a, b) => b.reviewCount - a.reviewCount || b.avgRating - a.avgRating);
    } else if (sortBy === "title") {
      sorted.sort((a, b) => a.title.localeCompare(b.title, "es"));
    }
    return sorted;
  }, [games, query, selectedGenre, sortBy]);

  // Reiniciar paginación cuando cambian búsqueda, género u orden
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, selectedGenre, sortBy]);

  const visibleGames = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  const hasMore = visibleCount < filtered.length;

  // Armado del correo de sugerencia para tomasgump6@gmail.com
  const emailSubject = `[Scrolly] Sugerencia de juego: ${suggestTitle.trim() || "Nuevo título"}`;
  const emailBody = [
    "¡Hola Tomás!",
    "",
    "Te escribo desde Scrolly para sugerir que agregues este juego al catálogo:",
    "",
    `• Juego: ${suggestTitle.trim() || "(escribir nombre)"}`,
    suggestPlatform.trim() ? `• Plataforma / Género: ${suggestPlatform.trim()}` : null,
    suggestNote.trim() ? `• Comentario / Referencia: ${suggestNote.trim()}` : null,
    profile ? `• Sugerido por: ${profile.displayName} (@${profile.username})` : null,
    "",
    "¡Gracias!",
  ]
    .filter((line) => line !== null)
    .join("\n");

  const gmailComposeUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    ADMIN_EMAIL
  )}&su=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;

  const mailtoUrl = `mailto:${ADMIN_EMAIL}?subject=${encodeURIComponent(
    emailSubject
  )}&body=${encodeURIComponent(emailBody)}`;

  const handleCopySuggestion = async () => {
    try {
      await navigator.clipboard.writeText(
        `Para: ${ADMIN_EMAIL}\nAsunto: ${emailSubject}\n\n${emailBody}`
      );
      setCopiedMsg(true);
      notify("Mensaje copiado con el correo de destino.");
      setTimeout(() => setCopiedMsg(false), 2500);
    } catch {
      notify(`Escribinos a ${ADMIN_EMAIL}`, "info");
    }
  };

  const handleAddGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!newTitle.trim() || !newImage.trim()) {
      setFormError("Completá al menos el título y la URL de imagen 16:9.");
      return;
    }
    setSaving(true);
    const parsedGenres = newGenres
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await addGame({
      title: newTitle,
      genre: parsedGenres.length > 0 ? parsedGenres : ["Acción"],
      price: Number(newPrice) || 0,
      image: newImage,
      trailer: newTrailer,
      description: newDesc,
    });
    setSaving(false);
    if (res.error) {
      setFormError(res.error);
      return;
    }
    setNewTitle("");
    setNewGenres("");
    setNewImage("");
    setNewTrailer("");
    setNewPrice("0");
    setNewDesc("");
    setShowAdminAddModal(false);
  };

  return (
    <div className="max-w-[1120px] mx-auto px-6 pt-12">
      {/* Encabezado limpio */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-white/[0.06]">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#7a7a80]">
            Base de datos Scrolly
          </p>
          <h1 className="text-2xl font-medium text-white mt-1">
            Catálogo completo{" "}
            <span className="text-sm font-normal text-[#7a7a80] ml-1.5 tabular-nums">
              ({filtered.length})
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setSuggestTitle(query.trim());
              setShowSuggestModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-white/15 bg-[#1a1a1a] text-xs font-medium text-[#ededed] hover:bg-white hover:text-[#121212] transition-colors cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            Sugerir un juego
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAdminAddModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Agregar (Admin)
            </button>
          )}
        </div>
      </div>

      {/* Barra de búsqueda y ordenamiento */}
      <div className="mt-6 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6e6e73] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Buscar entre ${games.length} juegos por título o género...`}
            className="w-full bg-[#1a1a1a] border border-white/[0.08] rounded-md pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/25"
          />
        </div>

        <div className="flex items-center gap-2 bg-[#1a1a1a] border border-white/[0.08] rounded-md px-3 py-2">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#7a7a80]" />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMode)}
            className="bg-transparent text-xs text-[#e4e4e7] focus:outline-none cursor-pointer"
          >
            <option value="featured" className="bg-[#181818]">Orden destacado</option>
            <option value="rating" className="bg-[#181818]">Mejor calificación ★</option>
            <option value="reviews" className="bg-[#181818]">Más reseñados</option>
            <option value="title" className="bg-[#181818]">Alfabético (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Pills de géneros */}
      <div className="mt-4 flex items-center gap-1.5 overflow-x-auto pb-2">
        {genres.map((gen) => {
          const active = selectedGenre === gen;
          return (
            <button
              key={gen}
              type="button"
              onClick={() => setSelectedGenre(gen)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs transition-colors cursor-pointer ${
                active
                  ? "bg-white text-[#121212] font-medium"
                  : "bg-[#1a1a1a] text-[#9e9ea4] border border-white/[0.06] hover:text-white hover:border-white/20"
              }`}
            >
              {gen}
            </button>
          );
        })}
      </div>

      {/* Grilla simétrica 3 columnas + paginación */}
      {filtered.length === 0 ? (
        <div className="py-24 text-center space-y-4">
          <p className="text-sm text-[#8e8e93]">
            No encontramos juegos que coincidan con &ldquo;{query || selectedGenre}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setSuggestTitle(query.trim());
              setShowSuggestModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-white/15 text-xs text-white hover:bg-white hover:text-[#121212] transition-colors cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            ¿Falta este juego? Sugerilo por mail
          </button>
        </div>
      ) : (
        <>
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-12 gap-y-11">
            {visibleGames.map((game) => (
              <GameCard key={game.id} game={game} showRatingAlways={sortBy === "rating"} />
            ))}
          </div>

          {/* Paginación limpia */}
          <div className="mt-14 pt-8 border-t border-white/[0.06] flex flex-col items-center gap-4">
            <p className="text-xs text-[#7a7a80] tabular-nums">
              Mostrando {visibleGames.length} de {filtered.length} juegos
            </p>
            {hasMore && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  className="px-6 py-2.5 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 transition-colors cursor-pointer"
                >
                  Cargar {Math.min(PAGE_SIZE, filtered.length - visibleCount)} juegos más
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleCount(filtered.length)}
                  className="px-4 py-2.5 rounded-md border border-white/10 text-xs text-[#a1a1a6] hover:text-white hover:border-white/25 transition-colors cursor-pointer"
                >
                  Ver todos ({filtered.length})
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* MODAL: SUGERIR UN JUEGO POR MAIL (tomasgump6@gmail.com) */}
      {showSuggestModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowSuggestModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-white/10 bg-[#181818] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-[#7a7a80]">
                  Catálogo curado de Scrolly
                </p>
                <h2 className="text-lg font-medium text-white mt-0.5">
                  Sugerir un juego
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSuggestModal(false)}
                className="text-[#7a7a80] hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#a1a1a6] leading-relaxed">
              Para mantener el catálogo ordenado, sin duplicados y con portadas de buena calidad, revisamos cada solicitud antes de subirla. Escribinos el juego que falta y mandanos un mail directo a{" "}
              <span className="text-white font-medium">{ADMIN_EMAIL}</span>.
            </p>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs text-[#a1a1a6] mb-1">
                  ¿Qué juego querés que agreguemos? *
                </label>
                <input
                  type="text"
                  autoFocus
                  value={suggestTitle}
                  onChange={(e) => setSuggestTitle(e.target.value)}
                  placeholder="Ej: Bloodborne, Silent Hill 3, Need for Speed Underground 2..."
                  className="w-full bg-[#121212] border border-white/10 rounded-md px-3.5 py-2.5 text-sm text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30"
                />
              </div>

              <div>
                <label className="block text-xs text-[#a1a1a6] mb-1">
                  Plataforma o género (opcional)
                </label>
                <input
                  type="text"
                  value={suggestPlatform}
                  onChange={(e) => setSuggestPlatform(e.target.value)}
                  placeholder="Ej: PS4 / Action RPG"
                  className="w-full bg-[#121212] border border-white/10 rounded-md px-3.5 py-2 text-sm text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30"
                />
              </div>

              <div>
                <label className="block text-xs text-[#a1a1a6] mb-1">
                  Comentario o link de referencia (opcional)
                </label>
                <textarea
                  rows={2}
                  value={suggestNote}
                  onChange={(e) => setSuggestNote(e.target.value)}
                  placeholder="Cualquier detalle útil para sumarlo..."
                  className="w-full bg-[#121212] border border-white/10 rounded-md px-3.5 py-2 text-sm text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30 resize-none"
                />
              </div>
            </div>

            <div className="pt-2 space-y-2.5">
              <a
                href={gmailComposeUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!suggestTitle.trim()) {
                    e.preventDefault();
                    notify("Escribí el nombre del juego primero.", "info");
                    return;
                  }
                  notify("Abriendo Gmail con tu sugerencia lista para enviar.");
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                Enviar sugerencia por Gmail
              </a>

              <div className="grid grid-cols-2 gap-2">
                <a
                  href={mailtoUrl}
                  onClick={(e) => {
                    if (!suggestTitle.trim()) {
                      e.preventDefault();
                      notify("Escribí el nombre del juego primero.", "info");
                    }
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-md border border-white/10 bg-[#141414] text-xs text-[#d4d4d8] hover:text-white hover:border-white/25 transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  App de correo
                </a>

                <button
                  type="button"
                  onClick={handleCopySuggestion}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-md border border-white/10 bg-[#141414] text-xs text-[#d4d4d8] hover:text-white hover:border-white/25 transition-colors cursor-pointer"
                >
                  {copiedMsg ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiar mensaje
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL SOLO ADMIN (tomasgump6@gmail.com) PARA AGREGAR JUEGO DIRECTO */}
      {isAdmin && showAdminAddModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowAdminAddModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-white/10 bg-[#181818] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-[#7a7a80] inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#f5c518]" />
                  Panel Administrador
                </p>
                <h2 className="text-lg font-medium text-white">Agregar juego oficial</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminAddModal(false)}
                className="text-[#7a7a80] hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddGame} className="space-y-4">
              <div>
                <label className="block text-xs text-[#a1a1a6] mb-1">Título *</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ej: Bloodborne"
                  className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-white/30"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#a1a1a6] mb-1">
                    Géneros (separados por coma)
                  </label>
                  <input
                    type="text"
                    value={newGenres}
                    onChange={(e) => setNewGenres(e.target.value)}
                    placeholder="Action RPG, Souls"
                    className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-white/30"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#a1a1a6] mb-1">
                    Precio ref. (USD)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-white/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#a1a1a6] mb-1">
                  URL de portada panorámica (16:9) *
                </label>
                <input
                  type="url"
                  required
                  value={newImage}
                  onChange={(e) => setNewImage(e.target.value)}
                  placeholder="https://..."
                  className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-white/30"
                />
              </div>

              <div>
                <label className="block text-xs text-[#a1a1a6] mb-1">
                  URL de tráiler (YouTube, opcional)
                </label>
                <input
                  type="url"
                  value={newTrailer}
                  onChange={(e) => setNewTrailer(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-white/30"
                />
              </div>

              <div>
                <label className="block text-xs text-[#a1a1a6] mb-1">
                  Sinopsis breve (opcional)
                </label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Resumen corto del juego..."
                  className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-white/30 resize-none"
                />
              </div>

              {formError && <p className="text-xs text-red-400">{formError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdminAddModal(false)}
                  className="px-4 py-2 rounded-md text-xs text-[#a1a1a6] hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? "Guardando..." : "Guardar en catálogo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
