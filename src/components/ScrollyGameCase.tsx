"use client";

import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Disc3, Maximize2, Rotate3d, RotateCcw, Star, X } from "lucide-react";
import { PlatformIcon, type PlatformBrand } from "@/components/PlatformIcon";

export interface ScrollyGameCaseRatings {
  scrollyAvg: number;
  scrollyCount: number;
  playstation?: { ratingOutOf5: number | null; ratingCount: number } | null;
  steam?: { ratingPercent: number | null; ratingText?: string | null } | null;
  xbox?: { ratingOutOf5: number | null; ratingCount: number } | null;
  epic?: { ratingOutOf5?: number | null } | null;
  metacritic?: { score: number } | null;
}

export interface ScrollyGameCaseProps {
  src: string;
  title: string;
  genres: string[];
  description?: string | null;
  banner?: string | null;
  fallbackImage?: string | null;
  screenshots?: string[];
  ratings: ScrollyGameCaseRatings;
  developer?: string | null;
  releaseDate?: string | null;
  platforms?: string[];
  onError?: () => void;
}

interface OrbitBoxProps {
  src: string;
  title: string;
  genres: string[];
  description?: string | null;
  backPhotos: string[];
  ratings: ScrollyGameCaseRatings;
  developer?: string | null;
  releaseDate?: string | null;
  platforms?: string[];
  zoomed?: boolean;
  initialAngle?: { rx: number; ry: number };
  resetSignal?: number;
  onTap?: (currentAngle: { rx: number; ry: number }) => void;
  onError?: () => void;
}

