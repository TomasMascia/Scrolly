"use client";

import React, { memo, useEffect, useState } from "react";
import { Gamepad2 } from "lucide-react";

interface GameImageProps {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
  /** Opcional: slug del juego para activar respaldo automático DB -> Steam -> Xbox -> PlayStation */
  fallbackSlug?: string;
  /** Opcional: título alternativo si `alt` no coincide con el título del juego */
  fallbackTitle?: string;
}

const CLIENT_COVER_CACHE = new Map<string, string | null>();
const IN_FLIGHT_COVERS = new Map<string, Promise<string | null>>();

function fetchFallbackCover(title: string, slug?: string): Promise<string | null> {
  const key = `${slug || title.toLowerCase()}`;
  if (CLIENT_COVER_CACHE.has(key)) {
    return Promise.resolve(CLIENT_COVER_CACHE.get(key) ?? null);
  }

  // Revisar caché de sesión para evitar repetir llamadas entre recargas
  if (typeof window !== "undefined") {
    try {
      const stored = sessionStorage.getItem(`scrolly_cover_${key}`);
      if (stored) {
        CLIENT_COVER_CACHE.set(key, stored);
        return Promise.resolve(stored);
      }
    } catch {
      // ignore
    }
  }

  const existing = IN_FLIGHT_COVERS.get(key);
  if (existing) return existing;

  const params = new URLSearchParams({ title });
  if (slug) params.set("slug", slug);

  const req = fetch(`/api/game-cover?${params.toString()}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((data: { url?: string | null } | null) => {
      const url = data?.url ?? null;
      if (url) {
        CLIENT_COVER_CACHE.set(key, url);
        try {
          sessionStorage.setItem(`scrolly_cover_${key}`, url);
        } catch {
          // ignore
        }
      } else {
        CLIENT_COVER_CACHE.set(key, null);
      }
      return url;
    })
    .catch(() => null)
    .finally(() => {
      IN_FLIGHT_COVERS.delete(key);
    });

  IN_FLIGHT_COVERS.set(key, req);
  return req;
}

export const GameImage = memo(function GameImage({
  src,
  alt,
  className = "",
  priority = false,
  fallbackSlug,
  fallbackTitle,
}: GameImageProps) {
  // Prioridad 1: siempre la imagen de nuestra base de datos (src)
  const [activeSrc, setActiveSrc] = useState<string>(src);
  const [triedExternal, setTriedExternal] = useState(false);
  const [failed, setFailed] = useState(false);

  const lookupTitle = fallbackTitle || alt;

  useEffect(() => {
    setActiveSrc(src);
    setTriedExternal(false);
    setFailed(false);
  }, [src, fallbackSlug, lookupTitle]);

  // Si en nuestra DB vino vacía la URL `image`, pedir automáticamente Steam -> Xbox -> PlayStation
  useEffect(() => {
    if (activeSrc || triedExternal || !lookupTitle) return;
    let active = true;
    setTriedExternal(true);
    fetchFallbackCover(lookupTitle, fallbackSlug).then((resolved) => {
      if (!active) return;
      if (resolved) setActiveSrc(resolved);
      else setFailed(true);
    });
    return () => {
      active = false;
    };
  }, [activeSrc, triedExternal, lookupTitle, fallbackSlug]);

  const handleError = () => {
    // Si falló la URL de nuestra DB, intentar respaldo automático Steam -> Xbox -> PlayStation
    if (!triedExternal && lookupTitle) {
      setTriedExternal(true);
      fetchFallbackCover(lookupTitle, fallbackSlug).then((resolved) => {
        if (resolved && resolved !== activeSrc) {
          setActiveSrc(resolved);
        } else {
          setFailed(true);
        }
      });
      return;
    }
    setFailed(true);
  };

  if (failed || (!activeSrc && triedExternal)) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#232326] via-[#1a1a1d] to-[#121214] text-[#7a7a82] select-none ${className}`}
      >
        <Gamepad2 className="w-7 h-7 mb-2 opacity-50" strokeWidth={1.5} />
        <span className="text-xs px-4 text-center line-clamp-2 opacity-80">{alt}</span>
      </div>
    );
  }

  if (!activeSrc) {
    return <div className={`bg-[#1a1a1d] animate-pulse ${className}`} />;
  }

  // Asegurar centrado limpio (object-center) siempre que se use object-cover
  const finalClass =
    className.includes("object-cover") && !className.includes("object-[") && !className.includes("object-center")
      ? `${className} object-center`
      : className;

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      onError={handleError}
      className={finalClass}
    />
  );
});
