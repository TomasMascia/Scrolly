"use client";

import React, { useState } from "react";
import Link from "next/link";
import { X, Plus, Check, FolderPlus } from "lucide-react";
import type { GameWithStats } from "@/types/scrolly";
import { useScrolly } from "@/context/ScrollyContext";

interface GroupPickerModalProps {
  game: GameWithStats;
  onClose: () => void;
}

export function GroupPickerModal({ game, onClose }: GroupPickerModalProps) {
  const { isAuthenticated, groups, toggleGameInGroup, createGroup } = useScrolly();
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    const res = await createGroup(newName.trim());
    if (res.group) {
      await toggleGameInGroup(res.group.id, game.id);
      setNewName("");
    }
    setCreating(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-white/10 bg-[#181818] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-[#8e8e93]">
              Guardar en grupos
            </p>
            <h3 className="text-base font-medium text-[#f2f2f2] mt-0.5 line-clamp-1">
              {game.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#8e8e93] hover:text-white p-1 rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isAuthenticated ? (
          <div className="py-6 text-center space-y-4">
            <p className="text-sm text-[#a1a1a6]">
              Iniciá sesión para guardar juegos en tus grupos personalizados.
            </p>
            <Link
              href="/login"
              onClick={onClose}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-white text-[#111111] text-sm font-medium hover:bg-neutral-200 transition-colors"
            >
              Iniciar sesión
            </Link>
          </div>
        ) : (
          <>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {groups.map((grp) => {
                const included = grp.gameIds.includes(game.id);
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => toggleGameInGroup(grp.id, game.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                      included
                        ? "border-white/25 bg-white/[0.08] text-white"
                        : "border-white/[0.07] bg-[#141414] text-[#b4b4ba] hover:border-white/15 hover:text-white"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-medium">{grp.name}</p>
                      <p className="text-[11px] text-[#7a7a80]">
                        {grp.gameIds.length}{" "}
                        {grp.gameIds.length === 1 ? "juego" : "juegos"}
                      </p>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                        included
                          ? "bg-white text-[#141414] border-white"
                          : "border-white/20"
                      }`}
                    >
                      {included && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                    </span>
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleCreate}
              className="mt-5 pt-4 border-t border-white/[0.07] flex items-center gap-2"
            >
              <div className="relative flex-1">
                <FolderPlus className="w-4 h-4 text-[#6e6e73] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nuevo grupo (ej: Multijugador)..."
                  className="w-full bg-[#121212] border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder:text-[#6e6e73] focus:outline-none focus:border-white/30"
                />
              </div>
              <button
                type="submit"
                disabled={creating || !newName.trim()}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-white text-[#121212] text-sm font-medium hover:bg-neutral-200 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Crear
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
