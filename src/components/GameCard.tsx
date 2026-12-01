"use client";

import React, { memo, useState } from "react";
import Link from "next/link";
import { Plus, Star, Check } from "lucide-react";
import type { GameWithStats } from "@/types/scrolly";
import { GameImage } from "@/components/GameImage";
import { GroupPickerModal } from "@/components/GroupPickerModal";
import { useScrolly } from "@/context/ScrollyContext";

interface GameCardProps {
  game: GameWithStats;
  showRatingAlways?: boolean;
}

export const GameCard = memo(function GameCard({
  game,
  showRatingAlways = false,
}: GameCardProps) {
  const { isGameInAnyGroup } = useScrolly();
  const [pickerOpen, setPickerOpen] = useState(false);

  const inAnyGroup = isGameInAnyGroup(game.id);
  const primaryGenre = game.genre[0];

  return (
    <>
      <article className="group flex flex-col">
        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[6px] bg-[#1c1c1e] ring-1 ring-white/[0.07] transition-all duration-300 ease-out group-hover:-translate-y-1 group-hover:ring-white/25 group-hover:shadow-[0_18px_38px_-10px_rgba(0,0,0,0.75)]">
          <Link href={`/juego/${game.slug}`} className="block w-full h-full">
            <GameImage
              src={game.image}
              alt={game.title}
              fallbackSlug={game.slug}
              className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.045]"
            />
            {/* Brillo superior sutil + viñeta elegante al pasar el mouse */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          </Link>

          {/* Calificación promedio con estrella (sutil: aparece al hover o siempre si se pide) */}
          {game.avgRating > 0 && (
            <div
              className={`pointer-events-none absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 inline-flex items-center gap-1 rounded-full bg-black/75 backdrop-blur-md px-2 sm:px-2.5 py-0.5 text-[10px] sm:text-[11px] font-medium text-[#f2f2f2] border border-white/10 transition-all duration-200 ${
                showRatingAlways ? "opacity-100" : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
              }`}
            >
              <Star className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-[#f5c518] fill-[#f5c518]" />
              <span className="tabular-nums">{game.avgRating.toFixed(1)}</span>
            </div>
          )}

          {/* Género discreto inferior izquierdo (solo al hover en desktop para mantener pureza) */}
          {primaryGenre && (
            <span className="hidden sm:inline-block pointer-events-none absolute bottom-2.5 left-2.5 rounded-full bg-black/70 backdrop-blur-md border border-white/10 px-2.5 py-0.5 text-[10px] tracking-wide text-[#e4e4e7] opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200">
              {primaryGenre}
            </span>
          )}

          {/* Acción rápida para guardar en un grupo sin ensuciar la vista en reposo */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              setPickerOpen(true);
            }}
            title={inAnyGroup ? "Gestionar en mis grupos" : "Agregar a un grupo"}
            className={`absolute bottom-1.5 right-1.5 sm:bottom-2.5 sm:right-2.5 w-7 h-7 rounded-full backdrop-blur-md border flex items-center justify-center opacity-100 sm:opacity-0 sm:translate-y-1 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 transition-all duration-200 cursor-pointer ${
              inAnyGroup
                ? "bg-white text-[#121212] border-white"
                : "bg-black/75 border-white/20 text-white hover:bg-white hover:text-[#111111]"
            }`}
          >
            {inAnyGroup ? <Check className="w-3.5 h-3.5" strokeWidth={2.5} /> : <Plus className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Título centrado minimalista fiel al boceto */}
        <Link
          href={`/juego/${game.slug}`}
          className="mt-2 sm:mt-3 text-center text-[12px] sm:text-[13px] leading-snug text-[#c8c8ce] group-hover:text-white transition-colors duration-200 px-1 sm:px-2 line-clamp-2"
        >
          {game.title}
        </Link>
      </article>

      {pickerOpen && (
        <GroupPickerModal game={game} onClose={() => setPickerOpen(false)} />
      )}
    </>
  );
});
