"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, X, Star, User, Home, LayoutGrid, MessageSquare } from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";
import { GameImage } from "@/components/GameImage";

const NAV_LINKS = [
  { href: "/", label: "Inicio", icon: Home },
  { href: "/catalogo", label: "Catálogo", icon: LayoutGrid },
  { href: "/resenas", label: "Reseñas", icon: MessageSquare },
  { href: "/perfil", label: "Perfil", icon: User },
];

export function Navbar() {
  const pathname = usePathname();
  const { isAuthenticated, profile, games } = useScrolly();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === "Escape") setSearchOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const searchResults = query.trim()
    ? games
        .filter(
          (g) =>
            g.title.toLowerCase().includes(query.toLowerCase()) ||
            g.genre.some((gen) => gen.toLowerCase().includes(query.toLowerCase()))
        )
        .slice(0, 6)
    : [];

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-[#1a1a1a]/95 backdrop-blur-md border-b border-white/[0.06]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex md:grid md:grid-cols-[1fr_auto_1fr] items-center justify-between">
          {/* Izquierda: Logo Scrolly limpio */}
          <div className="flex items-center">
            <Link
              href="/"
              className="text-[18px] sm:text-[19px] font-normal tracking-tight text-[#ededed] hover:text-white transition-colors"
            >
              Scrolly
            </Link>
          </div>

          {/* Centro: Navegación simétrica (Desktop/Tablet) */}
          <nav aria-label="Navegación principal" className="hidden md:flex items-center gap-7 lg:gap-10">
            {NAV_LINKS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  scroll={item.href !== "/catalogo"}
                  className={`text-[13px] tracking-wide transition-colors relative py-1 ${
                    active
                      ? "text-white font-medium"
                      : "text-[#a1a1a6] hover:text-[#ededed]"
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute left-0 right-0 -bottom-[1px] h-[1px] bg-white/80" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Derecha: Lupa discreta + Avatar / Ingresar */}
          <div className="flex items-center justify-end gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Buscar juegos"
              title="Buscar juegos (Ctrl + K)"
              className="p-2 rounded-full text-[#a1a1a6] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" strokeWidth={1.75} />
            </button>

            {isAuthenticated && profile ? (
              <Link
                href="/perfil"
                title={profile.displayName}
                className="flex items-center gap-2 p-1 sm:pl-1 sm:pr-2.5 sm:py-1 rounded-full border border-white/10 hover:border-white/25 bg-[#141414] transition-colors"
              >
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.displayName}
                    className="w-6 h-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-white/10 text-xs font-medium text-white flex items-center justify-center uppercase">
                    {profile.displayName.charAt(0)}
                  </span>
                )}
                <span className="hidden sm:inline text-xs text-[#d4d4d8] max-w-[90px] truncate">
                  {profile.displayName}
                </span>
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs px-3 sm:px-3.5 py-1.5 rounded-full border border-white/15 text-[#ededed] hover:bg-white hover:text-[#111111] transition-colors"
              >
                <User className="w-3.5 h-3.5" />
                <span>Ingresar</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Barra inferior nativa para celular (oculta en md+) */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#151517]/95 backdrop-blur-md border-t border-white/[0.08] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-15">
          {NAV_LINKS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                scroll={item.href !== "/catalogo"}
                className={`relative flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? "text-white" : "text-[#7e7e86] active:text-white"
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2px] rounded-full bg-white" />
                )}
                <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2.1 : 1.7} />
                <span className={`text-[10px] leading-none ${active ? "font-medium" : "font-normal"}`}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Modal de búsqueda minimalista */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-12 sm:pt-24 px-3 sm:px-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-white/10 bg-[#181818] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.07]">
              <Search className="w-4 h-4 text-[#7a7a80]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar juego o género (ej: Souls, Elden Ring)..."
                className="flex-1 bg-transparent text-sm text-white placeholder:text-[#6e6e73] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="text-[#7a7a80] hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[62vh] sm:max-h-80 overflow-y-auto">
              {!query.trim() ? (
                <p className="px-4 py-6 text-center text-xs text-[#7a7a80]">
                  Escribí para buscar entre los {games.length} juegos del catálogo de Scrolly.
                </p>
              ) : searchResults.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-[#7a7a80]">
                  No encontramos coincidencias para &ldquo;{query}&rdquo;.
                </p>
              ) : (
                <ul className="divide-y divide-white/[0.05]">
                  {searchResults.map((g) => (
                    <li key={g.id}>
                      <Link
                        href={`/juego/${g.slug}`}
                        onClick={() => {
                          setSearchOpen(false);
                          setQuery("");
                        }}
                        className="flex items-center gap-3.5 px-4 py-3 hover:bg-white/[0.04] transition-colors"
                      >
                        <div className="w-16 aspect-video rounded overflow-hidden bg-[#121212] shrink-0">
                          <GameImage
                            src={g.image}
                            alt={g.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-[#f2f2f2] truncate">{g.title}</p>
                          <p className="text-[11px] text-[#7a7a80] truncate">
                            {g.genre.join(" · ")}
                          </p>
                        </div>
                        {g.avgRating > 0 && (
                          <span className="inline-flex items-center gap-1 text-xs text-[#f2f2f2] tabular-nums">
                            <Star className="w-3.5 h-3.5 text-[#f5c518] fill-[#f5c518]" />
                            {g.avgRating.toFixed(1)}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
