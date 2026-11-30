"use client";

import { currentAuthHref } from "@/lib/navigation/sections";

import { Heart } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Locale } from "@/lib/i18n";

type ReactionStats = {
  likes: number;
  dislikes: number;
  userReaction: "like" | "dislike" | null;
};

export function BeatLikeButton({
  beatId,
  isAuthenticated,
  locale,
  size = "default",
  initialStats,
}: {
  beatId: string;
  isAuthenticated: boolean;
  locale: Locale;
  size?: "default" | "small";
  initialStats?: ReactionStats;
}) {
  const router = useRouter();
  const [stats, setStats] = useState<ReactionStats>(
    initialStats ?? { likes: 0, dislikes: 0, userReaction: null },
  );
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (initialStats) return;
    const load = async () => {
      const response = await fetch(`/api/beats/${beatId}/reaction`, {
        cache: "no-store",
      });
      const payload = (await response
        .json()
        .catch(() => null)) as ReactionStats | null;
      if (response.ok && payload) {
        setStats(payload);
      }
    };

    void load();
  }, [beatId, initialStats]);

  const handleLike = async () => {
    if (!isAuthenticated) {
      router.push(currentAuthHref());
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch(`/api/beats/${beatId}/reaction`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reaction: "like" }),
      });

      const payload = (await response
        .json()
        .catch(() => null)) as ReactionStats | null;
      if (response.ok && payload) {
        setStats(payload);
        window.dispatchEvent(
          new CustomEvent("favorites:changed", {
            detail: { beatId, isFavorite: payload.userReaction === "like" },
          }),
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const isLiked = stats.userReaction === "like";
  const sizeClass = size === "small" ? "h-7 w-7" : "h-11 min-w-11";

  return (
    <button
      type="button"
      onClick={() => void handleLike()}
      disabled={isLoading}
      aria-label={locale === "ru" ? "Лайк" : "Like"}
      aria-pressed={isLiked}
      className={`inline-flex ${sizeClass} items-center justify-center gap-1.5 border px-2 text-[11px] uppercase tracking-[0.14em] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        isLiked
          ? "border-amber-500 bg-[rgba(217,119,6,0.12)] text-amber-400"
          : "border-[var(--color-line)] text-[var(--color-paper-300)] hover:border-amber-500 hover:text-amber-400"
      }`}
    >
      <Heart
        size={size === "small" ? 12 : 13}
        fill={isLiked ? "currentColor" : "none"}
      />
      <span>{stats.likes}</span>
    </button>
  );
}
