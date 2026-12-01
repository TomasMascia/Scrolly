"use client";

import React, { useState } from "react";
import { Upload, X } from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";

interface ProfileEditModalProps {
  onClose: () => void;
}

export function ProfileEditModal({ onClose }: ProfileEditModalProps) {
  const {
    profile,
    updateProfile,
    uploadProfileMedia,
    deleteProfileMediaUrl,
    checkUsernameAvailable,
  } = useScrolly();

  const [displayName, setDisplayName] = useState(profile?.displayName ?? "");
  const [username, setUsername] = useState(profile?.username ?? "");
  const [usernameOk, setUsernameOk] = useState<boolean | null>(null);
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [showcaseTitle, setShowcaseTitle] = useState(
    profile?.showcaseTitle || "Mis preferidos"
  );
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl || "");
  const [bannerUrl, setBannerUrl] = useState(profile?.bannerUrl || "");
  const [bannerPosition, setBannerPosition] = useState(profile?.bannerPosition ?? 50);
  const [uploadingKind, setUploadingKind] = useState<"avatar" | "banner" | null>(null);
  const [saving, setSaving] = useState(false);
  const [tempUploadedUrls, setTempUploadedUrls] = useState<string[]>([]);

  if (!profile) return null;

  const handleCloseWithoutSaving = async () => {
    const toCleanup = [...tempUploadedUrls];
    setTempUploadedUrls([]);
    onClose();
    for (const url of toCleanup) {
      await deleteProfileMediaUrl(url);
    }
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: "avatar" | "banner"
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingKind(kind);
    const res = await uploadProfileMedia(file, kind);
    setUploadingKind(null);
    if (res.url) {
      setTempUploadedUrls((prev) => [...prev, res.url!]);
      if (kind === "avatar") setAvatarUrl(res.url);
      else setBannerUrl(res.url);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const nextAvatar = avatarUrl.trim() || null;
    const nextBanner = bannerUrl.trim() || null;

    const res = await updateProfile({
      displayName: displayName.trim() || profile.displayName,
      username: username.trim() || profile.username,
      bio: bio.trim(),
      showcaseTitle: showcaseTitle.trim() || "Mis preferidos",
      avatarUrl: nextAvatar,
      bannerUrl: nextBanner,
      bannerPosition,
    });
    setSaving(false);

    if (!res.error) {
      const unusedTemps = tempUploadedUrls.filter(
        (u) => u !== nextAvatar && u !== nextBanner
      );
      setTempUploadedUrls([]);
      onClose();
      for (const url of unusedTemps) {
        await deleteProfileMediaUrl(url);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={handleCloseWithoutSaving}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-white/10 bg-[#181818] p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-medium text-white">Personalizar perfil</h2>
          <button
            type="button"
            onClick={handleCloseWithoutSaving}
            className="text-[#7a7a80] hover:text-white p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Vista previa en vivo */}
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
                  <img
                    src={avatarUrl}
                    alt="Vista previa avatar"
                    className="w-full h-full object-cover"
                  />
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
            <div className="flex items-center justify-between">
              <label className="block text-xs text-[#a1a1a6]">
                Foto de perfil (se comprime y reemplaza la anterior)
              </label>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarUrl("")}
                  className="text-[11px] text-red-300 hover:text-red-200 cursor-pointer"
                >
                  Quitar foto
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="Pegá un link https://..."
                className="flex-1 bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-xs text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-white/15 text-xs text-[#ededed] hover:bg-white/10 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                {uploadingKind === "avatar" ? "Subiendo..." : "Subir"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e, "avatar")}
                />
              </label>
            </div>
          </div>

          {/* Portada alargada */}
          <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
            <div className="flex items-center justify-between">
              <label className="block text-xs text-[#a1a1a6]">
                Portada alargada 3:1 (desde tu PC o link HTTP)
              </label>
              {bannerUrl && (
                <button
                  type="button"
                  onClick={() => setBannerUrl("")}
                  className="text-[11px] text-red-300 hover:text-red-200 cursor-pointer"
                >
                  Quitar portada
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="url"
                value={bannerUrl}
                onChange={(e) => setBannerUrl(e.target.value)}
                placeholder="Pegá un link https://..."
                className="flex-1 bg-[#121212] border border-white/10 rounded-md px-3 py-2 text-xs text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-white/15 text-xs text-[#ededed] hover:bg-white/10 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                {uploadingKind === "banner" ? "Subiendo..." : "Subir"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e, "banner")}
                />
              </label>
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
              onClick={handleCloseWithoutSaving}
              className="px-4 py-2 text-xs text-[#a1a1a6] hover:text-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || uploadingKind !== null}
              className="px-5 py-2 rounded-md bg-white text-[#121212] text-xs font-medium hover:bg-neutral-200 disabled:opacity-40 cursor-pointer"
            >
              {saving ? "Guardando..." : "Guardar cambios"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
