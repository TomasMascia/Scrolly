"use client";

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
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
  ExternalLink,
  Database,
  Globe,
} from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";
import { getAllGenres, slugify } from "@/lib/catalog";
import { ADMIN_EMAIL, CATALOG_PAGE_SIZE } from "@/lib/config";
import { GameCard } from "@/components/GameCard";
import { GameImage } from "@/components/GameImage";
import { PlatformIcon } from "@/components/PlatformIcon";
import type { SteamCatalogItem } from "@/app/api/steam-explore/route";
import type { EpicCatalogItem } from "@/app/api/epic-explore/route";

type SortMode = "featured" | "rating" | "reviews" | "title";
type CatalogSource = "scrolly" | "steam" | "epic";
type SteamCategory = "top_sellers" | "specials" | "new_releases";
type EpicCategory = "free_games" | "deals";

const PAGE_SIZE = CATALOG_PAGE_SIZE;
const CATALOG_STATE_KEY = "scrolly_catalogo_state_v1";

interface SavedCatalogState {
  source: CatalogSource;
  query: string;
  selectedGenre: string;
  sortBy: SortMode;
  visibleCount: number;
  steamQuery: string;
  steamCategory: SteamCategory;
  scrollY: number;
}

// Caché en memoria del módulo para restauración sincrónica sin parpadeo al volver al catálogo
let memoryCatalogState: SavedCatalogState | null = null;

function readSavedCatalogState(): SavedCatalogState | null {
  if (memoryCatalogState) return memoryCatalogState;
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(CATALOG_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedCatalogState>;
    memoryCatalogState = {
      source:
        parsed.source === "steam"
          ? "steam"
          : parsed.source === "epic"
          ? "epic"
          : "scrolly",
      query: typeof parsed.query === "string" ? parsed.query : "",
      selectedGenre: typeof parsed.selectedGenre === "string" ? parsed.selectedGenre : "Todos",
      sortBy:
        parsed.sortBy === "rating" ||
        parsed.sortBy === "reviews" ||
        parsed.sortBy === "title"
          ? parsed.sortBy
          : "featured",
      visibleCount:
        typeof parsed.visibleCount === "number" && parsed.visibleCount >= PAGE_SIZE
          ? parsed.visibleCount
          : PAGE_SIZE,
      steamQuery: typeof parsed.steamQuery === "string" ? parsed.steamQuery : "",
      steamCategory:
        parsed.steamCategory === "specials" || parsed.steamCategory === "new_releases"
          ? parsed.steamCategory
          : "top_sellers",
      scrollY: typeof parsed.scrollY === "number" && parsed.scrollY >= 0 ? parsed.scrollY : 0,
    };
    return memoryCatalogState;
  } catch {
    return null;
  }
}

function writeSavedCatalogState(next: SavedCatalogState) {
  memoryCatalogState = next;
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(CATALOG_STATE_KEY, JSON.stringify(next));
  } catch {
    // Ignorar cuota llena
  }
}

