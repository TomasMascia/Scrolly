"use client";

import React, { useState } from "react";
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Upload,
  X,
  Search,
} from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";
import { AVATAR_PRESETS, BANNER_PRESETS } from "@/lib/presets";
import { GameImage } from "@/components/GameImage";

interface ProfileOnboardingModalProps {
  onClose: () => void;
}

export function ProfileOnboardingModal({ onClose }: ProfileOnboardingModalProps) {
  const {
    profile,
    games,
    reviews,
    updateProfile,
    uploadProfileMedia,
    reorderFeaturedGames,
    checkUsernameAvailable,
  } = useScrolly();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [displayName, setDisplayName] = useState(profile?.displayName ?? "");
  const [username, setUsername] = useState(profile?.username ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl ?? "");
  const [bannerUrl, setBannerUrl] = useState(
    profile?.bannerUrl ?? BANNER_PRESETS[0].url
  );
  const [bannerPosition, setBannerPosition] = useState(profile?.bannerPosition ?? 50);
  const [showcaseTitle, setShowcaseTitle] = useState(
    profile?.showcaseTitle || "Mis preferidos"
  );
  const [selectedGames, setSelectedGames] = useState<number[]>(
    profile?.featuredGameIds ?? []
  );

  const [gameSearch, setGameSearch] = useState("");
  const [uploading, setUploading] = useState<"avatar" | "banner" | null>(null);
  const [saving, setSaving] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<"idle" | "ok" | "taken">("idle");
  const [error, setError] = useState("");

  if (!profile) return null;

  const handleUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: "avatar" | "banner"
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(kind);
    const res = await uploadProfileMedia(file, kind);
    setUploading(null);
    if (res.url) {
      if (kind === "avatar") {
        setAvatarUrl(res.url);
        await updateProfile({ avatarUrl: res.url }, { silent: true });
      } else {
        setBannerUrl(res.url);
        await updateProfile({ bannerUrl: res.url }, { silent: true });
      }
    }
  };

  const handleUsernameBlur = async () => {
    const clean = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
    setUsername(clean);
    if (clean.length < 3) {
      setUsernameStatus("taken");
      return;
    }
    const available = await checkUsernameAvailable(clean);
    setUsernameStatus(available ? "ok" : "taken");
  };

  const toggleGame = (id: number) => {
    setSelectedGames((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 6) return prev;
      return [...prev, id];
    });
  };

  const handleFinish = async () => {
    setSaving(true);
    setError("");
    const res = await updateProfile({
      displayName: displayName.trim() || profile.displayName,
      username: username.trim() || profile.username,
      bio: bio.trim(),
      avatarUrl: avatarUrl.trim() || null,
      bannerUrl: bannerUrl.trim() || null,
      bannerPosition,
      showcaseTitle: showcaseTitle.trim() || "Mis preferidos",
      onboardingCompleted: true,
    });

    if (res.error) {
      setSaving(false);
      setError(res.error);
      setStep(2);
      return;
    }

    await reorderFeaturedGames(selectedGames);
    setSaving(false);
    onClose();
  };

  const handleSkip = async () => {
    await updateProfile({ onboardingCompleted: true });
    onClose();
  };

  const myReviewedIds = new Set(
    reviews.filter((r) => r.userId === profile.id).map((r) => r.gameId)
  );
  const filteredGames = games.filter(
    (g) =>
      myReviewedIds.has(g.id) &&
      g.title.toLowerCase().includes(gameSearch.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#161618] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header del asistente */}
        <div className="px-6 py-4 border-b border-white/[0.07] flex items-center justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-[#7a7a80]">
              Bienvenida a Scrolly · Paso {step} de 3
            </p>
            <h2 className="text-base font-medium text-white mt-0.5">
              {step === 1
                ? "Elegí tu foto de perfil y tu portada alargada"
                : step === 2
                ? "Definí tu identidad en Scrolly"
                : "Armá tu marco de juegos preferidos"}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleSkip}
            title="Configurar después"
            className="text-xs text-[#7a7a80] hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Omitir</span>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Barra de progreso minimalista */}
        <div className="grid grid-cols-3 h-[2px] bg-white/[0.06]">
          <div className={`bg-white transition-all ${step >= 1 ? "opacity-100" : "opacity-0"}`} />
          <div className={`bg-white transition-all ${step >= 2 ? "opacity-100" : "opacity-0"}`} />
          <div className={`bg-white transition-all ${step >= 3 ? "opacity-100" : "opacity-0"}`} />
        </div>

        {/* Cuerpo scrolleable */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* PREVIEW EN VIVO (Portada 3:1 + Avatar) */}
          <div className="rounded-xl border border-white/[0.08] bg-[#121214] overflow-hidden">
            <div className="relative w-full aspect-[3/1] bg-[#1c1c20] overflow-hidden">
              {bannerUrl ? (
                <img
                  src={bannerUrl}
                  alt="Vista previa portada"
                  style={{ objectPosition: `50% ${bannerPosition}%` }}
                  className="w-full h-full object-cover transition-all"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-r from-[#1c1c20] via-[#25252b] to-[#16161a]" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
            </div>

            <div className="px-5 pb-4 -mt-9 relative z-10 flex items-end gap-3.5">
              <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-full border-4 border-[#121214] bg-[#242428] overflow-hidden flex items-center justify-center shrink-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Vista previa avatar"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-2xl font-medium text-white uppercase">
                    {(displayName || profile.displayName).charAt(0)}
                  </span>
                )}
              </div>
              <div className="pb-1 min-w-0">
                <p className="text-sm font-semibold text-white truncate">
                  {displayName || profile.displayName}
                </p>
                <p className="text-[11px] text-[#8e8e93] truncate">
                  @{username || profile.username}
                </p>
              </div>
            </div>
          </div>

          {/* PASO 1: FOTO DE PERFIL + PORTADA 3:1 */}
          {step === 1 && (
            <div className="space-y-6">
              {/* Foto de perfil */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#e4e4e7]">
                    Foto de perfil (Avatar)
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-white text-[#121212] font-medium hover:bg-neutral-200 transition-colors cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploading === "avatar" ? "Subiendo..." : "Subir desde tu PC"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUpload(e, "avatar")}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
                  {AVATAR_PRESETS.map((preset) => {
                    const active = avatarUrl === preset.url;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setAvatarUrl(preset.url)}
                        title={preset.label}
                        className={`relative aspect-square rounded-full overflow-hidden border-2 transition-all cursor-pointer ${
                          active
                            ? "border-white scale-105"
                            : "border-white/10 opacity-75 hover:opacity-100"
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Portada alargada estilo Twitter / X */}
              <div className="space-y-3 pt-4 border-t border-white/[0.06]">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#e4e4e7]">
                    Portada alargada (3:1 estilo Twitter/X)
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-white/15 text-white hover:bg-white hover:text-[#121212] transition-colors cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    <span>{uploading === "banner" ? "Subiendo..." : "Subir portada"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUpload(e, "banner")}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {BANNER_PRESETS.map((preset) => {
                    const active = bannerUrl === preset.url;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setBannerUrl(preset.url)}
                        className={`relative aspect-[16/9] rounded-md overflow-hidden border transition-all cursor-pointer ${
                          active
                            ? "border-white ring-1 ring-white"
                            : "border-white/10 opacity-75 hover:opacity-100"
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-x-0 bottom-0 bg-black/70 px-1.5 py-0.5 text-[10px] text-[#e4e4e7] truncate">
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {bannerUrl && (
                  <div className="flex items-center gap-3 pt-1">
                    <span className="text-[11px] text-[#8e8e93] shrink-0">
                      Encuadre vertical
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={bannerPosition}
                      onChange={(e) => setBannerPosition(Number(e.target.value))}
                      className="flex-1 accent-white cursor-pointer"
                    />
                    <span className="text-[11px] text-[#8e8e93] tabular-nums w-9 text-right">
                      {bannerPosition}%
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PASO 2: NOMBRE, @USERNAME Y BIO */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#a1a1a6] mb-1.5">
                    Nombre visible
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ej: Tomás"
                    className="w-full bg-[#121212] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white/30"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#a1a1a6] mb-1.5">
                    Usuario público (@)
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""));
                      setUsernameStatus("idle");
                    }}
                    onBlur={handleUsernameBlur}
                    placeholder="tomas_gg"
                    className="w-full bg-[#121212] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white/30"
                  />
                  {usernameStatus === "ok" && (
                    <p className="text-[11px] text-emerald-400 mt-1">
                      Disponible: scrolly/u/{username}
                    </p>
                  )}
                  {usernameStatus === "taken" && (
                    <p className="text-[11px] text-red-400 mt-1">
                      Mínimo 3 caracteres o usuario ya ocupado.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#a1a1a6] mb-1.5">
                  Biografía breve (opcional)
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Contá qué géneros jugás, tu saga favorita o qué estás buscando..."
                  className="w-full bg-[#121212] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white/30 resize-none"
                />
              </div>

              {error && <p className="text-xs text-red-400">{error}</p>}
            </div>
          )}

          {/* PASO 3: MARCO DE PREFERIDOS */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#a1a1a6] mb-1">
                    Título de tu marco
                  </label>
                  <input
                    type="text"
                    value={showcaseTitle}
                    onChange={(e) => setShowcaseTitle(e.target.value)}
                    placeholder="Mis preferidos"
                    className="w-full bg-[#121212] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white/30"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#a1a1a6] mb-1">
                    Elegidos ({selectedGames.length} / 6)
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#6e6e73] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={gameSearch}
                      onChange={(e) => setGameSearch(e.target.value)}
                      placeholder="Buscar juego..."
                      className="w-full bg-[#121212] border border-white/10 rounded-lg pl-8 pr-3 py-2 text-sm text-white focus:outline-none focus:border-white/30"
                    />
                  </div>
                </div>
              </div>

              {myReviewedIds.size === 0 ? (
                <div className="rounded-lg border border-dashed border-white/10 bg-[#121212] p-6 text-center space-y-1.5">
                  <p className="text-xs text-[#d4d4d8]">
                    Tu vitrina se completa con juegos que ya tengan una reseña tuya.
                  </p>
                  <p className="text-[11px] text-[#7a7a80]">
                    Apenas publiques reseñas del 1 al 10 ★ en el catálogo, vas a poder elegir hasta 6 para exhibirlos acá.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
                  {filteredGames.slice(0, 24).map((g) => {
                    const active = selectedGames.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => toggleGame(g.id)}
                        className={`relative rounded-lg overflow-hidden border text-left transition-all cursor-pointer ${
                          active
                            ? "border-[#f5c518] ring-1 ring-[#f5c518]"
                            : "border-white/[0.08] opacity-80 hover:opacity-100"
                        }`}
                      >
                        <div className="aspect-video w-full">
                          <GameImage
                            src={g.image}
                            alt={g.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-2 bg-[#121212] flex items-center justify-between gap-1">
                          <span className="text-[11px] text-[#e4e4e7] truncate">{g.title}</span>
                          {active && (
                            <Check className="w-3.5 h-3.5 text-[#f5c518] shrink-0" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer de navegación del asistente */}
        <div className="px-6 py-4 border-t border-white/[0.07] bg-[#141416] flex items-center justify-between">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="inline-flex items-center gap-1 text-xs text-[#a1a1a6] hover:text-white cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Anterior
            </button>
          ) : (
            <span className="text-[11px] text-[#6e6e73]">
              Podés cambiar todo esto cuando quieras
            </span>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="inline-flex items-center gap-1 px-5 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              Siguiente
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleFinish}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {saving ? "Guardando..." : "Finalizar mi perfil"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
