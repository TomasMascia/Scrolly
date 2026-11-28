"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { X, UserPlus, UserCheck } from "lucide-react";
import { useScrolly } from "@/context/ScrollyContext";
import type { MiniProfile } from "@/types/scrolly";

interface FollowListModalProps {
  userId: string;
  initialTab: "followers" | "following";
  onClose: () => void;
}

export function FollowListModal({
  userId,
  initialTab,
  onClose,
}: FollowListModalProps) {
  const { fetchFollowLists, profile: me, isAuthenticated, isFollowing, toggleFollow } = useScrolly();
  const [tab, setTab] = useState<"followers" | "following">(initialTab);
  const [followers, setFollowers] = useState<MiniProfile[]>([]);
  const [following, setFollowing] = useState<MiniProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchFollowLists(userId).then((res) => {
      if (!active) return;
      setFollowers(res.followers);
      setFollowing(res.following);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [userId, fetchFollowLists]);

  const list = tab === "followers" ? followers : following;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-white/10 bg-[#181818] p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="inline-flex rounded-lg bg-[#121212] p-1 border border-white/[0.06]">
            <button
              type="button"
              onClick={() => setTab("followers")}
              className={`px-3 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                tab === "followers"
                  ? "bg-white text-[#121212] font-medium"
                  : "text-[#8e8e93] hover:text-white"
              }`}
            >
              Seguidores ({followers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("following")}
              className={`px-3 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                tab === "following"
                  ? "bg-white text-[#121212] font-medium"
                  : "text-[#8e8e93] hover:text-white"
              }`}
            >
              Seguidos ({following.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-[#7a7a80] hover:text-white p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
          {loading ? (
            <p className="py-10 text-center text-xs text-[#7a7a80]">Cargando...</p>
          ) : list.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#7a7a80]">
              {tab === "followers"
                ? "Todavía no tiene seguidores."
                : "Todavía no sigue a nadie."}
            </p>
          ) : (
            list.map((u) => {
              const isMe = me?.id === u.id;
              const followingNow = isFollowing(u.id);
              return (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-white/[0.06] bg-[#141414]"
                >
                  <Link
                    href={`/u/${u.username}`}
                    onClick={onClose}
                    className="flex items-center gap-3 min-w-0 group"
                  >
                    <div className="w-9 h-9 rounded-full bg-white/10 overflow-hidden flex items-center justify-center shrink-0">
                      {u.avatarUrl ? (
                        <img
                          src={u.avatarUrl}
                          alt={u.displayName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs font-medium text-white uppercase">
                          {u.displayName.charAt(0)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white group-hover:underline truncate">
                        {u.displayName}
                      </p>
                      <p className="text-[11px] text-[#7a7a80] truncate">@{u.username}</p>
                    </div>
                  </Link>

                  {isAuthenticated && !isMe && (
                    <button
                      type="button"
                      onClick={() => toggleFollow(u.id, u.displayName)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-[11px] transition-colors shrink-0 cursor-pointer ${
                        followingNow
                          ? "border border-white/15 bg-white/[0.06] text-[#d4d4d8] hover:text-white"
                          : "bg-white text-[#121212] font-medium hover:bg-neutral-200"
                      }`}
                    >
                      {followingNow ? (
                        <>
                          <UserCheck className="w-3 h-3" /> Siguiendo
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3 h-3" /> Seguir
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