export default function CatalogoPage() {
  const { games, profile, addGame, notify } = useScrolly();

  const initialSaved = useMemo(() => readSavedCatalogState(), []);

  // Fuente activa: Scrolly es SIEMPRE la base principal (default)
  const [source, setSource] = useState<CatalogSource>(() => initialSaved?.source ?? "scrolly");

  // Estado Catálogo Scrolly (Main) restaurado exactamente donde estaba el usuario
  const [query, setQuery] = useState(() => initialSaved?.query ?? "");
  const [selectedGenre, setSelectedGenre] = useState<string>(
    () => initialSaved?.selectedGenre ?? "Todos"
  );
  const [sortBy, setSortBy] = useState<SortMode>(() => initialSaved?.sortBy ?? "featured");
  const [visibleCount, setVisibleCount] = useState<number>(
    () => initialSaved?.visibleCount ?? PAGE_SIZE
  );

  // Estado Base de Steam (Secundaria en vivo)
  const [steamQuery, setSteamQuery] = useState(() => initialSaved?.steamQuery ?? "");
  const [steamCategory, setSteamCategory] = useState<SteamCategory>(
    () => initialSaved?.steamCategory ?? "top_sellers"
  );
  const [steamItems, setSteamItems] = useState<SteamCatalogItem[]>([]);
  const [steamLoading, setSteamLoading] = useState(false);
  const [importingId, setImportingId] = useState<number | string | null>(null);

  // Estado Base de Epic Games (Secundaria en vivo)
  const [epicQuery, setEpicQuery] = useState("");
  const [epicCategory, setEpicCategory] = useState<EpicCategory>("free_games");
  const [epicItems, setEpicItems] = useState<EpicCatalogItem[]>([]);
  const [epicLoading, setEpicLoading] = useState(false);

  const prevFilterKeyRef = useRef(`${query}||${selectedGenre}||${sortBy}`);
  const isRestoringScrollRef = useRef(false);
  const latestScrollYRef = useRef<number>(initialSaved?.scrollY ?? 0);
  const latestStateRef = useRef<SavedCatalogState>({
    source,
    query,
    selectedGenre,
    sortBy,
    visibleCount,
    steamQuery,
    steamCategory,
    scrollY: initialSaved?.scrollY ?? 0,
  });

  const captureCurrentScroll = () => {
    if (isRestoringScrollRef.current || typeof window === "undefined") return;
    const y = window.scrollY;
    latestScrollYRef.current = y;
    latestStateRef.current = { ...latestStateRef.current, scrollY: y };
    writeSavedCatalogState(latestStateRef.current);
  };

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

  // Mapa rápido para saber si un juego de Steam ya está en la base MAIN de Scrolly
  const scrollyBySlug = useMemo(() => {
    const map = new Map<string, (typeof games)[number]>();
    for (const g of games) map.set(g.slug, g);
    return map;
  }, [games]);

  const deferredQuery = useDeferredValue(query);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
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
  }, [games, deferredQuery, selectedGenre, sortBy]);

  // Solo resetear tandas cuando cambian realmente los filtros (inmune a React StrictMode)
  useEffect(() => {
    const nextKey = `${query}||${selectedGenre}||${sortBy}`;
    if (prevFilterKeyRef.current === nextKey) return;
    prevFilterKeyRef.current = nextKey;
    setVisibleCount(PAGE_SIZE);
  }, [query, selectedGenre, sortBy]);

  // Mantener guardado en tiempo real filtros, búsqueda y tandas cargadas
  useEffect(() => {
    latestStateRef.current = {
      source,
      query,
      selectedGenre,
      sortBy,
      visibleCount,
      steamQuery,
      steamCategory,
      scrollY: latestScrollYRef.current,
    };
    writeSavedCatalogState(latestStateRef.current);
  }, [source, query, selectedGenre, sortBy, visibleCount, steamQuery, steamCategory]);

  // Restaurar posición de scroll exacta al volver desde un juego y registrar scroll sin sobrescribir con 0
  useEffect(() => {
    const saved = readSavedCatalogState();
    const targetY = saved?.scrollY ?? 0;
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    let rafId = 0;

    const finishRestore = () => {
      isRestoringScrollRef.current = false;
      for (const t of timers) clearTimeout(t);
      timers.length = 0;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    if (targetY > 0) {
      isRestoringScrollRef.current = true;
      latestScrollYRef.current = targetY;

      const applyScroll = () => {
        if (!isRestoringScrollRef.current) return;
        window.scrollTo({ top: targetY, behavior: "instant" as ScrollBehavior });
      };

      // Aplicar tras el render y re-aplicar brevemente por si el layout/imágenes se asientan
      rafId = requestAnimationFrame(() => {
        applyScroll();
        timers.push(setTimeout(applyScroll, 50));
        timers.push(setTimeout(applyScroll, 150));
        timers.push(
          setTimeout(() => {
            applyScroll();
            isRestoringScrollRef.current = false;
          }, 300)
        );
      });
    }

    // Si el usuario scrollea manualmente, soltar la restauración al instante
    const onUserScrollIntent = () => {
      if (isRestoringScrollRef.current) finishRestore();
    };

    let scrollRaf = 0;
    const handleScroll = () => {
      if (isRestoringScrollRef.current) return;
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = 0;
        if (isRestoringScrollRef.current) return;
        const y = window.scrollY;
        latestScrollYRef.current = y;
        latestStateRef.current = { ...latestStateRef.current, scrollY: y };
        writeSavedCatalogState(latestStateRef.current);
      });
    };

    window.addEventListener("wheel", onUserScrollIntent, { passive: true });
    window.addEventListener("touchstart", onUserScrollIntent, { passive: true });
    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      finishRestore();
      if (scrollRaf) cancelAnimationFrame(scrollRaf);
      window.removeEventListener("wheel", onUserScrollIntent);
      window.removeEventListener("touchstart", onUserScrollIntent);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  // Consultar base de Steam en vivo solo cuando el usuario abre la pestaña Steam
  useEffect(() => {
    if (source !== "steam") return;
    let active = true;
    setSteamLoading(true);
    const delay = steamQuery.trim() ? 350 : 0;

    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (steamQuery.trim().length >= 2) {
        params.set("q", steamQuery.trim());
      } else {
        params.set("category", steamCategory);
      }

      fetch(`/api/steam-explore?${params.toString()}`)
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((data) => {
          if (!active) return;
          setSteamItems(data.items ?? []);
          setSteamLoading(false);
        })
        .catch(() => {
          if (active) setSteamLoading(false);
        });
    }, delay);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [source, steamCategory, steamQuery]);

  // Consultar Epic Games Store en vivo solo cuando el usuario abre la pestaña Epic Games
  useEffect(() => {
    if (source !== "epic") return;
    let active = true;
    setEpicLoading(true);
    const delay = epicQuery.trim() ? 350 : 0;

    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (epicQuery.trim().length >= 2) {
        params.set("q", epicQuery.trim());
      } else {
        params.set("category", epicCategory);
      }

      fetch(`/api/epic-explore?${params.toString()}`)
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((data) => {
          if (!active) return;
          setEpicItems(data.items ?? []);
          setEpicLoading(false);
        })
        .catch(() => {
          if (active) setEpicLoading(false);
        });
    }, delay);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [source, epicCategory, epicQuery]);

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

  // Importación 1-clic desde Steam hacia la base MAIN de Scrolly (solo Admin)
  const handleAdminImportFromEpic = async (item: EpicCatalogItem) => {
    if (!isAdmin) return;
    setImportingId(item.id);
    const numericPrice = item.isFree
      ? 0
      : Number(item.priceFormatted.replace(/[^0-9.]/g, "")) || 0;
    const res = await addGame({
      title: item.title,
      genre: ["Acción", "Aventura"],
      price: numericPrice,
      image: item.image,
      banner: item.image,
      description: item.description || undefined,
    });
    setImportingId(null);
    if (res.error) notify(res.error, "error");
  };

  const handleAdminImportFromSteam = async (item: SteamCatalogItem) => {
    setImportingId(item.steamAppId);
    let description = "";
    try {
      const r = await fetch(
        `/api/external-game?title=${encodeURIComponent(item.title)}&steamAppId=${item.steamAppId}`
      );
      if (r.ok) {
        const ext = await r.json();
        description = ext?.metadata?.shortDescription ?? "";
      }
    } catch {
      // continuar sin descripción
    }

    const res = await addGame({
      title: item.title,
      genre: ["Acción", "Aventura"],
      price: item.price,
      image: item.image,
      banner: item.banner,
      description,
    });
    setImportingId(null);
    if (res.error) {
      notify(res.error, "error");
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
    <div
      onPointerDownCapture={captureCurrentScroll}
      className="max-w-[1240px] mx-auto px-4 sm:px-6 pt-6 sm:pt-12"
    >
      {/* Encabezado limpio */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.06]">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#7a7a80]">
            {source === "scrolly"
              ? "Base principal · Scrolly"
              : source === "steam"
              ? "Catálogo externo en vivo · Steam API"
              : "Catálogo externo en vivo · Epic Games Store"}
          </p>
          <h1 className="text-2xl font-medium text-white mt-1">
            {source === "scrolly" ? (
              <>
                Catálogo completo{" "}
                <span className="text-sm font-normal text-[#7a7a80] ml-1.5 tabular-nums">
                  ({filtered.length})
                </span>
              </>
            ) : source === "steam" ? (
              "Explorar base de Steam"
            ) : (
              "Explorar Epic Games"
            )}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setSuggestTitle(source === "scrolly" ? query.trim() : steamQuery.trim());
              setSuggestPlatform("");
              setSuggestNote("");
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

      {/* Selector de fuente: Scrolly (MAIN) vs Base de Steam (Secundaria en vivo) */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-lg bg-[#18181a] p-1 border border-white/[0.07]">
          <button
            type="button"
            onClick={() => setSource("scrolly")}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
              source === "scrolly"
                ? "bg-white text-[#121212] font-medium"
                : "text-[#a1a1a6] hover:text-white"
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Scrolly · Principal ({games.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSource("steam")}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
              source === "steam"
                ? "bg-white text-[#121212] font-medium"
                : "text-[#a1a1a6] hover:text-white"
            }`}
          >
            <PlatformIcon brand="steam" className="w-3.5 h-3.5" />
            <span>Steam</span>
          </button>
          <button
            type="button"
            onClick={() => setSource("epic")}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
              source === "epic"
                ? "bg-white text-[#121212] font-medium"
                : "text-[#a1a1a6] hover:text-white"
            }`}
          >
            <PlatformIcon brand="epic" className="w-3.5 h-3.5" />
            <span>Epic Games</span>
          </button>
        </div>

        {source !== "scrolly" && (
          <p className="text-[11px] text-[#7a7a80]">
            Catálogo en tiempo real de {source === "steam" ? "Steam" : "Epic Games Store"} · Tu base principal sigue siendo Scrolly.
          </p>
        )}
      </div>

      {/* ================================================================= */}
      {/* VISTA 1: CATÁLOGO PRINCIPAL DE SCROLLY                            */}
      {/* ================================================================= */}
      {source === "scrolly" && (
        <>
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
          <div className="mt-4 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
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
                No encontramos juegos en Scrolly que coincidan con &ldquo;{query || selectedGenre}&rdquo;.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSteamQuery(query.trim());
                    setSource("steam");
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 transition-colors cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  Buscar en Steam
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSuggestTitle(query.trim());
                    setShowSuggestModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-white/15 text-xs text-white hover:bg-white hover:text-[#121212] transition-colors cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Sugerir por mail
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-6 sm:mt-10 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3.5 gap-y-6 sm:gap-x-7 sm:gap-y-9">
                {visibleGames.map((game) => (
                  <GameCard key={game.id} game={game} showRatingAlways={sortBy === "rating"} />
                ))}
              </div>

              <div className="mt-14 pt-8 border-t border-white/[0.06] flex flex-col items-center gap-4">
                <p className="text-xs text-[#7a7a80] tabular-nums">
                  Mostrando {visibleGames.length} de {filtered.length} juegos
                </p>
                {hasMore && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                    className="px-6 py-2.5 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 transition-colors cursor-pointer"
                  >
                    Cargar {Math.min(PAGE_SIZE, filtered.length - visibleCount)} juegos más
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* VISTA 2: EXPLORADOR SECUNDARIO EN VIVO DE LA BASE DE STEAM        */}
      {/* ================================================================= */}
      {source === "steam" && (
        <div className="mt-6 space-y-6">
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6e6e73] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={steamQuery}
                onChange={(e) => setSteamQuery(e.target.value)}
                placeholder="Buscar cualquier juego en toda la base de Steam..."
                className="w-full bg-[#1a1a1a] border border-white/[0.08] rounded-md pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/25"
              />
            </div>

            {!steamQuery.trim() && (
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: "top_sellers", label: "Más vendidos" },
                    { id: "specials", label: "Ofertas" },
                    { id: "new_releases", label: "Lanzamientos" },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSteamCategory(cat.id)}
                    className={`px-3.5 py-2 rounded-md text-xs transition-colors cursor-pointer ${
                      steamCategory === cat.id
                        ? "bg-white text-[#121212] font-medium"
                        : "bg-[#1a1a1a] border border-white/[0.08] text-[#a1a1a6] hover:text-white"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {steamLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-7 gap-y-9 pt-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="space-y-3">
                  <div className="aspect-video rounded-md bg-white/[0.05] animate-pulse" />
                  <div className="h-3.5 w-2/3 mx-auto rounded bg-white/[0.05] animate-pulse" />
                </div>
              ))}
            </div>
          ) : steamItems.length === 0 ? (
            <div className="py-20 text-center text-sm text-[#7a7a80]">
              No encontramos resultados en Steam para tu búsqueda.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-7 gap-y-9 pt-2">
              {steamItems.map((item) => {
                const existingScrolly = scrollyBySlug.get(slugify(item.title));
                return (
                  <article key={item.steamAppId} className="group flex flex-col">
                    <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[6px] bg-[#1c1c1e] ring-1 ring-white/[0.07] transition-all duration-300 group-hover:ring-white/25">
                      <GameImage
                        src={item.image}
                        alt={item.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20" />

                      {/* Badge estado Scrolly / Oferta */}
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        {existingScrolly ? (
                          <span className="px-2 py-0.5 rounded-full bg-white text-[#121212] text-[10px] font-medium">
                            En Scrolly
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-black/75 border border-white/15 text-[#d4d4d8] text-[10px]">
                            Steam
                          </span>
                        )}
                        {item.discountPercent > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-medium">
                            -{item.discountPercent}%
                          </span>
                        )}
                      </div>

                      {/* Precio Steam */}
                      <span className="absolute bottom-2.5 left-2.5 text-[11px] font-medium text-white bg-black/70 px-2 py-0.5 rounded">
                        {item.price === 0 ? "Gratis" : `US$${item.price.toFixed(2)}`}
                      </span>

                      <a
                        href={item.storeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Abrir en Steam"
                        className="absolute bottom-2.5 right-2.5 p-1.5 rounded-full bg-black/75 border border-white/15 text-[#d4d4d8] hover:text-white hover:border-white/35 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>

                    <div className="mt-3 text-center space-y-2">
                      <h3 className="text-[13px] text-[#e4e4e7] line-clamp-1 px-2">
                        {item.title}
                      </h3>

                      <div className="flex items-center justify-center gap-2">
                        {existingScrolly ? (
                          <Link
                            href={`/juego/${existingScrolly.slug}`}
                            className="text-[11px] px-3 py-1 rounded-full border border-white/15 text-white hover:bg-white hover:text-[#121212] transition-colors"
                          >
                            Ver ficha en Scrolly
                          </Link>
                        ) : isAdmin ? (
                          <button
                            type="button"
                            disabled={importingId === item.steamAppId}
                            onClick={() => handleAdminImportFromSteam(item)}
                            className="inline-flex items-center gap-1 text-[11px] px-3 py-1 rounded-full bg-white text-[#121212] font-medium hover:bg-neutral-200 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            {importingId === item.steamAppId
                              ? "Importando..."
                              : "Sumar a mi base"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setSuggestTitle(item.title);
                              setSuggestPlatform("PC / Steam");
                              setSuggestNote(item.storeUrl);
                              setShowSuggestModal(true);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] px-3 py-1 rounded-full border border-white/15 text-[#c8c8cc] hover:text-white hover:border-white/35 transition-colors cursor-pointer"
                          >
                            <Mail className="w-3 h-3" />
                            Sugerir a Scrolly
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* VISTA 3: EXPLORADOR EN VIVO DE EPIC GAMES STORE                   */}
      {/* ================================================================= */}
      {source === "epic" && (
        <div className="mt-6 space-y-6">
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6e6e73] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={epicQuery}
                onChange={(e) => setEpicQuery(e.target.value)}
                placeholder="Buscar juegos en Epic Games Store..."
                className="w-full bg-[#1a1a1a] border border-white/[0.08] rounded-md pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/25"
              />
            </div>

            {!epicQuery.trim() && (
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: "free_games", label: "Gratis esta semana" },
                    { id: "deals", label: "Ofertas Epic" },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setEpicCategory(cat.id)}
                    className={`px-3.5 py-2 rounded-md text-xs transition-colors cursor-pointer ${
                      epicCategory === cat.id
                        ? "bg-white text-[#121212] font-medium"
                        : "bg-[#1a1a1a] border border-white/[0.08] text-[#a1a1a6] hover:text-white"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {epicLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3.5 gap-y-6 sm:gap-x-7 sm:gap-y-9 pt-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="space-y-3">
                  <div className="aspect-video rounded-md bg-white/[0.05] animate-pulse" />
                  <div className="h-3.5 w-2/3 mx-auto rounded bg-white/[0.05] animate-pulse" />
                </div>
              ))}
            </div>
          ) : epicItems.length === 0 ? (
            <div className="py-20 text-center text-sm text-[#7a7a80]">
              No encontramos resultados en Epic Games Store para tu búsqueda.
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3.5 gap-y-6 sm:gap-x-7 sm:gap-y-9 pt-2">
              {epicItems.map((item) => {
                const existingScrolly = scrollyBySlug.get(slugify(item.title));
                return (
                  <article key={item.id} className="group flex flex-col">
                    <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[6px] bg-[#1c1c1e] ring-1 ring-white/[0.07] transition-all duration-300 group-hover:ring-white/25">
                      <GameImage
                        src={item.image}
                        alt={item.title}
                        fallbackSlug={slugify(item.title)}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20" />

                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        {existingScrolly ? (
                          <span className="px-2 py-0.5 rounded-full bg-white text-[#121212] text-[10px] font-medium">
                            En Scrolly
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-black/75 border border-white/15 text-[#d4d4d8] text-[10px]">
                            Epic Games
                          </span>
                        )}
                        {item.discountPercent > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-medium">
                            {item.isFree ? "GRATIS" : `-${item.discountPercent}%`}
                          </span>
                        )}
                      </div>

                      <span className="absolute bottom-2.5 left-2.5 text-[11px] font-medium text-white bg-black/70 px-2 py-0.5 rounded">
                        {item.priceFormatted}
                      </span>

                      <a
                        href={item.storeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Abrir en Epic Games Store"
                        className="absolute bottom-2.5 right-2.5 p-1.5 rounded-full bg-black/75 border border-white/15 text-[#d4d4d8] hover:text-white hover:border-white/35 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>

                    <div className="mt-3 text-center space-y-2">
                      <h3 className="text-[13px] text-[#e4e4e7] line-clamp-1 px-2">
                        {item.title}
                      </h3>

                      <div className="flex items-center justify-center gap-2">
                        {existingScrolly ? (
                          <Link
                            href={`/juego/${existingScrolly.slug}`}
                            className="text-[11px] px-3 py-1 rounded-full border border-white/15 text-white hover:bg-white hover:text-[#121212] transition-colors"
                          >
                            Ver ficha en Scrolly
                          </Link>
                        ) : isAdmin ? (
                          <button
                            type="button"
                            disabled={importingId === item.id}
                            onClick={() => handleAdminImportFromEpic(item)}
                            className="inline-flex items-center gap-1 text-[11px] px-3 py-1 rounded-full bg-white text-[#121212] font-medium hover:bg-neutral-200 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            {importingId === item.id ? "Importando..." : "Sumar a mi base"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setSuggestTitle(item.title);
                              setSuggestPlatform("PC / Epic Games");
                              setSuggestNote(item.storeUrl);
                              setShowSuggestModal(true);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] px-3 py-1 rounded-full border border-white/15 text-[#c8c8cc] hover:text-white hover:border-white/35 transition-colors cursor-pointer"
                          >
                            <Mail className="w-3 h-3" />
                            Sugerir a Scrolly
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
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
