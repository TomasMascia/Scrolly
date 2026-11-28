"use client";

import React, { memo, useEffect, useState } from "react";
import { Gamepad2 } from "lucide-react";

interface GameImageProps {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
}

export const GameImage = memo(function GameImage({
  src,
  alt,
  className = "",
  priority = false,
}: GameImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#232326] via-[#1a1a1d] to-[#121214] text-[#7a7a82] select-none ${className}`}
      >
        <Gamepad2 className="w-7 h-7 mb-2 opacity-50" strokeWidth={1.5} />
        <span className="text-xs px-4 text-center line-clamp-2 opacity-80">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
});
