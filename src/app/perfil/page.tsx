"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Camera,
  Edit3,
  FolderPlus,
  LogOut,
  Pin,
  Plus,
  Star,
  Trash2,
  X,
  Check,
  Sparkles,
  Share2,
  ExternalLink,
  Globe,
  Lock,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";
import { GameCard } from "@/components/GameCard";
import { GameImage } from "@/components/GameImage";
import { ProfileOnboardingModal } from "@/components/ProfileOnboardingModal";
import { AVATAR_PRESETS, BANNER_PRESETS } from "@/lib/presets";

type ProfileTab = "vitrina" | "grupos" | "resenas";

function PerfilContent() {
  const searchParams = useSearchParams();
  const {
    mode,
    loading,
    isAuthenticated,
    profile,
    games,
    reviews,
    groups,
    notify,
    getGameById,
    signOut,
    updateProfile,
    uploadProfileMedia,
    toggleFeaturedGame,
    reorderFeaturedGames,
    toggleFeaturedReview,
    deleteReview,
    createGroup,
    renameGroup,
    toggleGroupVisibility,
    deleteGroup,
    toggleGameInGroup,
    checkUsernameAvailable,
  } = useScrolly();

  const [activeTab, setActiveTab] = useState<ProfileTab>("vitrina");
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);

  // Modales
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [showcasePickerOpen, setShowcasePickerOpen] = useState(false);
  const [reviewPinPickerOpen, setReviewPinPickerOpen] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [addGamesToGroupOpen, setAddGamesToGroupOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [framingBanner, setFramingBanner] = useState(false);

  // Edit profile form
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameOk, setUsernameOk] = useState<boolean | null>(null);
  const [bio, setBio] = useState("");
  const [showcaseTitle, setShowcaseTitle] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [bannerPosition, setBannerPosition] = useState(50);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Group form
  const [groupName, setGroupName] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [groupIsPublic, setGroupIsPublic] = useState(true);
  const [pickerSearch, setPickerSearch] = useState("");

  // Abrir asistente de fotos/perfil automáticamente al registrarse o primera visita
  useEffect(() => {
    if (!loading && isAuthenticated && profile) {
      const fromSignup = searchParams.get("bienvenida") === "1";
      if (fromSignup || !profile.onboardingCompleted) {
        setOnboardingOpen(true);
      }
    }
  }, [loading, isAuthenticated, profile, searchParams]);

  const activeGroup = useMemo(() => {
    if (groups.length === 0) return null;
    return groups.find((g) => g.id === activeGroupId) ?? groups[0];
  }, [groups, activeGroupId]);

  const myReviews = useMemo(
    () => (profile ? reviews.filter((r) => r.userId === profile.id) : []),
    [reviews, profile]
  );

  const featuredGames = useMemo(
    () =>
      (profile?.featuredGameIds ?? [])
        .map((id) => getGameById(id))
        .filter((g): g is NonNullable<typeof g> => Boolean(g)),
    [profile, getGameById]
  );

  const featuredReviews = useMemo(() => {
    if (!profile) return [];
    const pinned = reviews.filter((r) => profile.featuredReviewIds.includes(r.id));
    return pinned;
  }, [profile, reviews]);

  const totalCatalogedGames = useMemo(() => {
    const unique = new Set<number>();
    for (const g of groups) {
      for (const id of g.gameIds) unique.add(id);
    }
    return unique.size;
  }, [groups]);

  const myAverageRating = useMemo(() => {
    if (myReviews.length === 0) return 0;
    const sum = myReviews.reduce((acc, r) => acc + r.rating, 0);
    return Math.round((sum / myReviews.length) * 10) / 10;
  }, [myReviews]);

  const openEditProfile = () => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setUsernameOk(null);
    setBio(profile.bio);
    setShowcaseTitle(profile.showcaseTitle || "Mis preferidos");
    setAvatarUrl(profile.avatarUrl || "");
    setBannerUrl(profile.bannerUrl || "");
    setBannerPosition(profile.bannerPosition ?? 50);
    setEditProfileOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateProfile({
      displayName: displayName.trim() || profile?.displayName || "Jugador",
      username: username.trim() || profile?.username || "jugador",
      bio: bio.trim(),
      showcaseTitle: showcaseTitle.trim() || "Mis preferidos",
      avatarUrl: avatarUrl.trim() || null,
      bannerUrl: bannerUrl.trim() || null,
      bannerPosition,
    });
    if (!res.error) setEditProfileOpen(false);
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: "avatar" | "banner"
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingMedia(true);
    const res = await uploadProfileMedia(file, kind);
    setUploadingMedia(false);
    if (res.url) {
      if (kind === "avatar") {
        setAvatarUrl(res.url);
        await updateProfile({ avatarUrl: res.url });
      } else {
        setBannerUrl(res.url);
        await updateProfile({ bannerUrl: res.url });
      }
    }
  };

  const moveFeaturedGame = async (index: number, direction: -1 | 1) => {
    if (!profile) return;
    const target = index + direction;
    if (target < 0 || target >= profile.featuredGameIds.length) return;
    const copy = [...profile.featuredGameIds];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    await reorderFeaturedGames(copy);
  };

  const handleCreateOrRenameGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    if (editingGroupId) {
      await renameGroup(editingGroupId, groupName, groupDesc);
      setEditingGroupId(null);
    } else {
      const res = await createGroup(groupName, groupDesc, groupIsPublic);
      if (res.group) {
        setActiveGroupId(res.group.id);
        setActiveTab("grupos");
      }
    }
    setGroupName("");
    setGroupDesc("");
    setGroupIsPublic(true);
    setNewGroupOpen(false);
  };

  const handleShareProfile = async () => {
    if (!profile) return;
    const url = `${window.location.origin}/u/${profile.username}`;
    try {
      await navigator.clipboard.writeText(url);
      notify(`Enlace copiado: /u/${profile.username}`);
    } catch {
      notify(url, "info");
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1120px] mx-auto px-6 py-24 text-center text-xs text-[#7a7a80]">
        Cargando tu perfil...
      </div>
    );
  }

  if (!isAuthenticated || !profile) {
    return (
      <div className="max-w-md mx-auto px-6 py-28 text-center space-y-5">
        <h1 className="text-xl font-medium text-white">Tu espacio en Scrolly</h1>
        <p className="text-sm text-[#8e8e93] leading-relaxed">
          Iniciá sesión con Google o con tu cuenta de Gmail para armar tu portada alargada, tu marco de juegos preferidos y tus grupos personalizados.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center justify-center px-6 py-2.5 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 transition-colors"
        >
          Iniciar sesión o crear cuenta
        </Link>
      </div>
    );
  }

  const activeGroupGames = (activeGroup?.gameIds ?? [])
    .map((id) => getGameById(id))
    .filter((g): g is NonNullable<typeof g> => Boolean(g));

  const pickerFilteredGames = games.filter((g) =>
    g.title.toLowerCase().includes(pickerSearch.toLowerCase())
  );

  return (
    <div className="w-full">
      {/* PORTADA ALARGADA ESTILO TWITTER / X (3:1 panorámica) */}
      <div className="relative w-full max-w-[1200px] mx-auto sm:px-6 sm:pt-6">
        <div className="relative w-full aspect-[3/1] min-h-[170px] max-h-[320px] sm:rounded-xl overflow-hidden bg-[#1a1a1c] border border-white/[0.07]">
          {profile.bannerUrl ? (
            <img
              src={profile.bannerUrl}
              alt="Portada de perfil"
              style={{ objectPosition: `50% ${profile.bannerPosition ?? 50}%` }}
              className="w-full h-full object-cover transition-all"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-r from-[#1b1b1f] via-[#24242a] to-[#16161a]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20" />

          {/* Controles rápidos sobre la portada */}
          <div className="absolute bottom-3 right-3 flex items-center gap-2">
            {profile.bannerUrl && (
              <button
                type="button"
                onClick={() => {
                  setBannerPosition(profile.bannerPosition ?? 50);
                  setFramingBanner((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[11px] text-[#ededed] hover:bg-white hover:text-[#111111] transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Encuadrar</span>
              </button>
            )}

            <label
              title="Subir portada alargada"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[11px] text-[#ededed] hover:bg-white hover:text-[#111111] transition-colors cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{uploadingMedia ? "Subiendo..." : "Cambiar portada"}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFileUpload(e, "banner")}
              />
            </label>
          </div>
        </div>

        {/* Barra inline para ajustar el encuadre vertical de la portada */}
        {framingBanner && profile.bannerUrl && (
          <div className="mt-3 mx-6 sm:mx-0 rounded-lg border border-white/10 bg-[#181818] px-4 py-2.5 flex items-center gap-4">
            <span className="text-xs text-[#a1a1a6] shrink-0">Posición vertical</span>
            <input
              type="range"
              min={0}
              max={100}
              value={bannerPosition}
              onChange={(e) => {
                const pos = Number(e.target.value);
                setBannerPosition(pos);
                updateProfile({ bannerPosition: pos });
              }}
              className="flex-1 accent-white cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setFramingBanner(false)}
              className="text-xs text-white px-3 py-1 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              Listo
            </button>
          </div>
        )}

        {/* AVATAR SUPERPUESTO + DATOS DEL USUARIO */}
        <div className="px-6 sm:px-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 -mt-12 sm:-mt-14 relative z-10">
            <div className="flex items-end gap-4">
              <div className="relative group">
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
                <label
                  title="Cambiar foto de perfil"
                  className="absolute inset-0 rounded-full bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer"
                >
                  <Camera className="w-5 h-5 text-white" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, "avatar")}
                  />
                </label>
              </div>

              <div className="pb-1">
                <h1 className="text-xl sm:text-2xl font-semibold text-white">
                  {profile.displayName}
                </h1>
                <p className="text-xs text-[#8e8e93] flex items-center gap-2">
                  <span>@{profile.username}</span>
                  {mode === "local" && (
                    <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-[10px] text-[#a1a1a6]">
                      Modo local
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pb-1">
              <button
                type="button"
                onClick={handleShareProfile}
                title="Copiar enlace público de tu perfil"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-white/10 bg-[#181818] text-xs text-[#d4d4d8] hover:text-white hover:border-white/25 transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Compartir</span>
              </button>

              <Link
                href={`/u/${profile.username}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-white/10 bg-[#181818] text-xs text-[#d4d4d8] hover:text-white hover:border-white/25 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Vista pública</span>
              </Link>

              <button
                type="button"
                onClick={openEditProfile}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Editar perfil
              </button>

              <button
                type="button"
                onClick={() => signOut()}
                title="Cerrar sesión"
                className="inline-flex items-center gap-1.5 p-2 rounded-md border border-white/10 text-[#8e8e93] hover:text-white hover:border-white/25 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {profile.bio && (
            <p className="mt-4 text-sm text-[#b4b4ba] max-w-2xl leading-relaxed">
              {profile.bio}
            </p>
          )}

          {/* Estadísticas simétricas */}
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl">
            <div className="rounded-lg border border-white/[0.06] bg-[#181818] px-4 py-3">
              <p className="text-lg font-semibold text-white tabular-nums">
                {totalCatalogedGames}
              </p>
              <p className="text-[11px] text-[#7a7a80]">Juegos catalogados</p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#181818] px-4 py-3">
              <p className="text-lg font-semibold text-white tabular-nums">
                {groups.length}
              </p>
              <p className="text-[11px] text-[#7a7a80]">Grupos</p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#181818] px-4 py-3">
              <p className="text-lg font-semibold text-white tabular-nums">
                {myReviews.length}
              </p>
              <p className="text-[11px] text-[#7a7a80]">Reseñas</p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#181818] px-4 py-3">
              <p className="text-lg font-semibold text-white tabular-nums inline-flex items-center gap-1">
                <Star className="w-4 h-4 text-[#f5c518] fill-[#f5c518]" />
                {myAverageRating > 0 ? myAverageRating.toFixed(1) : "—"}
              </p>
              <p className="text-[11px] text-[#7a7a80]">Mi promedio</p>
            </div>
          </div>
        </div>
      </div>

      {/* PESTAÑAS MINIMALISTAS DEL PERFIL */}
      <div className="max-w-[1120px] mx-auto px-6 mt-10">
        <div className="flex items-center justify-between border-b border-white/[0.07]">
          <div className="flex items-center gap-8">
            {(
              [
                { id: "vitrina", label: "Vitrina" },
                { id: "grupos", label: `Grupos (${groups.length})` },
                { id: "resenas", label: `Reseñas (${myReviews.length})` },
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

          <button
            type="button"
            onClick={() => setOnboardingOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 pb-3 text-[11px] text-[#7a7a80] hover:text-white transition-colors cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            Asistente de fotos y vitrina
          </button>
        </div>

        {/* TAB 1: VITRINA / MARCO DE PREFERIDOS */}
        {activeTab === "vitrina" && (
          <div className="mt-8 space-y-10">
            <section className="rounded-2xl border border-white/[0.09] bg-gradient-to-b from-[#1a1a1c] to-[#151517] p-6 sm:p-8 space-y-7">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.06] pb-5">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-[#f5c518]" />
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.22em] text-[#7a7a80]">
                      Marco de preferidos
                    </p>
                    <h2 className="text-base font-medium text-white">
                      {profile.showcaseTitle || "Mis preferidos"}
                    </h2>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPickerSearch("");
                      setShowcasePickerOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs px-3.5 py-1.5 rounded-md border border-white/15 text-[#e4e4e7] hover:bg-white hover:text-[#121212] transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Elegir juegos ({featuredGames.length}/6)
                  </button>
                  {myReviews.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setReviewPinPickerOpen(true)}
                      className="inline-flex items-center gap-1.5 text-xs px-3.5 py-1.5 rounded-md border border-white/10 text-[#a1a1a6] hover:text-white hover:border-white/25 transition-colors cursor-pointer"
                    >
                      <Pin className="w-3.5 h-3.5" />
                      Elegir reseñas
                    </button>
                  )}
                </div>
              </div>

              {/* Grilla simétrica de favoritos con reordenamiento */}
              {featuredGames.length === 0 ? (
                <div className="py-12 text-center space-y-3 border border-dashed border-white/10 rounded-xl">
                  <p className="text-xs text-[#8e8e93]">
                    Todavía no elegiste juegos para tu marco de preferidos.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerSearch("");
                      setShowcasePickerOpen(true);
                    }}
                    className="text-xs text-white underline underline-offset-4 cursor-pointer"
                  >
                    Elegir hasta 6 preferidos →
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-9">
                  {featuredGames.map((game, idx) => (
                    <div key={game.id} className="relative group/slot">
                      <GameCard game={game} showRatingAlways />
                      {/* Controles discretos de orden y quitar al pasar el mouse */}
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1 opacity-0 group-hover/slot:opacity-100 transition-opacity">
                        <span className="px-1.5 py-0.5 rounded bg-black/80 border border-white/10 text-[10px] text-[#c8c8cc] tabular-nums">
                          #{idx + 1}
                        </span>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => moveFeaturedGame(idx, -1)}
                            title="Mover a la izquierda"
                            className="w-6 h-6 rounded bg-black/80 border border-white/15 text-white flex items-center justify-center hover:bg-white hover:text-[#111111] cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {idx < featuredGames.length - 1 && (
                          <button
                            type="button"
                            onClick={() => moveFeaturedGame(idx, 1)}
                            title="Mover a la derecha"
                            className="w-6 h-6 rounded bg-black/80 border border-white/15 text-white flex items-center justify-center hover:bg-white hover:text-[#111111] cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleFeaturedGame(game.id)}
                          title="Quitar del marco"
                          className="w-6 h-6 rounded bg-black/80 border border-white/15 text-red-300 flex items-center justify-center hover:bg-red-500 hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Reseñas fijadas en la vitrina */}
              <div className="pt-6 border-t border-white/[0.06] space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-[#7a7a80] inline-flex items-center gap-1.5">
                    <Pin className="w-3 h-3" />
                    Reseñas destacadas en tu marco
                  </p>
                  <button
                    type="button"
                    onClick={() => setReviewPinPickerOpen(true)}
                    className="text-xs text-[#8e8e93] hover:text-white transition-colors cursor-pointer"
                  >
                    {featuredReviews.length > 0 ? "Cambiar fijadas" : "Fijar reseñas"} →
                  </button>
                </div>

                {featuredReviews.length === 0 ? (
                  <p className="text-xs text-[#6e6e73]">
                    {myReviews.length === 0
                      ? "Publicá una reseña en cualquier juego para poder fijarla acá."
                      : "Tocá 'Fijar reseñas' para exhibir tus mejores reseñas en este marco."}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {featuredReviews.map((rev) => {
                      const game = getGameById(rev.gameId);
                      return (
                        <div
                          key={rev.id}
                          className="rounded-lg border border-white/[0.07] bg-[#141414] p-4 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            {game ? (
                              <Link
                                href={`/juego/${game.slug}`}
                                className="text-xs font-medium text-white hover:underline truncate"
                              >
                                {game.title}
                              </Link>
                            ) : (
                              <span className="text-xs text-white">Juego</span>
                            )}
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-white tabular-nums shrink-0">
                              <Star className="w-3.5 h-3.5 text-[#f5c518] fill-[#f5c518]" />
                              {rev.rating}/10
                            </span>
                          </div>
                          {rev.title && (
                            <p className="text-xs font-medium text-[#d4d4d8]">{rev.title}</p>
                          )}
                          <p className="text-xs text-[#9e9ea4] line-clamp-3 leading-relaxed">
                            {rev.body}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* Acceso rápido a grupos desde la Vitrina */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-white">Resumen de tus grupos</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("grupos")}
                  className="text-xs text-[#8e8e93] hover:text-white cursor-pointer"
                >
                  Administrar grupos →
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {groups.map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => {
                      setActiveGroupId(grp.id);
                      setActiveTab("grupos");
                    }}
                    className="rounded-xl border border-white/[0.07] bg-[#181818] p-4 text-left hover:border-white/20 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-white truncate">{grp.name}</p>
                      {grp.isPublic ? (
                        <Globe className="w-3 h-3 text-[#6e6e73] shrink-0" />
                      ) : (
                        <Lock className="w-3 h-3 text-[#6e6e73] shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-[#7a7a80] mt-1 tabular-nums">
                      {grp.gameIds.length}{" "}
                      {grp.gameIds.length === 1 ? "juego" : "juegos"}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: GRUPOS PERSONALIZABLES */}
        {activeTab === "grupos" && (
          <section className="mt-8 space-y-7">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {groups.map((grp) => {
                  const active = activeGroup?.id === grp.id;
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => setActiveGroupId(grp.id)}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs transition-all cursor-pointer ${
                        active
                          ? "bg-white text-[#121212] font-medium"
                          : "bg-[#1a1a1a] text-[#a1a1a6] border border-white/[0.07] hover:text-white hover:border-white/20"
                      }`}
                    >
                      {!grp.isPublic && <Lock className="w-3 h-3 opacity-70" />}
                      <span>{grp.name}</span>
                      <span
                        className={`text-[11px] tabular-nums ${
                          active ? "text-[#555555]" : "text-[#6e6e73]"
                        }`}
                      >
                        {grp.gameIds.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditingGroupId(null);
                  setGroupName("");
                  setGroupDesc("");
                  setGroupIsPublic(true);
                  setNewGroupOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 transition-colors self-start sm:self-auto shrink-0 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Crear grupo
              </button>
            </div>

            {activeGroup && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-[#181818] px-5 py-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-medium text-white">{activeGroup.name}</h3>
                      <button
                        type="button"
                        onClick={() => toggleGroupVisibility(activeGroup.id)}
                        title="Cambiar privacidad del grupo"
                        className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-white/10 text-[#a1a1a6] hover:text-white hover:border-white/25 cursor-pointer"
                      >
                        {activeGroup.isPublic ? (
                          <>
                            <Globe className="w-2.5 h-2.5" /> Público
                          </>
                        ) : (
                          <>
                            <Lock className="w-2.5 h-2.5" /> Privado
                          </>
                        )}
                      </button>
                    </div>
                    {activeGroup.description && (
                      <p className="text-xs text-[#8e8e93] mt-0.5">
                        {activeGroup.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPickerSearch("");
                        setAddGamesToGroupOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/[0.08] text-xs text-white hover:bg-white hover:text-[#121212] transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Sumar juegos
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingGroupId(activeGroup.id);
                        setGroupName(activeGroup.name);
                        setGroupDesc(activeGroup.description);
                        setNewGroupOpen(true);
                      }}
                      title="Renombrar grupo"
                      className="p-2 rounded-md border border-white/10 text-[#a1a1a6] hover:text-white transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {!activeGroup.isDefault && (
                      <button
                        type="button"
                        onClick={() => {
                          deleteGroup(activeGroup.id);
                          setActiveGroupId(null);
                        }}
                        title="Eliminar grupo"
                        className="p-2 rounded-md border border-white/10 text-[#a1a1a6] hover:text-red-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {activeGroupGames.length === 0 ? (
                  <div className="py-16 text-center rounded-xl border border-dashed border-white/10 space-y-3">
                    <p className="text-sm text-[#7a7a80]">
                      Este grupo todavía no tiene juegos.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setPickerSearch("");
                        setAddGamesToGroupOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs text-white underline underline-offset-4 cursor-pointer"
                    >
                      Agregar juegos desde el catálogo
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-10">
                    {activeGroupGames.map((game) => (
                      <div key={game.id} className="relative">
                        <GameCard game={game} />
                        <button
                          type="button"
                          onClick={() => toggleGameInGroup(activeGroup.id, game.id)}
                          title={`Quitar de ${activeGroup.name}`}
                          className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/75 border border-white/15 text-[10px] text-[#d4d4d8] hover:text-red-300 hover:border-red-400/40 transition-colors cursor-pointer"
                        >
                          Quitar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: MIS RESEÑAS */}
        {activeTab === "resenas" && (
          <section className="mt-8 space-y-5">
            {myReviews.length === 0 ? (
              <div className="py-16 text-center rounded-xl border border-dashed border-white/10 space-y-3">
                <p className="text-sm text-[#7a7a80]">
                  Todavía no escribiste ninguna reseña.
                </p>
                <Link
                  href="/catalogo"
                  className="inline-flex text-xs text-white underline underline-offset-4"
                >
                  Explorar catálogo y puntuar un juego del 1 al 10 ★
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myReviews.map((rev) => {
                  const game = getGameById(rev.gameId);
                  const pinned = profile.featuredReviewIds.includes(rev.id);
                  return (
                    <div
                      key={rev.id}
                      className="rounded-xl border border-white/[0.07] bg-[#181818] p-5 space-y-3"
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
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-white">
                            <Star className="w-3.5 h-3.5 text-[#f5c518] fill-[#f5c518]" />
                            {rev.rating}/10
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleFeaturedReview(rev.id)}
                            title={pinned ? "Quitar de tu vitrina" : "Fijar en tu vitrina"}
                            className={`p-1 rounded transition-colors cursor-pointer ${
                              pinned ? "text-[#f5c518]" : "text-[#7a7a80] hover:text-white"
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteReview(rev.id)}
                            title="Eliminar reseña"
                            className="p-1 text-[#7a7a80] hover:text-red-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {rev.title && (
                        <p className="text-xs font-medium text-[#d4d4d8]">{rev.title}</p>
                      )}
                      <p className="text-xs text-[#a1a1a6] leading-relaxed whitespace-pre-line">
                        {rev.body}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* ASISTENTE DE BIENVENIDA (FOTOS + PORTADA + PREFERIDOS) */}
      {onboardingOpen && (
        <ProfileOnboardingModal onClose={() => setOnboardingOpen(false)} />
      )}

      {/* MODAL: EDITAR PERFIL COMPLETO (con presets + upload + encuadre) */}
      {editProfileOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditProfileOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-xl border border-white/10 bg-[#181818] p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-medium text-white">Personalizar perfil</h2>
              <button
                type="button"
                onClick={() => setEditProfileOpen(false)}
                className="text-[#7a7a80] hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-5">
              {/* Vista previa en vivo dentro de Editar perfil */}
              <div className="rounded-xl border border-white/[0.08] bg-[#121214] overflow-hidden">
                <div className="relative w-full aspect-[3/1] bg-[#1c1c20] overflow-hidden">
                  {bannerUrl ? (
                    <img
                      src={bannerUrl}
                      alt="Vista previa portada"
                      style={{ objectPosition: `50% ${bannerPosition}%` }}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-r from-[#1c1c20] via-[#25252b] to-[#16161a]" />
                  )}
                </div>
                <div className="px-4 pb-3 -mt-7 relative z-10 flex items-end gap-3">
                  <div className="w-14 h-14 rounded-full border-4 border-[#121214] bg-[#242428] overflow-hidden flex items-center justify-center shrink-0">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt="Vista previa avatar" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-lg font-medium text-white uppercase">
                        {(displayName || profile.displayName).charAt(0)}
                      </span>
                    )}
                  </div>
                  <div className="pb-0.5 min-w-0">
                    <p className="text-xs font-medium text-white truncate">
                      {displayName || profile.displayName}
                    </p>
                    <p className="text-[11px] text-[#8e8e93] truncate">
                      @{username || profile.username}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#a1a1a6] mb-1">Nombre visible</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-white/30"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#a1a1a6] mb-1">Usuario (@)</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""));
                      setUsernameOk(null);
                    }}
                    onBlur={async () => setUsernameOk(await checkUsernameAvailable(username))}
                    className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-white/30"
                  />
                  {usernameOk === false && (
                    <p className="text-[10px] text-red-400 mt-1">
                      Usuario no disponible o menor a 3 caracteres.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#a1a1a6] mb-1">Biografía</label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tus géneros favoritos, plataforma, gustos..."
                  className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-white/30 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs text-[#a1a1a6] mb-1">
                  Título de tu marco de destacados
                </label>
                <input
                  type="text"
                  value={showcaseTitle}
                  onChange={(e) => setShowcaseTitle(e.target.value)}
                  placeholder="Ej: Mis favoritos de siempre"
                  className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-white/30"
                />
              </div>

              {/* Avatar */}
              <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
                <label className="block text-xs text-[#a1a1a6]">
                  Foto de perfil (subir archivo, pegar URL o elegir preset)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-white/15 text-xs text-[#ededed] hover:bg-white/10 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    Subir
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, "avatar")}
                    />
                  </label>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {AVATAR_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setAvatarUrl(p.url)}
                      title={p.label}
                      className={`w-9 h-9 rounded-full overflow-hidden border-2 shrink-0 cursor-pointer ${
                        avatarUrl === p.url ? "border-white" : "border-white/10 opacity-75 hover:opacity-100"
                      }`}
                    >
                      <img src={p.url} alt={p.label} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Portada alargada */}
              <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
                <label className="block text-xs text-[#a1a1a6]">
                  Portada alargada 3:1 (subir archivo, pegar URL o elegir preset)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={bannerUrl}
                    onChange={(e) => setBannerUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-white/15 text-xs text-[#ededed] hover:bg-white/10 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    Subir
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, "banner")}
                    />
                  </label>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {BANNER_PRESETS.slice(0, 4).map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setBannerUrl(p.url)}
                      className={`aspect-video rounded overflow-hidden border cursor-pointer ${
                        bannerUrl === p.url ? "border-white" : "border-white/10 opacity-75 hover:opacity-100"
                      }`}
                    >
                      <img src={p.url} alt={p.label} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
                {bannerUrl && (
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-[#7a7a80]">Encuadre vertical</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={bannerPosition}
                      onChange={(e) => setBannerPosition(Number(e.target.value))}
                      className="flex-1 accent-white cursor-pointer"
                    />
                    <span className="text-[11px] text-[#7a7a80] tabular-nums w-8 text-right">
                      {bannerPosition}%
                    </span>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditProfileOpen(false)}
                  className="px-4 py-2 text-xs text-[#a1a1a6] hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 cursor-pointer"
                >
                  Guardar cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREAR O RENOMBRAR GRUPO */}
      {newGroupOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setNewGroupOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-white/10 bg-[#181818] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-medium text-white">
                {editingGroupId ? "Editar grupo" : "Nuevo grupo de juegos"}
              </h2>
              <button
                type="button"
                onClick={() => setNewGroupOpen(false)}
                className="text-[#7a7a80] hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateOrRenameGroup} className="space-y-4">
              <div>
                <label className="block text-xs text-[#a1a1a6] mb-1">
                  Nombre del grupo *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Ej: Multijugador, Terror coop, Joyas indie..."
                  className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-white/30"
                />
              </div>

              <div>
                <label className="block text-xs text-[#a1a1a6] mb-1">
                  Descripción breve (opcional)
                </label>
                <input
                  type="text"
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  placeholder="Para qué usás este grupo..."
                  className="w-full bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-white/30"
                />
              </div>

              {!editingGroupId && (
                <label className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#141414] px-3.5 py-2.5 cursor-pointer">
                  <div>
                    <p className="text-xs text-white">Visible en mi perfil público</p>
                    <p className="text-[11px] text-[#7a7a80]">
                      Otros usuarios podrán ver este grupo al visitar tu perfil
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={groupIsPublic}
                    onChange={(e) => setGroupIsPublic(e.target.checked)}
                    className="accent-white w-4 h-4"
                  />
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewGroupOpen(false)}
                  className="px-4 py-2 text-xs text-[#a1a1a6] hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 cursor-pointer"
                >
                  {editingGroupId ? "Guardar" : "Crear grupo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PERSONALIZAR MARCO DE JUEGOS PREFERIDOS (hasta 6) */}
      {showcasePickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowcasePickerOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-xl border border-white/10 bg-[#181818] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-medium text-white">
                  Elegí tus juegos preferidos (máx. 6)
                </h2>
                <p className="text-xs text-[#7a7a80]">
                  Seleccionados: {profile.featuredGameIds.length} / 6
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowcasePickerOpen(false)}
                className="text-[#7a7a80] hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              value={pickerSearch}
              onChange={(e) => setPickerSearch(e.target.value)}
              placeholder="Buscar juego..."
              className="w-full bg-[#121212] border border-white/10 rounded-md px-3.5 py-2 text-sm text-white mb-4 focus:outline-none focus:border-white/30"
            />

            <div className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
              {pickerFilteredGames.map((game) => {
                const selected = profile.featuredGameIds.includes(game.id);
                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => toggleFeaturedGame(game.id)}
                    className={`w-full flex items-center gap-3 p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      selected
                        ? "border-[#f5c518]/40 bg-[#f5c518]/10 text-white"
                        : "border-white/[0.06] bg-[#141414] text-[#c8c8cc] hover:border-white/20"
                    }`}
                  >
                    <div className="w-16 aspect-video rounded overflow-hidden shrink-0">
                      <GameImage
                        src={game.image}
                        alt={game.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="flex-1 text-xs font-medium truncate">
                      {game.title}
                    </span>
                    <span
                      className={`w-5 h-5 rounded flex items-center justify-center border ${
                        selected
                          ? "bg-[#f5c518] border-[#f5c518] text-[#111111]"
                          : "border-white/20"
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: FIJAR RESEÑAS EN LA VITRINA */}
      {reviewPinPickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setReviewPinPickerOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-white/10 bg-[#181818] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-medium text-white">
                  Reseñas fijadas en tu vitrina (máx. 4)
                </h2>
                <p className="text-xs text-[#7a7a80]">
                  Fijadas: {profile.featuredReviewIds.length} / 4
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewPinPickerOpen(false)}
                className="text-[#7a7a80] hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {myReviews.length === 0 ? (
              <p className="text-xs text-[#7a7a80] py-6 text-center">
                Todavía no publicaste reseñas. Escribí alguna en cualquier juego para poder fijarla acá.
              </p>
            ) : (
              <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                {myReviews.map((rev) => {
                  const game = getGameById(rev.gameId);
                  const pinned = profile.featuredReviewIds.includes(rev.id);
                  return (
                    <button
                      key={rev.id}
                      type="button"
                      onClick={() => toggleFeaturedReview(rev.id)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        pinned
                          ? "border-[#f5c518]/40 bg-[#f5c518]/10"
                          : "border-white/[0.06] bg-[#141414] hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-white truncate">
                          {game?.title ?? "Juego"}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-white">
                          <Star className="w-3 h-3 text-[#f5c518] fill-[#f5c518]" />
                          {rev.rating}/10
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9e9ea4] line-clamp-2 mt-1">
                        {rev.body}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: SUMAR JUEGOS AL GRUPO ACTIVO */}
      {addGamesToGroupOpen && activeGroup && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setAddGamesToGroupOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-xl border border-white/10 bg-[#181818] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-[#7a7a80]">
                  Grupo: {activeGroup.name}
                </p>
                <h2 className="text-base font-medium text-white">
                  Agregar o quitar juegos
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAddGamesToGroupOpen(false)}
                className="text-[#7a7a80] hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              value={pickerSearch}
              onChange={(e) => setPickerSearch(e.target.value)}
              placeholder="Buscar juego del catálogo..."
              className="w-full bg-[#121212] border border-white/10 rounded-md px-3.5 py-2 text-sm text-white mb-4 focus:outline-none focus:border-white/30"
            />

            <div className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
              {pickerFilteredGames.map((game) => {
                const included = activeGroup.gameIds.includes(game.id);
                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => toggleGameInGroup(activeGroup.id, game.id)}
                    className={`w-full flex items-center gap-3 p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      included
                        ? "border-white/30 bg-white/[0.08] text-white"
                        : "border-white/[0.06] bg-[#141414] text-[#c8c8cc] hover:border-white/20"
                    }`}
                  >
                    <div className="w-16 aspect-video rounded overflow-hidden shrink-0">
                      <GameImage
                        src={game.image}
                        alt={game.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="flex-1 text-xs font-medium truncate">
                      {game.title}
                    </span>
                    <span
                      className={`w-5 h-5 rounded flex items-center justify-center border ${
                        included
                          ? "bg-white border-white text-[#111111]"
                          : "border-white/20"
                      }`}
                    >
                      {included && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PerfilPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-[1120px] mx-auto px-6 py-24 text-center text-xs text-[#7a7a80]">
          Cargando perfil...
        </div>
      }
    >
      <PerfilContent />
    </Suspense>
  );
}
