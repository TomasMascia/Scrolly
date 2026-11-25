"use client";

import React, { useState } from "react";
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

export function GameCard({ game, showRatingAlways = false }: GameCardProps) {
  const { groups } = useScrolly();
  const [pickerOpen, setPickerOpen] = useState(false);

  const inAnyGroup = groups.some((g) => g.gameIds.includes(game.id));

  return (
    <>
      <article className="group flex flex-col">
        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[4px] bg-[#1c1c1e] ring-1 ring-white/[0.06] transition-all duration-300 group-hover:ring-white/25 group-hover:shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
          <Link href={`/juego/${game.slug}`} className="block w-full h-full">
            <GameImage
              src={game.image}
              alt={game.title}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          </Link>

          {/* Calificación promedio con estrella (sutil: aparece al hover o siempre si se pide) */}
          {game.avgRating > 0 && (
            <div
              className={`pointer-events-none absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-black/75 backdrop-blur-md px-2 py-0.5 text-[11px] font-medium text-[#f2f2f2] border border-white/10 transition-opacity duration-200 ${
                showRatingAlways ? "opacity-100" : "opacity-0 group-hover:opacity-100"
              }`}
            >
              <Star className="w-3 h-3 text-[#f5c518] fill-[#f5c518]" />
              <span className="tabular-nums">{game.avgRating.toFixed(1)}</span>
            </div>
          )}

          {/* Acción rápida para guardar en un grupo sin ensuciar la vista en reposo */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              setPickerOpen(true);
            }}
            title={inAnyGroup ? "Gestionar en mis grupos" : "Agregar a un grupo"}
            className="absolute bottom-2.5 right-2.5 w-7 h-7 rounded-full bg-black/75 backdrop-blur-md border border-white/15 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-white hover:text-[#111111] transition-all duration-200 cursor-pointer"
          >
            {inAnyGroup ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Título centrado minimalista exactamente como el boceto */}
        <Link
          href={`/juego/${game.slug}`}
          className="mt-3 text-center text-[13px] leading-snug text-[#d4d4d8] group-hover:text-white transition-colors px-2 line-clamp-2"
        >
          {game.title}
        </Link>
      </article>

      {pickerOpen && (
        <GroupPickerModal game={game} onClose={() => setPickerOpen(false)} />
      )}
    </>
  );
}
