"use client";

import { useState } from "react";
import Image from "next/image";

export default function AuthorityAvatar({
  name,
  src,
  size = 40,
  className = "",
}: {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = !!src && !failed;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={name}
    >
      {showImage ? (
        <Image
          src={src}
          alt={name}
          width={size}
          height={size}
          className="h-full w-full object-contain"
          onError={() => setFailed(true)}
          unoptimized={src.startsWith("http")}
        />
      ) : (
        <span
          className="font-bold text-[var(--text-body)]"
          style={{ fontSize: Math.max(10, Math.round(size * 0.32)) }}
        >
          {initials || "?"}
        </span>
      )}
    </span>
  );
}