const OrbitBox = memo(function OrbitBox({
  src,
  title,
  genres,
  description,
  backPhotos,
  ratings,
  developer,
  releaseDate,
  platforms,
  zoomed = false,
  initialAngle,
  resetSignal = 0,
  onTap,
  onError,
}: OrbitBoxProps) {
  const rotatorRef = useRef<HTMLDivElement | null>(null);
  const frontSheenRef = useRef<HTMLDivElement | null>(null);
  const backSheenRef = useRef<HTMLDivElement | null>(null);
  const [grabbing, setGrabbing] = useState(false);

  // Estado mutable en ref + batching por requestAnimationFrame (100% GPU compositor, 0 re-rasterización)
  const stateRef = useRef({
    rx: initialAngle?.rx ?? 2,
    ry: initialAngle?.ry ?? (zoomed ? -14 : -12),
    vx: 0,
    vy: 0,
    dragging: false,
    movedDist: 0,
    lastX: 0,
    lastY: 0,
    pointerId: -1,
    rafId: 0,
    dirty: false,
  });

  const applyTransform = () => {
    const el = rotatorRef.current;
    if (!el) return;
    const { rx, ry } = stateRef.current;
    el.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;

    // Solo movemos transform (translate3d) en una capa ya rasterizada -> 100% GPU, cero repintado CPU
    const normSin = Math.sin((ry * Math.PI) / 180);
    const shiftX = normSin * 28;
    const shiftY = -rx * 0.45;
    if (frontSheenRef.current) {
      frontSheenRef.current.style.transform = `translate3d(${shiftX.toFixed(1)}%, ${shiftY.toFixed(1)}%, 0)`;
    }
    if (backSheenRef.current) {
      backSheenRef.current.style.transform = `translate3d(${(-shiftX).toFixed(1)}%, ${shiftY.toFixed(1)}%, 0)`;
    }
  };

  const scheduleDraw = () => {
    const st = stateRef.current;
    if (st.dirty) return;
    st.dirty = true;
    st.rafId = requestAnimationFrame(() => {
      st.dirty = false;
      applyTransform();
    });
  };

  useEffect(() => {
    applyTransform();
    return () => {
      if (stateRef.current.rafId) cancelAnimationFrame(stateRef.current.rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Volver suave al frente al tocar "Centrar"
  useEffect(() => {
    if (resetSignal === 0) return;
    const st = stateRef.current;
    if (st.rafId) cancelAnimationFrame(st.rafId);
    st.dirty = false;
    st.vx = 0;
    st.vy = 0;
    const targetRx = 2;
    const targetRy = -14;
    const currentTurns = Math.round((st.ry - targetRy) / 360);
    const closestTargetRy = targetRy + currentTurns * 360;

    const animateReset = () => {
      st.rx += (targetRx - st.rx) * 0.16;
      st.ry += (closestTargetRy - st.ry) * 0.16;
      applyTransform();
      if (
        Math.abs(targetRx - st.rx) > 0.15 ||
        Math.abs(closestTargetRy - st.ry) > 0.15
      ) {
        st.rafId = requestAnimationFrame(animateReset);
      } else {
        st.rx = targetRx;
        st.ry = targetRy;
        applyTransform();
        st.rafId = 0;
      }
    };
    st.rafId = requestAnimationFrame(animateReset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal]);

  const startInertia = () => {
    const st = stateRef.current;
    if (st.rafId) cancelAnimationFrame(st.rafId);
    st.dirty = false;

    const step = () => {
      if (st.dragging) return;
      st.ry += st.vy;
      st.rx = Math.max(-36, Math.min(36, st.rx + st.vx));
      st.vy *= 0.91;
      st.vx *= 0.88;
      applyTransform();

      if (Math.abs(st.vy) > 0.08 || Math.abs(st.vx) > 0.05) {
        st.rafId = requestAnimationFrame(step);
      } else {
        st.vy = 0;
        st.vx = 0;
        st.rafId = 0;
      }
    };
    st.rafId = requestAnimationFrame(step);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.stopPropagation();
    const st = stateRef.current;
    if (st.rafId) {
      cancelAnimationFrame(st.rafId);
      st.rafId = 0;
    }
    st.dirty = false;
    st.dragging = true;
    st.movedDist = 0;
    st.vx = 0;
    st.vy = 0;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.pointerId = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setGrabbing(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    if (!st.dragging || st.pointerId !== e.pointerId) return;

    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.movedDist += Math.hypot(dx, dy);

    const sensitivity = zoomed ? 0.52 : 0.7;
    const deltaY = dx * sensitivity;
    const deltaX = -dy * (sensitivity * 0.52);

    st.ry += deltaY;
    st.rx = Math.max(-36, Math.min(36, st.rx + deltaX));
    // Promediar velocidad suavemente para inercia limpia en mouse de 500-1000Hz
    st.vy = st.vy * 0.55 + deltaY * 0.45;
    st.vx = st.vx * 0.55 + deltaX * 0.45;

    scheduleDraw();
  };

  const finishPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    if (!st.dragging || st.pointerId !== e.pointerId) return;
    st.dragging = false;
    setGrabbing(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (st.movedDist < 6) {
      onTap?.({ rx: st.rx, ry: st.ry });
      return;
    }

    startInertia();
  };

  const depth = zoomed ? 34 : 24;
  const halfDepth = depth / 2;

  return (
    <div style={{ perspective: "1300px" }} className="w-full select-none">
      <div
        ref={rotatorRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        style={{
          transformStyle: "preserve-3d",
          touchAction: "none",
        }}
        className={`relative w-full will-change-transform ${
          grabbing ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {/* ================= CARA 1: FRENTE (PORTADA) ================= */}
        <div
          style={{
            transform: `translateZ(${halfDepth}px)`,
            backfaceVisibility: "hidden",
            WebkitBackfaceVisibility: "hidden",
          }}
          className="relative w-full"
        >
          <div
            className="relative rounded-l-[4px] rounded-r-[10px] pt-[9px] pr-[10px] pb-[8px] pl-0 overflow-hidden"
            style={{
              background:
                "linear-gradient(155deg, #2d80ff 0%, #1054d6 38%, #0b40b2 74%, #1c6cf2 100%)",
              boxShadow:
                "inset 0 1px 0 rgba(190,224,255,0.6), inset -1px 0 0 rgba(155,205,255,0.38)",
            }}
          >
            {/* Borde superior translúcido Blu-ray */}
            <div className="pointer-events-none absolute top-0 left-0 right-0 h-[9px] flex items-center justify-between px-4">
              <div className="w-9 h-[2px] rounded-full bg-white/35" />
              <div className="w-16 h-[2.5px] rounded-full bg-[#06225e]/45" />
              <div className="w-7 h-[2px] rounded-full bg-white/30" />
            </div>

            {/* Canto derecho translúcido con muescas */}
            <div className="pointer-events-none absolute top-[9px] bottom-[8px] right-0 w-[10px] bg-gradient-to-r from-[#09399c] via-[#2a82ff]/80 to-[#68b0ff]/70 border-l border-[#041d52]/40">
              <div className="absolute top-[22%] right-[1px] w-[5.5px] h-7 rounded-full bg-[#041d57]/60" />
              <div className="absolute bottom-[22%] right-[1px] w-[5.5px] h-7 rounded-full bg-[#041d57]/60" />
              <div className="absolute inset-y-2 right-[1.5px] w-[1.5px] rounded-full bg-white/45" />
            </div>

            {/* Borde inferior */}
            <div className="pointer-events-none absolute bottom-0 left-1 right-2 h-[8px] flex items-center justify-center">
              <div className="w-3/4 h-[1.5px] rounded-full bg-sky-200/35" />
            </div>

            {/* Carátula frontal */}
            <div className="relative rounded-[2px] overflow-hidden bg-[#101114]">
              {/* Cabecera blanca estilo PS5 */}
              <div
                className={`relative flex items-center ${
                  zoomed ? "px-5 py-3.5" : "px-3.5 py-2.5"
                }`}
                style={{
                  background:
                    "linear-gradient(90deg, #cfd5df 0%, #f1f3f7 6%, #ffffff 28%, #f8f9fc 86%, #e7ebf2 100%)",
                }}
              >
                <div className="flex items-center gap-2.5">
                  <svg
                    viewBox="0 0 28 22"
                    className={`${
                      zoomed ? "w-[28px] h-[23px]" : "w-[22px] h-[18px]"
                    } text-[#111318] shrink-0`}
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M14.5 2.5C10.5 2.5 8 4.4 8 7.1c0 2.6 2.1 3.9 5.9 4.7l1.8.4c2.4.5 3.3 1.2 3.3 2.3 0 1.4-1.5 2.4-4 2.4-2.8 0-4.9-.9-6.6-2.2l-2 2.4c2.1 1.7 5 2.6 8.5 2.6 4.7 0 7.6-2.1 7.6-5.3 0-2.7-2-4.1-6.1-5l-1.8-.4c-2.1-.5-3-1.1-3-2.1 0-1.2 1.2-2 3.2-2 2.2 0 4 .7 5.4 1.7l1.9-2.3C20.2 3.1 17.7 2.5 14.5 2.5Z"
                      fill="currentColor"
                    />
                    <path
                      d="M2.5 15.8c2.6-1.1 5.1-1.3 7.3-.9"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                    />
                    <path
                      d="M18.2 6.8c2.3-.5 4.8-.3 7.3.8"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                    />
                  </svg>

                  <div className="flex items-start gap-0.5">
                    <span
                      className={`${
                        zoomed ? "text-[18px]" : "text-[14px]"
                      } font-semibold tracking-[0.22em] text-[#111318] leading-none`}
                      style={{
                        transform: "scaleX(1.06)",
                        transformOrigin: "left center",
                      }}
                    >
                      SCROLLY
                    </span>
                    <span
                      className={`${
                        zoomed ? "text-[8px]" : "text-[6px]"
                      } font-semibold text-[#3f4450] leading-none mt-[1px]`}
                    >
                      ™
                    </span>
                  </div>
                </div>
              </div>

              <div className="h-[1.5px] w-full bg-[#153678]" />
              <div
                className={`${
                  zoomed ? "py-[4.5px]" : "py-[3px]"
                } px-3 flex items-center justify-center border-b border-black/20`}
                style={{
                  background:
                    "linear-gradient(180deg, #eff1f5 0%, #dfe3ea 55%, #cfd4de 100%)",
                }}
              >
                <span
                  className={`${
                    zoomed ? "text-[9px]" : "text-[7px]"
                  } font-semibold uppercase tracking-[0.34em] text-[#434a58] leading-none`}
                >
                  SCROLLY EDITION
                </span>
              </div>

              <div className="relative aspect-[10/11] w-full overflow-hidden bg-[#121215]">
                <img
                  src={src}
                  alt={`Caja física de ${title}`}
                  draggable={false}
                  decoding="async"
                  onError={onError}
                  className="w-full h-full object-cover object-center pointer-events-none"
                />
              </div>

              {/* Curvatura del lomo izquierdo */}
              <div
                className="pointer-events-none absolute inset-y-0 left-0 w-[16px]"
                style={{
                  background:
                    "linear-gradient(90deg, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.14) 32%, rgba(255,255,255,0.22) 52%, rgba(0,0,0,0.1) 66%, transparent 100%)",
                }}
              />

              {/* Brillo plástico pre-rasterizado (se mueve con translate3d en GPU, 0 costo CPU) */}
              <div
                ref={frontSheenRef}
                className="pointer-events-none absolute -inset-1/3 will-change-transform"
                style={{
                  background:
                    "radial-gradient(circle at 50% 40%, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.05) 32%, transparent 62%)",
                }}
              />
            </div>
          </div>
        </div>

        {/* ================= CARA 2: DORSO (CONTRAPORTADA) ================= */}
        <div
          style={{
            transform: `rotateY(180deg) translateZ(${halfDepth}px)`,
            backfaceVisibility: "hidden",
            WebkitBackfaceVisibility: "hidden",
          }}
          className="absolute inset-0 w-full h-full"
        >
          <div
            className="relative w-full h-full rounded-r-[4px] rounded-l-[10px] pt-[9px] pl-[10px] pb-[8px] pr-0 overflow-hidden"
            style={{
              background:
                "linear-gradient(205deg, #2d80ff 0%, #1054d6 38%, #0b40b2 74%, #1c6cf2 100%)",
              boxShadow:
                "inset 0 1px 0 rgba(190,224,255,0.6), inset 1px 0 0 rgba(155,205,255,0.38)",
            }}
          >
            <div className="pointer-events-none absolute top-0 left-0 right-0 h-[9px] flex items-center justify-between px-4">
              <div className="w-7 h-[2px] rounded-full bg-white/30" />
              <div className="w-16 h-[2.5px] rounded-full bg-[#06225e]/45" />
              <div className="w-9 h-[2px] rounded-full bg-white/35" />
            </div>

            <div className="pointer-events-none absolute top-[9px] bottom-[8px] left-0 w-[10px] bg-gradient-to-l from-[#09399c] via-[#2a82ff]/80 to-[#68b0ff]/70 border-r border-[#041d52]/40">
              <div className="absolute top-[22%] left-[1px] w-[5.5px] h-7 rounded-full bg-[#041d57]/60" />
              <div className="absolute bottom-[22%] left-[1px] w-[5.5px] h-7 rounded-full bg-[#041d57]/60" />
              <div className="absolute inset-y-2 left-[1.5px] w-[1.5px] rounded-full bg-white/45" />
            </div>

            <div className="pointer-events-none absolute bottom-0 left-2 right-1 h-[8px] flex items-center justify-center">
              <div className="w-3/4 h-[1.5px] rounded-full bg-sky-200/35" />
            </div>

            {/* Papel de la contraportada (degradado liviano sin imagen extra de fondo) */}
            <div
              className="relative w-full h-full rounded-[2px] overflow-hidden flex flex-col justify-between"
              style={{
                background:
                  "linear-gradient(170deg, #131827 0%, #101218 45%, #0b0c10 100%)",
              }}
            >
              {/* Cabecera trasera */}
              <div className="relative z-10 shrink-0">
                <div
                  className={`flex items-center justify-between ${
                    zoomed ? "px-4 py-2.5" : "px-3 py-1.5"
                  }`}
                  style={{
                    background:
                      "linear-gradient(90deg, #e7ebf2 0%, #ffffff 35%, #f1f3f7 92%, #cfd5df 100%)",
                  }}
                >
                  <span
                    className={`${
                      zoomed ? "text-[11px]" : "text-[8.5px]"
                    } font-bold tracking-[0.22em] text-[#111318]`}
                  >
                    SCROLLY™
                  </span>
                  <span
                    className={`${
                      zoomed ? "text-[9px]" : "text-[7px]"
                    } font-medium uppercase tracking-[0.14em] text-[#454d5d] truncate max-w-[60%]`}
                  >
                    {genres.slice(0, 2).join(" · ") || "VIDEOJUEGO"}
                  </span>
                </div>
                <div className="h-[1.5px] w-full bg-[#153678]" />
              </div>

              {/* Contenido trasero: Título + Clasificaciones (2 columnas de 3) + Descripción + 3 Fotos */}
              <div
                className={`relative z-10 flex-1 min-h-0 flex flex-col justify-between overflow-hidden ${
                  zoomed ? "p-3.5 gap-2.5" : "p-2 gap-1.5"
                }`}
              >
                <div className="min-w-0 shrink-0">
                  <h3
                    className={`${
                      zoomed ? "text-[15px]" : "text-[10.5px]"
                    } font-semibold text-white tracking-tight leading-tight truncate`}
                  >
                    {title}
                  </h3>
                  {(developer || releaseDate) && (
                    <p
                      className={`${
                        zoomed ? "text-[9.5px]" : "text-[7px]"
                      } text-[#9aa3b5] mt-0.5 truncate`}
                    >
                      {[developer, releaseDate].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>

                {/* Clasificaciones dinámicas: Scrolly siempre visible + solo plataformas disponibles */}
                {(() => {
                  const items: Array<{
                    key: string;
                    brand?: PlatformBrand;
                    label: string;
                    labelClass: string;
                    value: string;
                    highlight?: boolean;
                  }> = [
                    {
                      key: "scrolly",
                      label: "Scrolly",
                      labelClass: "text-[#a5aec0]",
                      value: ratings.scrollyAvg > 0 ? `${ratings.scrollyAvg.toFixed(1)}/10` : "—",
                      highlight: true,
                    },
                  ];

                  if (ratings.playstation?.ratingOutOf5) {
                    items.push({
                      key: "ps",
                      brand: "playstation",
                      label: "PlayStation",
                      labelClass: "text-[#c8cdd8]",
                      value: `${ratings.playstation.ratingOutOf5.toFixed(1)}/5`,
                    });
                  }

                  if (ratings.steam?.ratingPercent) {
                    items.push({
                      key: "steam",
                      brand: "steam",
                      label: "Steam",
                      labelClass: "text-[#c8cdd8]",
                      value: `${ratings.steam.ratingPercent}% pos.`,
                    });
                  }

                  if (ratings.xbox?.ratingOutOf5) {
                    items.push({
                      key: "xbox",
                      brand: "xbox",
                      label: "Xbox",
                      labelClass: "text-[#c8cdd8]",
                      value: `${ratings.xbox.ratingOutOf5.toFixed(1)}/5`,
                    });
                  }

                  if (ratings.epic?.ratingOutOf5) {
                    items.push({
                      key: "epic",
                      brand: "epic",
                      label: "Epic Games",
                      labelClass: "text-[#c8cdd8]",
                      value: `${ratings.epic.ratingOutOf5.toFixed(1)}/5`,
                    });
                  }

                  if (ratings.metacritic) {
                    items.push({
                      key: "mc",
                      brand: "metacritic",
                      label: "Metacritic",
                      labelClass: "text-[#c8cdd8]",
                      value: `${ratings.metacritic.score}/100`,
                    });
                  }

                  return (
                    <div
                      className={`shrink-0 rounded-md border border-white/12 bg-black/40 overflow-hidden ${
                        zoomed ? "p-2 space-y-1.5" : "p-1.5 space-y-1"
                      }`}
                    >
                      <p
                        className={`${
                          zoomed ? "text-[8px]" : "text-[6px]"
                        } uppercase tracking-[0.18em] text-[#8c96ab] truncate`}
                      >
                        Clasificaciones
                      </p>
                      <div
                        className={`grid ${
                          items.length === 1 ? "grid-cols-1" : "grid-cols-2"
                        } ${zoomed ? "gap-1.5" : "gap-1"}`}
                      >
                        {items.map((item) => (
                          <div
                            key={item.key}
                            className={`min-w-0 overflow-hidden rounded border ${
                              item.highlight
                                ? "bg-white/[0.06] border-white/10"
                                : "bg-white/[0.04] border-white/[0.07]"
                            } ${zoomed ? "px-2 py-1" : "px-1.5 py-[3px]"}`}
                          >
                            <p
                              className={`${
                                zoomed ? "text-[7.5px]" : "text-[5.5px]"
                              } uppercase tracking-wider truncate flex items-center gap-1 ${item.labelClass}`}
                            >
                              {item.brand && (
                                <PlatformIcon
                                  brand={item.brand}
                                  className={`${
                                    zoomed ? "w-2.5 h-2.5" : "w-2 h-2"
                                  } text-white`}
                                />
                              )}
                              <span className="truncate">{item.label}</span>
                            </p>
                            <p
                              className={`${
                                zoomed ? "text-[11px]" : "text-[8.5px]"
                              } font-semibold text-white flex items-center gap-0.5 tabular-nums truncate`}
                            >
                              {item.highlight && (
                                <Star
                                  className={`${
                                    zoomed ? "w-2.5 h-2.5" : "w-2 h-2"
                                  } text-[#f5c518] fill-[#f5c518] shrink-0`}
                                />
                              )}
                              <span className="truncate">{item.value}</span>
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Descripción */}
                <p
                  className={`min-w-0 overflow-hidden ${
                    zoomed
                      ? "text-[10.5px] leading-[1.45] line-clamp-4"
                      : "text-[7.5px] leading-[1.35] line-clamp-3"
                  } text-[#c8cdd8]`}
                >
                  {description ||
                    "Descubrí este título en Scrolly, puntuá tu experiencia del 1 al 10 y compartí tu reseña con la comunidad."}
                </p>

                {/* 3 Fotos al final */}
                <div className="space-y-1.5 pt-0.5">
                  <div className="grid grid-cols-3 gap-1.5">
                    {backPhotos.slice(0, 3).map((photo, idx) => (
                      <div
                        key={`${photo}-${idx}`}
                        className="aspect-video rounded-[3px] overflow-hidden border border-white/20 bg-[#181a20]"
                      >
                        <img
                          src={photo}
                          alt={`${title} captura ${idx + 1}`}
                          draggable={false}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover pointer-events-none"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Pie técnico con código de barras */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                    <span
                      className={`${
                        zoomed ? "text-[8px]" : "text-[6px]"
                      } uppercase tracking-[0.14em] text-[#7c8496] truncate`}
                    >
                      {platforms && platforms.length > 0
                        ? platforms.slice(0, 3).join(" · ")
                        : "SCROLLY CATALOG"}
                    </span>
                    <div
                      aria-hidden="true"
                      className={`shrink-0 flex items-stretch gap-[1px] bg-white/90 rounded-[1.5px] ${
                        zoomed ? "px-1.5 py-0.5 h-3.5" : "px-1 py-[1px] h-2.5"
                      }`}
                    >
                      {[2, 1, 2, 1, 1, 2, 1, 2, 1, 1, 2].map((w, i) => (
                        <span
                          key={i}
                          style={{ width: `${w}px` }}
                          className="bg-[#111318] block"
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div
                className="pointer-events-none absolute inset-y-0 right-0 w-[16px] z-20"
                style={{
                  background:
                    "linear-gradient(270deg, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.14) 32%, rgba(255,255,255,0.22) 52%, rgba(0,0,0,0.1) 66%, transparent 100%)",
                }}
              />
              <div
                ref={backSheenRef}
                className="pointer-events-none absolute -inset-1/3 z-20 will-change-transform"
                style={{
                  background:
                    "radial-gradient(circle at 50% 40%, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.04) 32%, transparent 62%)",
                }}
              />
            </div>
          </div>
        </div>

        {/* ================= CARA 3: LOMO IZQUIERDO REAL (SPINE) ================= */}
        <div
          aria-hidden="true"
          style={{
            width: `${depth}px`,
            transform: `translateX(-${halfDepth}px) rotateY(-90deg)`,
          }}
          className="pointer-events-none absolute top-0 bottom-0 left-0 overflow-hidden flex flex-col bg-[#0c0e14] border-y border-[#3e8cff]/50"
        >
          <div className="h-[9px] shrink-0 bg-gradient-to-b from-[#2e84ff] to-[#0a46b0]" />
          <div
            className={`shrink-0 flex flex-col items-center justify-center border-b-[1.5px] border-[#153678] ${
              zoomed ? "py-3" : "py-2"
            }`}
            style={{
              background:
                "linear-gradient(90deg, #cfd5df 0%, #ffffff 45%, #e8ecf3 100%)",
            }}
          >
            <span
              style={{ writingMode: "vertical-rl" }}
              className={`${
                zoomed ? "text-[9px]" : "text-[6.5px]"
              } font-black tracking-[0.22em] text-[#111318] rotate-180 leading-none`}
            >
              SCROLLY
            </span>
          </div>

          <div className="relative flex-1 flex items-center justify-center overflow-hidden bg-gradient-to-r from-[#090b10] via-[#151822] to-[#0a0c12] py-3">
            <span
              style={{ writingMode: "vertical-rl" }}
              className={`${
                zoomed ? "text-[11px]" : "text-[8px]"
              } font-semibold uppercase tracking-[0.18em] text-white/90 rotate-180 truncate max-h-[82%]`}
            >
              {title}
            </span>
            <div className="absolute inset-y-0 left-[22%] w-[2px] bg-white/15" />
          </div>

          <div
            className={`shrink-0 flex items-center justify-center bg-[#0c0e14] border-t border-white/10 ${
              zoomed ? "py-2" : "py-1.5"
            }`}
          >
            <Disc3
              className={`${zoomed ? "w-3.5 h-3.5" : "w-2.5 h-2.5"} text-[#8ea5cc]`}
            />
          </div>
          <div className="h-[8px] shrink-0 bg-gradient-to-t from-[#2477f5] to-[#0a46b0]" />
        </div>

        {/* ================= CARA 4: CANTO DERECHO TRANSLÚCIDO ================= */}
        <div
          aria-hidden="true"
          style={{
            width: `${depth}px`,
            transform: `translateX(${halfDepth}px) rotateY(90deg)`,
            background:
              "linear-gradient(90deg, #0b47b8 0%, #2a83ff 42%, #06286e 50%, #2478f2 58%, #0c4cc2 100%)",
          }}
          className="pointer-events-none absolute top-0 bottom-0 right-0 overflow-hidden border-y border-[#6ab3ff]/45 flex items-center justify-center"
        >
          <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[1.5px] bg-[#031438]/80" />
          <div
            className={`${
              zoomed ? "h-20 w-3.5" : "h-14 w-2.5"
            } rounded-full bg-[#041d54]/65 border border-sky-200/35`}
          />
        </div>

        {/* ================= CARA 5: PARED SUPERIOR ================= */}
        <div
          aria-hidden="true"
          style={{
            height: `${depth}px`,
            transform: `translateY(-${halfDepth}px) rotateX(90deg)`,
            background:
              "linear-gradient(180deg, #1b70f0 0%, #4da1ff 44%, #083285 50%, #2a80f8 58%, #1050c9 100%)",
          }}
          className="pointer-events-none absolute top-0 left-0 right-0 overflow-hidden border-x border-[#6ab3ff]/45"
        >
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1.5px] bg-[#041740]/75" />
        </div>

        {/* ================= CARA 6: PARED INFERIOR ================= */}
        <div
          aria-hidden="true"
          style={{
            height: `${depth}px`,
            transform: `translateY(${halfDepth}px) rotateX(-90deg)`,
            background:
              "linear-gradient(180deg, #0b44b2 0%, #2374eb 44%, #05225c 50%, #1d69db 58%, #083691 100%)",
          }}
          className="pointer-events-none absolute bottom-0 left-0 right-0 overflow-hidden border-x border-[#4c98ff]/35"
        >
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1.5px] bg-[#031336]/75" />
        </div>
      </div>

      {/* Sombra de apoyo liviana (sin filter:blur pesado para mantener 120fps) */}
      <div
        className={`pointer-events-none mx-4 rounded-full ${
          zoomed ? "mt-6 h-5" : "mt-3 h-3.5"
        }`}
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.28) 50%, transparent 76%)",
        }}
      />
    </div>
  );
});

export const ScrollyGameCase = memo(function ScrollyGameCase({
  src,
  title,
  genres,
  description,
  banner,
  fallbackImage,
  screenshots,
  ratings,
  developer,
  releaseDate,
  platforms,
  onError,
}: ScrollyGameCaseProps) {
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomInitialAngle, setZoomInitialAngle] = useState({ rx: 2, ry: -14 });
  const [zoomResetCount, setZoomResetCount] = useState(0);

  const backPhotos = useMemo(() => {
    const pool = [
      ...(screenshots ?? []),
      banner ?? "",
      fallbackImage ?? "",
      src,
    ].filter(Boolean);
    const unique = Array.from(new Set(pool));
    const result: string[] = [];
    for (let i = 0; i < 3; i++) {
      const candidate = unique[i] ?? unique[unique.length - 1] ?? src;
      if (candidate) result.push(candidate);
    }
    return result;
  }, [screenshots, banner, fallbackImage, src]);

  useEffect(() => {
    if (!zoomOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [zoomOpen]);

  const handleOpenZoom = (angle?: { rx: number; ry: number }) => {
    setZoomInitialAngle(angle ?? { rx: 2, ry: -14 });
    setZoomOpen(true);
  };

  return (
    <>
      <div className="w-44 sm:w-60 lg:w-full space-y-2">
        {/* Desmontar temporalmente la caja inline mientras está abierta la ampliada para usar 1 sola escena 3D en GPU */}
        {zoomOpen ? (
          <div className="w-full aspect-[10/13] rounded-xl bg-transparent" />
        ) : (
          <OrbitBox
            src={src}
            title={title}
            genres={genres}
            description={description}
            backPhotos={backPhotos}
            ratings={ratings}
            developer={developer}
            releaseDate={releaseDate}
            platforms={platforms}
            onTap={handleOpenZoom}
            onError={onError}
          />
        )}

        {/* Íconos minimalistas: 360° + Ampliar */}
        <div className="flex items-center justify-center gap-3.5 pt-0.5 text-[#7a7a82]">
          <span
            title="Arrastrá para girar 360°"
            aria-label="Arrastrá para girar 360°"
            className="inline-flex items-center justify-center p-1 opacity-75"
          >
            <Rotate3d className="w-4 h-4" strokeWidth={1.6} />
          </span>
          <span className="w-px h-3 bg-white/10" aria-hidden="true" />
          <button
            type="button"
            onClick={() => handleOpenZoom()}
            title="Ampliar caja"
            aria-label="Ampliar caja"
            className="inline-flex items-center justify-center p-1 text-[#8e8e96] hover:text-white transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.7} />
          </button>
        </div>
      </div>

      {/* Modal con ZOOM de la caja física 3D completa (sin backdrop-blur para 60-120fps reales) */}
      {zoomOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] bg-[#09090b]/94 flex flex-col items-center justify-center p-5 gap-5"
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) setZoomOpen(false);
            }}
          >
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              aria-label="Cerrar vista ampliada"
              className="fixed top-5 right-5 p-2.5 rounded-full bg-white/10 border border-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-[min(78vw,395px)]">
              <OrbitBox
                src={src}
                title={title}
                genres={genres}
                description={description}
                backPhotos={backPhotos}
                ratings={ratings}
                developer={developer}
                releaseDate={releaseDate}
                platforms={platforms}
                zoomed
                initialAngle={zoomInitialAngle}
                resetSignal={zoomResetCount}
                onError={onError}
              />
            </div>

            <div className="flex items-center justify-center gap-4 text-[#8e8e96]">
              <span
                title="Arrastrá para girar 360°"
                aria-label="Arrastrá para girar 360°"
                className="inline-flex items-center justify-center p-1 opacity-80"
              >
                <Rotate3d className="w-4 h-4" strokeWidth={1.6} />
              </span>
              <span className="w-px h-3.5 bg-white/12" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setZoomResetCount((c) => c + 1)}
                title="Centrar vista"
                aria-label="Centrar vista"
                className="inline-flex items-center justify-center p-1 text-[#8e8e96] hover:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.7} />
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
});

export function ScrollyGameCaseSkeleton() {
  return (
    <div style={{ perspective: "1300px" }} className="w-56 sm:w-64 lg:w-full">
      <div
        style={{ transform: "rotateX(2deg) rotateY(-12deg)" }}
        className="w-full rounded-l-[4px] rounded-r-[10px] bg-gradient-to-b from-[#165ad8]/50 via-[#0d42aa]/45 to-[#0b3894]/50 pt-[9px] pr-[10px] pb-[8px] pl-0 animate-pulse shadow-[10px_24px_46px_-10px_rgba(0,0,0,0.8)]"
      >
        <div className="rounded-[2px] overflow-hidden bg-[#18181c]">
          <div className="h-9 bg-white/15" />
          <div className="h-3.5 bg-white/10" />
          <div className="aspect-[10/11] w-full bg-[#16161a]" />
        </div>
      </div>
    </div>
  );
}
