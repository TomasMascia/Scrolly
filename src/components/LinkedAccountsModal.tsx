"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
  Unlink,
  X,
} from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";
import { PlatformIcon } from "@/components/PlatformIcon";
import { extractSteamAppId, slugify } from "@/lib/gameUtils";
import { KNOWN_STEAM_APP_IDS, titlesMatch } from "@/lib/external/matching";
import type { Profile } from "@/types/scrolly";
import type { SteamImportedReviewItem } from "@/app/api/steam-user-reviews/route";

// Caché en memoria por SteamID para no repetir requests al cambiar de pestaña en el perfil
const STEAM_PROFILE_REVIEWS_CACHE = new Map<
  string,
  { personaName: string; reviews: SteamImportedReviewItem[] }
>();

export function clearSteamProfileReviewsCache(steamId?: string | null) {
  if (steamId) STEAM_PROFILE_REVIEWS_CACHE.delete(steamId.trim());
  else STEAM_PROFILE_REVIEWS_CACHE.clear();
}

export function useSteamProfileReviews(steamId?: string | null, refreshKey = 0) {
  const cleanId = (steamId ?? "").trim();
  const [reviews, setReviews] = useState<SteamImportedReviewItem[]>(() =>
    cleanId ? STEAM_PROFILE_REVIEWS_CACHE.get(cleanId)?.reviews ?? [] : []
  );
  const [loading, setLoading] = useState(
    () => Boolean(cleanId && !STEAM_PROFILE_REVIEWS_CACHE.has(cleanId))
  );

  useEffect(() => {
    if (!cleanId) {
      setReviews([]);
      setLoading(false);
      return;
    }
    const cached = STEAM_PROFILE_REVIEWS_CACHE.get(cleanId);
    if (cached) {
      setReviews(cached.reviews);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    fetch(`/api/steam-user-reviews?steamId=${encodeURIComponent(cleanId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        const list: SteamImportedReviewItem[] = Array.isArray(data?.reviews)
          ? data.reviews
          : [];
        STEAM_PROFILE_REVIEWS_CACHE.set(cleanId, {
          personaName: data?.personaName || cleanId,
          reviews: list,
        });
        setReviews(list);
      })
      .catch(() => {
        if (active) setReviews([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cleanId, refreshKey]);

  return { steamReviews: reviews, steamReviewsLoading: loading };
}

export function SteamProfileReviewsGrid({
  reviews,
}: {
  reviews: SteamImportedReviewItem[];
}) {
  const { games } = useScrolly();

  const { byAppId, bySlug } = useMemo(() => {
    const appMap = new Map<number, string>();
    const slugMap = new Map<string, string>();
    for (const g of games) {
      slugMap.set(g.slug, g.slug);
      const urlAppId = Number(extractSteamAppId(g.image) || extractSteamAppId(g.banner));
      if (urlAppId > 0) appMap.set(urlAppId, g.slug);
      const known = KNOWN_STEAM_APP_IDS[g.slug];
      if (known) appMap.set(known, g.slug);
    }
    return { byAppId: appMap, bySlug: slugMap };
  }, [games]);

  if (reviews.length === 0) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {reviews.map((item) => {
        const scrollySlug =
          byAppId.get(item.appId) ||
          bySlug.get(slugify(item.gameTitle)) ||
          games.find((g) => titlesMatch(g.title, item.gameTitle))?.slug ||
          null;

        const coverUrl =
          item.headerImage ||
          `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${item.appId}/header.jpg`;

        const titleContent = (
          <div className="flex items-center gap-3 sm:gap-4 p-3.5 sm:p-4 border-b border-white/[0.06] bg-[#151515]">
            <div className="w-20 sm:w-24 aspect-video rounded overflow-hidden bg-[#121212] shrink-0">
              <img
                src={coverUrl}
                alt={item.gameTitle}
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="text-sm font-medium text-white group-hover:underline underline-offset-4 truncate">
                  {item.gameTitle}
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-normal text-[#b4b4ba] shrink-0">
                  <PlatformIcon brand="steam" className="w-3 h-3 text-white/85" />
                  <span>(Steam)</span>
                </span>
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[#7a7a80]">
                <span
                  className={`inline-flex items-center gap-1 ${
                    item.recommended ? "text-emerald-300/90" : "text-rose-300/90"
                  }`}
                >
                  {item.recommended ? (
                    <ThumbsUp className="w-3 h-3" />
                  ) : (
                    <ThumbsDown className="w-3 h-3" />
                  )}
                  {item.recommended ? "Recomendado" : "No recomendado"}
                </span>
                {item.hoursPlayed ? <span>· {item.hoursPlayed} h</span> : null}
              </div>
            </div>
          </div>
        );

        return (
          <article
            key={`steam-rev-${item.appId}`}
            className="rounded-xl border border-white/[0.07] bg-[#181818] overflow-hidden flex flex-col justify-between transition-colors hover:border-white/15"
          >
            <div>
              {scrollySlug ? (
                <Link href={`/juego/${scrollySlug}`} className="group block">
                  {titleContent}
                </Link>
              ) : (
                <a
                  href={`https://store.steampowered.com/app/${item.appId}/`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group block"
                >
                  {titleContent}
                </a>
              )}

              <div className="p-4 sm:p-5">
                <p className="text-sm text-[#a8a8b0] leading-relaxed whitespace-pre-line">
                  {item.body}
                </p>
              </div>
            </div>

            <div className="px-4 sm:px-5 py-3 border-t border-white/[0.05] flex items-center justify-between gap-2 text-xs text-[#7a7a80]">
              <span className="truncate">{item.dateText || "Reseña en Steam"}</span>
              <a
                href={`https://store.steampowered.com/app/${item.appId}/`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-[#8e8e93] hover:text-white transition-colors shrink-0"
              >
                <span>Ver en Steam</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function LinkedAccountsBadges({
  profile,
  onClick,
}: {
  profile: Pick<Profile, "steamId" | "xboxGamertag" | "epicUsername">;
  onClick?: () => void;
}) {
  if (!profile.steamId && !profile.xboxGamertag && !profile.epicUsername) return null;

  const badgeClass =
    "inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#18181a] px-2.5 py-0.5 text-[11px] text-[#b4b4ba]";

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {profile.steamId && (
        <span className={badgeClass}>
          <PlatformIcon brand="steam" className="w-3 h-3 text-white" />
          <span>Steam</span>
        </span>
      )}
      {profile.xboxGamertag && (
        <span className={badgeClass}>
          <PlatformIcon brand="xbox" className="w-3 h-3 text-white" />
          <span>Xbox · {profile.xboxGamertag}</span>
        </span>
      )}
      {profile.epicUsername && (
        <span className={badgeClass}>
          <PlatformIcon brand="epic" className="w-3 h-3 text-white" />
          <span>Epic · {profile.epicUsername}</span>
        </span>
      )}
      {onClick && (
        <button
          type="button"
          onClick={onClick}
          className="text-[11px] text-[#7a7a80] hover:text-white transition-colors cursor-pointer"
        >
          Administrar
        </button>
      )}
    </div>
  );
}

interface LinkedAccountsModalProps {
  onClose: () => void;
  onSteamUpdated?: () => void;
}

export function LinkedAccountsModal({ onClose, onSteamUpdated }: LinkedAccountsModalProps) {
  const { profile, updateProfile, syncSteamReviews, notify } = useScrolly();

  const [steamInput, setSteamInput] = useState(profile?.steamId ?? "");
  const [xboxInput, setXboxInput] = useState(profile?.xboxGamertag ?? "");
  const [epicInput, setEpicInput] = useState(profile?.epicUsername ?? "");

  const [syncingSteam, setSyncingSteam] = useState(false);
  const [steamStatus, setSteamStatus] = useState<string>("");
  const [savingXbox, setSavingXbox] = useState(false);
  const [savingEpic, setSavingEpic] = useState(false);

  if (!profile) return null;

  const isSteamLinked = Boolean(profile.steamId);
  const isXboxLinked = Boolean(profile.xboxGamertag);
  const isEpicLinked = Boolean(profile.epicUsername);

  const handleLinkSteamManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = steamInput.trim();
    if (!clean) return;
    setSyncingSteam(true);
    setSteamStatus("");
    const saved = await updateProfile({ steamId: clean }, { silent: true });
    if (saved.error) {
      setSyncingSteam(false);
      return;
    }
    clearSteamProfileReviewsCache(clean);
    const res = await syncSteamReviews(clean);
    onSteamUpdated?.();
    setSyncingSteam(false);
    if (res.error) {
      setSteamStatus(res.error);
    } else if (res.totalFound > 0) {
      setSteamStatus(
        `¡Listo! Se vinculó tu cuenta y ya podés ver ${res.totalFound} ${
          res.totalFound === 1 ? "reseña" : "reseñas"
        } de Steam en tu pestaña Reseñas.`
      );
    } else {
      setSteamStatus(
        "Cuenta vinculada. No encontramos reseñas públicas en Steam (revisá que tu perfil y detalles de juegos sean públicos)."
      );
    }
  };

  const handleResyncSteam = async () => {
    if (!profile.steamId) return;
    setSyncingSteam(true);
    setSteamStatus("");
    clearSteamProfileReviewsCache(profile.steamId);
    const res = await syncSteamReviews(profile.steamId);
    onSteamUpdated?.();
    setSyncingSteam(false);
    if (res.error) {
      setSteamStatus(res.error);
    } else if (res.totalFound > 0) {
      setSteamStatus(
        `Actualizado: ${res.totalFound} ${
          res.totalFound === 1 ? "reseña visible" : "reseñas visibles"
        } desde Steam en tu perfil.`
      );
    } else {
      setSteamStatus(
        "No encontramos reseñas públicas en Steam (verificá que tu perfil y tus juegos estén en Público)."
      );
    }
  };

  const handleUnlinkSteam = async () => {
    clearSteamProfileReviewsCache(profile.steamId);
    await updateProfile({ steamId: null }, { silent: true });
    setSteamInput("");
    setSteamStatus("");
    onSteamUpdated?.();
    notify("Cuenta de Steam desvinculada.", "info");
  };

  const handleSaveXbox = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = xboxInput.trim();
    if (!clean) return;
    setSavingXbox(true);
    const res = await updateProfile({ xboxGamertag: clean }, { silent: true });
    setSavingXbox(false);
    if (!res.error) notify(`Xbox vinculado (${clean}).`);
  };

  const handleUnlinkXbox = async () => {
    setSavingXbox(true);
    await updateProfile({ xboxGamertag: null }, { silent: true });
    setXboxInput("");
    setSavingXbox(false);
    notify("Cuenta de Xbox desvinculada.", "info");
  };

  const handleSaveEpic = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = epicInput.trim();
    if (!clean) return;
    setSavingEpic(true);
    const res = await updateProfile({ epicUsername: clean }, { silent: true });
    setSavingEpic(false);
    if (!res.error) notify(`Epic Games vinculado (${clean}).`);
  };

  const handleUnlinkEpic = async () => {
    setSavingEpic(true);
    await updateProfile({ epicUsername: null }, { silent: true });
    setEpicInput("");
    setSavingEpic(false);
    notify("Cuenta de Epic Games desvinculada.", "info");
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-white/10 bg-[#181818] p-5 sm:p-6 shadow-2xl max-h-[88vh] overflow-y-auto space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#7a7a80] inline-flex items-center gap-1.5">
              <Link2 className="w-3 h-3" />
              Cuentas conectadas
            </p>
            <h2 className="text-base sm:text-lg font-medium text-white mt-0.5">
              Vincular Steam, Xbox y Epic Games
            </h2>
            <p className="text-xs text-[#8e8e93] mt-1 leading-relaxed">
              Al vincular Steam, tus reseñas públicas se muestran en tu perfil con su etiqueta{" "}
              <span className="text-sky-300/80">(Steam)</span>, separadas de las reseñas y notas de Scrolly.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#7a7a80] hover:text-white p-1 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1. STEAM */}
        <div className="rounded-xl border border-white/[0.08] bg-[#141416] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PlatformIcon brand="steam" className="w-4 h-4 text-white" />
              <h3 className="text-sm font-medium text-white">Steam</h3>
            </div>
            {isSteamLinked ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Vinculada
              </span>
            ) : (
              <span className="text-[11px] text-[#6e6e73]">Sin vincular</span>
            )}
          </div>

          {isSteamLinked ? (
            <div className="space-y-3">
              <p className="text-xs text-[#a1a1a6] truncate">
                ID vinculado: <span className="text-white font-mono text-[11px]">{profile.steamId}</span>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={syncingSteam}
                  onClick={handleResyncSteam}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {syncingSteam ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  {syncingSteam ? "Actualizando..." : "Actualizar reseñas de Steam"}
                </button>
                <button
                  type="button"
                  onClick={handleUnlinkSteam}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-white/10 text-xs text-[#a1a1a6] hover:text-red-300 hover:border-red-400/30 transition-colors cursor-pointer"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  Desvincular
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <a
                href="/api/steam-auth/login"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#1b2838] border border-sky-400/35 text-xs font-medium text-white hover:bg-[#24364c] transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 text-sky-300" />
                Iniciar sesión con Steam (automático)
              </a>

              <form onSubmit={handleLinkSteamManual} className="flex gap-2">
                <input
                  type="text"
                  value={steamInput}
                  onChange={(e) => setSteamInput(e.target.value)}
                  placeholder="O pegá tu SteamID64 / link de perfil..."
                  className="flex-1 min-w-0 bg-[#18181b] border border-white/10 rounded-md px-3 py-2 text-xs text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30"
                />
                <button
                  type="submit"
                  disabled={syncingSteam || !steamInput.trim()}
                  className="px-3.5 py-2 rounded-md border border-white/15 bg-white/[0.06] text-xs text-white hover:bg-white hover:text-[#121212] disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                >
                  {syncingSteam ? "Conectando..." : "Vincular"}
                </button>
              </form>
            </div>
          )}

          {steamStatus && (
            <p className="text-[11px] text-[#b4b4ba] pt-1 leading-relaxed">{steamStatus}</p>
          )}
        </div>

        {/* 2. XBOX */}
        <div className="rounded-xl border border-white/[0.08] bg-[#141416] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PlatformIcon brand="xbox" className="w-4 h-4 text-white" />
              <h3 className="text-sm font-medium text-white">Xbox</h3>
            </div>
            {isXboxLinked ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {profile.xboxGamertag}
              </span>
            ) : (
              <span className="text-[11px] text-[#6e6e73]">Sin vincular</span>
            )}
          </div>

          <form onSubmit={handleSaveXbox} className="flex gap-2">
            <input
              type="text"
              value={xboxInput}
              onChange={(e) => setXboxInput(e.target.value)}
              placeholder="Tu Xbox Gamertag (ej: TomasARG)"
              className="flex-1 min-w-0 bg-[#18181b] border border-white/10 rounded-md px-3 py-2 text-xs text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30"
            />
            <button
              type="submit"
              disabled={savingXbox || !xboxInput.trim() || xboxInput.trim() === (profile.xboxGamertag ?? "")}
              className="px-3.5 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            >
              {isXboxLinked ? "Actualizar" : "Vincular"}
            </button>
            {isXboxLinked && (
              <button
                type="button"
                disabled={savingXbox}
                onClick={handleUnlinkXbox}
                title="Desvincular Xbox"
                className="p-2 rounded-md border border-white/10 text-[#8e8e93] hover:text-red-300 hover:border-red-400/30 transition-colors cursor-pointer shrink-0"
              >
                <Unlink className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          <p className="text-[11px] text-[#7a7a80] leading-relaxed">
            Tu Gamertag se muestra en tu perfil. Microsoft no ofrece una API pública para leer reseñas personales por jugador, pero en cada juego ya podés ver las notas y reseñas de Xbox Store.
          </p>
        </div>

        {/* 3. EPIC GAMES */}
        <div className="rounded-xl border border-white/[0.08] bg-[#141416] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PlatformIcon brand="epic" className="w-4 h-4 text-white" />
              <h3 className="text-sm font-medium text-white">Epic Games</h3>
            </div>
            {isEpicLinked ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {profile.epicUsername}
              </span>
            ) : (
              <span className="text-[11px] text-[#6e6e73]">Sin vincular</span>
            )}
          </div>

          <form onSubmit={handleSaveEpic} className="flex gap-2">
            <input
              type="text"
              value={epicInput}
              onChange={(e) => setEpicInput(e.target.value)}
              placeholder="Tu nombre de usuario en Epic Games"
              className="flex-1 min-w-0 bg-[#18181b] border border-white/10 rounded-md px-3 py-2 text-xs text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30"
            />
            <button
              type="submit"
              disabled={savingEpic || !epicInput.trim() || epicInput.trim() === (profile.epicUsername ?? "")}
              className="px-3.5 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            >
              {isEpicLinked ? "Actualizar" : "Vincular"}
            </button>
            {isEpicLinked && (
              <button
                type="button"
                disabled={savingEpic}
                onClick={handleUnlinkEpic}
                title="Desvincular Epic Games"
                className="p-2 rounded-md border border-white/10 text-[#8e8e93] hover:text-red-300 hover:border-red-400/30 transition-colors cursor-pointer shrink-0"
              >
                <Unlink className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          <p className="text-[11px] text-[#7a7a80] leading-relaxed">
            Se muestra en tu perfil público. Además podés explorar los juegos gratis y ofertas de Epic desde el catálogo.
          </p>
        </div>
      </div>
    </div>
  );
}
