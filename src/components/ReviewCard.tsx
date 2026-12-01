"use client";

import React, { memo } from "react";
import Link from "next/link";
import { Heart, Pin, Star, Trash2 } from "lucide-react";
import type { GameWithStats, Review, ReviewSource } from "@/types/scrolly";
import { useScrolly } from "@/context/ScrollyContext";
import { GameImage } from "@/components/GameImage";
import { PlatformIcon } from "@/components/PlatformIcon";

export function ReviewSourceTag({ source }: { source?: ReviewSource }) {
  if (!source || source === "scrolly") return null;
  const label = source === "steam" ? "Steam" : source === "xbox" ? "Xbox" : "Epic";
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-normal text-[#b4b4ba] shrink-0">
      <PlatformIcon brand={source} className="w-3 h-3 text-white/85" />
      <span>({label})</span>
    </span>
  );
}

interface ReviewLikeButtonProps {
  reviewId: string;
  size?: "sm" | "md";
}

export const ReviewLikeButton = memo(function ReviewLikeButton({
  reviewId,
  size = "sm",
}: ReviewLikeButtonProps) {
  const { hasLikedReview, getReviewLikeCount, toggleReviewLike } = useScrolly();
  const liked = hasLikedReview(reviewId);
  const count = getReviewLikeCount(reviewId);

  return (
    <button
      type="button"
      onClick={() => toggleReviewLike(reviewId)}
      title={liked ? "Quitar like" : "Dar like"}
      className={`inline-flex items-center gap-1 rounded-full border transition-colors shrink-0 cursor-pointer ${
        size === "md" ? "px-2.5 py-1 text-xs" : "px-2.5 py-1 text-[11px]"
      } ${
        liked
          ? "border-rose-400/40 bg-rose-500/15 text-rose-300"
          : "border-white/10 bg-transparent text-[#8e8e93] hover:text-white hover:border-white/25"
      }`}
    >
      <Heart
        className={`${size === "md" ? "w-3.5 h-3.5" : "w-3 h-3"} ${
          liked ? "fill-rose-400 text-rose-400" : ""
        }`}
      />
      <span className="tabular-nums">{count}</span>
    </button>
  );
});

interface ReviewCardProps {
  review: Review;
  game?: GameWithStats;
  showAuthor?: boolean;
  showPinAction?: boolean;
  pinLabel?: { pinned: string; unpinned: string };
  showDeleteAction?: boolean;
}

export const ReviewCard = memo(function ReviewCard({
  review,
  game,
  showAuthor = true,
  showPinAction = false,
  pinLabel = { pinned: "Fijada en perfil", unpinned: "Fijar en perfil" },
  showDeleteAction = false,
}: ReviewCardProps) {
  const { profile, toggleFeaturedReview, deleteReview } = useScrolly();
  const isPinned = Boolean(profile?.featuredReviewIds.includes(review.id));

  return (
    <article className="rounded-xl border border-white/[0.07] bg-[#181818] overflow-hidden flex flex-col justify-between transition-colors hover:border-white/15">
      <div>
        {game && (
          <Link
            href={`/juego/${game.slug}`}
            className="group flex items-center gap-3 sm:gap-4 p-3.5 sm:p-4 border-b border-white/[0.06] bg-[#151515]"
          >
            <div className="w-20 sm:w-24 aspect-video rounded overflow-hidden bg-[#121212] shrink-0">
              <GameImage
                src={game.image}
                alt={game.title}
                fallbackSlug={game.slug}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-sm font-medium text-white group-hover:underline underline-offset-4 truncate">
                {game.title}
              </h3>
              <p className="text-[11px] text-[#7a7a80] mt-0.5 truncate">
                {game.genre.join(" · ")}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-black/60 border border-white/10 px-2.5 py-1 text-xs font-semibold text-white tabular-nums shrink-0">
              <Star className="w-3.5 h-3.5 text-[#f5c518] fill-[#f5c518]" />
              {review.rating}
              <span className="text-[#7a7a80] font-normal">/10</span>
            </span>
          </Link>
        )}

        <div className="p-4 sm:p-5">
          <p className="text-sm text-[#a8a8b0] leading-relaxed whitespace-pre-line">
            {review.body}
          </p>
        </div>
      </div>

      <div className="px-4 sm:px-5 py-3 border-t border-white/[0.05] flex flex-wrap items-center justify-between gap-2 text-xs text-[#7a7a80]">
        {showAuthor ? (
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href={`/u/${review.authorUsername}`}
              className="inline-flex items-center gap-2 hover:text-white transition-colors truncate"
            >
              {review.authorAvatar ? (
                <img
                  src={review.authorAvatar}
                  alt={review.authorName}
                  className="w-5 h-5 rounded-full object-cover shrink-0"
                />
              ) : (
                <span className="w-5 h-5 rounded-full bg-white/10 text-[10px] text-white flex items-center justify-center uppercase shrink-0">
                  {review.authorName.charAt(0)}
                </span>
              )}
              <span className="text-[#c8c8cc] hover:text-white truncate">
                {review.authorName}
              </span>
            </Link>
            <span>·</span>
            <span className="shrink-0">
              {new Date(review.createdAt).toLocaleDateString("es-AR")}
            </span>
            <ReviewSourceTag source={review.source} />
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <span>{new Date(review.createdAt).toLocaleDateString("es-AR")}</span>
            <ReviewSourceTag source={review.source} />
          </div>
        )}

        <div className="flex items-center gap-2">
          <ReviewLikeButton reviewId={review.id} />

          {showPinAction && (
            <button
              type="button"
              onClick={() => toggleFeaturedReview(review.id)}
              className={`inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded transition-colors cursor-pointer ${
                isPinned
                  ? "text-[#f5c518] bg-[#f5c518]/10"
                  : "text-[#8e8e93] hover:text-white"
              }`}
            >
              <Pin className="w-3 h-3" />
              {isPinned ? pinLabel.pinned : pinLabel.unpinned}
            </button>
          )}

          {showDeleteAction && (
            <button
              type="button"
              onClick={() => deleteReview(review.id)}
              title="Eliminar reseña"
              className="p-1 text-[#7a7a80] hover:text-red-400 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
});
