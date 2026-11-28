"use client";

import React, { useState } from "react";
import { Star } from "lucide-react";

interface StarRatingBadgeProps {
  rating: number;
  count?: number;
  size?: "sm" | "md" | "lg";
  showOutOf?: boolean;
}

export function StarRatingBadge({
  rating,
  count,
  size = "sm",
  showOutOf = false,
}: StarRatingBadgeProps) {
  const iconClass =
    size === "lg" ? "w-5 h-5" : size === "md" ? "w-4 h-4" : "w-3.5 h-3.5";
  const textClass =
    size === "lg"
      ? "text-lg font-semibold"
      : size === "md"
      ? "text-sm font-medium"
      : "text-xs font-medium";

  const hasScore = rating > 0;

  return (
    <span className={`inline-flex items-center gap-1.5 ${textClass}`}>
      <Star
        className={`${iconClass} ${
          hasScore ? "text-[#f5c518] fill-[#f5c518]" : "text-[#6e6e73]"
        }`}
        strokeWidth={1.75}
      />
      <span className={hasScore ? "text-[#f2f2f2] tabular-nums" : "text-[#7a7a80]"}>
        {hasScore ? rating.toFixed(1) : "—"}
      </span>
      {showOutOf && hasScore && (
        <span className="text-[#7a7a80] font-normal text-xs">/ 10</span>
      )}
      {typeof count === "number" && (
        <span className="text-[#7a7a80] font-normal text-xs">
          ({count} {count === 1 ? "reseña" : "reseñas"})
        </span>
      )}
    </span>
  );
}

interface StarRatingSelectorProps {
  value: number;
  onChange: (value: number) => void;
}

export function StarRatingSelector({ value, onChange }: StarRatingSelectorProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const active = hovered ?? value;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wider text-[#8e8e93]">
          Tu calificación (1 al 10)
        </span>
        {active > 0 ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#f2f2f2] tabular-nums">
            <Star className="w-4 h-4 text-[#f5c518] fill-[#f5c518]" />
            {active} <span className="text-xs font-normal text-[#7a7a80]">/ 10</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-[#7a7a80]">
            <Star className="w-3.5 h-3.5 text-[#58585e]" />
            Sin calificar
          </span>
        )}
      </div>
      <div
        className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 sm:gap-1"
        onMouseLeave={() => setHovered(null)}
      >
        {Array.from({ length: 10 }, (_, idx) => {
          const score = idx + 1;
          const filled = active > 0 && score <= active;
          return (
            <button
              key={score}
              type="button"
              onMouseEnter={() => setHovered(score)}
              onClick={() => onChange(score)}
              aria-label={`Calificar con ${score} de 10`}
              className={`group flex flex-col items-center justify-center py-2 rounded-md border transition-all cursor-pointer ${
                filled
                  ? "border-[#f5c518]/40 bg-[#f5c518]/10 text-[#f5c518]"
                  : "border-white/[0.06] bg-[#1a1a1a] text-[#6e6e73] hover:border-white/20"
              }`}
            >
              <Star
                className={`w-3.5 h-3.5 transition-transform group-hover:scale-110 ${
                  filled ? "fill-[#f5c518] text-[#f5c518]" : "text-[#58585e]"
                }`}
              />
              <span className="text-[10px] mt-1 tabular-nums">{score}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
