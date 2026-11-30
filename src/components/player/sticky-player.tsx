"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Dice5,
  Heart,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Square,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { TrackFavoriteButton } from "@/components/tracks/track-favorite-button";
import { fetchTrackStreamUrl, invalidateTrackStreamUrl } from "@/lib/audio/fetch-track-stream-url";
import { dictionary, type Locale } from "@/lib/i18n";
import styles from "./sticky-player.module.css";
import { usePlayerStore } from "@/store/player-store";

function formatSeconds(seconds: number) {
  const safe = Number.isFinite(seconds) ? seconds : 0;
  const minutes = Math.floor(safe / 60);
  const remainder = Math.floor(safe % 60)
    .toString()
    .padStart(2, "0");
  return `${minutes}:${remainder}`;
}

type PathSection = "landing" | "beats" | "ham" | "vst" | "other";

function resolvePathSection(pathname: string): PathSection {
  const segments = pathname.split("/").filter(Boolean);

  if (!segments.length) {
    return "landing";
  }

  const first = segments[0] ?? "";
  const hasLocalePrefix = first === "ru" || first === "en";
  const section = hasLocalePrefix ? segments[1] : first;

  if (!section) {
    return "landing";
  }

  if (section === "beats") {
    return "beats";
  }

  if (section === "ham" || section === "tracks") {
    return "ham";
  }

  if (section === "vst") {
    return "vst";
  }

  return "other";
}

export function StickyPlayer({ locale }: { locale: Locale }) {
  const [expanded, setExpanded] = useState(false);
  const pathname = usePathname();
  const pathSection = resolvePathSection(pathname);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const tagAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastTagSlotRef = useRef(0);
  const playAttemptRef = useRef(0);
  const loadedSrcRef = useRef("");
  const isSwitchingRef = useRef(false);
  const retriedTrackIdRef = useRef<string | null>(null);
  const queue = usePlayerStore((state) => state.queue);
  const sectionQueue = usePlayerStore((state) => state.sectionQueue);
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const next = usePlayerStore((state) => state.next);
  const previous = usePlayerStore((state) => state.previous);
  const stop = usePlayerStore((state) => state.stop);
  const togglePlayback = usePlayerStore((state) => state.togglePlayback);
  const syncPlayback = usePlayerStore((state) => state.syncPlayback);
  const updateTrackPreviewUrl = usePlayerStore((state) => state.updateTrackPreviewUrl);
  const repeatMode = usePlayerStore((state) => state.repeatMode);
  const shuffle = usePlayerStore((state) => state.shuffle);
  const cycleRepeat = usePlayerStore((state) => state.cycleRepeat);
  const toggleShuffle = usePlayerStore((state) => state.toggleShuffle);
  const setShuffle = usePlayerStore((state) => state.setShuffle);
  const playRandom = usePlayerStore((state) => state.playRandom);
  const playFavorites = usePlayerStore((state) => state.playFavorites);
  const setFavoritesQueue = usePlayerStore((state) => state.setFavoritesQueue);
  const favoritesQueue = usePlayerStore((state) => state.favoritesQueue);
  const reset = usePlayerStore((state) => state.reset);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isBuffering, setIsBuffering] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [isResolvingQueue, setIsResolvingQueue] = useState(false);
  const [favoriteTrackIds, setFavoriteTrackIds] = useState<string[]>([]);
  const [isFavoritesAuthenticated, setIsFavoritesAuthenticated] =
    useState(false);
  const tagAudioUrl = process.env.NEXT_PUBLIC_BEAT_TAG_URL ?? "";
  const tagIntervalSeconds =
    Number(process.env.NEXT_PUBLIC_BEAT_TAG_INTERVAL_SECONDS ?? "60") || 60;
  const t = dictionary[locale];

  const refreshFavorites = useCallback(async () => {
    try {
      const res = await fetch("/api/favorites", { cache: "no-store" });
      if (!res.ok) {
        setFavoriteTrackIds([]);
        setIsFavoritesAuthenticated(false);
        return;
      }

      const data = (await res.json()) as {
        favorites?: string[];
        isAuthenticated?: boolean;
      };
      setFavoriteTrackIds(Array.isArray(data.favorites) ? data.favorites : []);
      setIsFavoritesAuthenticated(Boolean(data.isAuthenticated));
    } catch {
      setFavoriteTrackIds([]);
      setIsFavoritesAuthenticated(false);
    }
  }, []);

  useEffect(() => {
    const handleFavoritesChanged = () => {
      void refreshFavorites();
    };

    void refreshFavorites();
    window.addEventListener("favorites:changed", handleFavoritesChanged);

    return () => {
      window.removeEventListener("favorites:changed", handleFavoritesChanged);
    };
  }, [refreshFavorites]);

  useEffect(() => {
    const sourceQueue = sectionQueue.length ? sectionQueue : queue;
    if (!sourceQueue.length || !favoriteTrackIds.length) {
      setFavoritesQueue([]);
      return;
    }

    const trackFavorites = sourceQueue.filter(
      (item) => item.kind === "track" && favoriteTrackIds.includes(item.id),
    );
    const uniqueById = Array.from(
      new Map(trackFavorites.map((item) => [item.id, item])).values(),
    );
    setFavoritesQueue(uniqueById);
  }, [favoriteTrackIds, queue, sectionQueue, setFavoritesQueue]);

  const currentTrackId = currentTrack?.id ?? null;
  const currentTrackKind = currentTrack?.kind ?? null;
  const currentTrackPreviewUrl = currentTrack?.previewUrl ?? "";

  useEffect(() => {
    if (
      !currentTrackId ||
      currentTrackKind !== "track" ||
      currentTrackPreviewUrl ||
      !isPlaying
    ) {
      return;
    }

    let cancelled = false;

    const resolveCurrentTrack = async () => {
      setIsResolvingQueue(true);
      setAudioError(false);

      try {
        const previewUrl = await fetchTrackStreamUrl(currentTrackId);

        if (cancelled) {
          return;
        }

        if (!previewUrl) {
          setAudioError(true);
          syncPlayback(false);
          return;
        }

        updateTrackPreviewUrl(currentTrackId, previewUrl);
      } finally {
        if (!cancelled) {
          setIsResolvingQueue(false);
        }
      }
    };

    void resolveCurrentTrack();

    return () => {
      cancelled = true;
    };
  }, [
    currentTrackId,
    currentTrackKind,
    currentTrackPreviewUrl,
    isPlaying,
    syncPlayback,
    updateTrackPreviewUrl,
  ]);

  useEffect(() => {
    if (pathSection === "ham") {
      if (currentTrack && currentTrack.kind !== "track") {
        reset();
        return;
      }

      if (queue.some((item) => item.kind !== "track")) {
        reset();
      }

      return;
    }

    if (pathSection === "beats") {
      if (currentTrack?.kind === "track") {
        reset();
        return;
      }

      if (queue.some((item) => item.kind === "track")) {
        reset();
      }

      return;
    }

    if (
      (pathSection === "vst" ||
        pathSection === "other" ||
        pathSection === "landing") &&
      (currentTrack || queue.length > 0)
    ) {
      reset();
    }
  }, [pathSection, currentTrack, queue, reset]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);

      if (
        !currentTrack ||
        !tagAudioUrl ||
        tagIntervalSeconds <= 0 ||
        audio.currentTime < tagIntervalSeconds
      ) {
        return;
      }

      const nextSlot = Math.floor(audio.currentTime / tagIntervalSeconds);
      if (nextSlot <= lastTagSlotRef.current) {
        return;
      }

      lastTagSlotRef.current = nextSlot;
      const tagAudio = tagAudioRef.current;

      if (!tagAudio) {
        return;
      }

      tagAudio.currentTime = 0;
      void tagAudio.play().catch(() => {});
    };
    const handleEnded = () => {
      const { repeatMode: mode } = usePlayerStore.getState();
      if (mode === "one") {
        audio.currentTime = 0;
        void audio.play().catch(() => {});
      } else {
        next();
      }
    };
    const handlePause = () => {
      setIsBuffering(false);
      // Assigning a new src pauses the previous source while switching tracks.
      if (isSwitchingRef.current || audio.ended) return;
      syncPlayback(false);
    };
    const handlePlay = () => {
      isSwitchingRef.current = false;
      syncPlayback(true);
    };
    const handleLoadedMetadata = () => setDuration(audio.duration || 0);
    const handleLoading = () => {
      setIsBuffering(true);
      setAudioError(false);
    };
    const handleReady = () => {
      isSwitchingRef.current = false;
      setIsBuffering(false);
    };
    const handleError = () => {
      if (!loadedSrcRef.current) {
        return;
      }

      setIsBuffering(false);
      isSwitchingRef.current = false;

      if (
        currentTrack &&
        currentTrack.kind === "track" &&
        retriedTrackIdRef.current !== currentTrack.id
      ) {
        const failedTrackId = currentTrack.id;
        retriedTrackIdRef.current = failedTrackId;
        invalidateTrackStreamUrl(failedTrackId);
        setIsResolvingQueue(true);
        setAudioError(false);

        void fetchTrackStreamUrl(failedTrackId, { forceRefresh: true })
          .then((freshUrl) => {
            if (usePlayerStore.getState().currentTrack?.id !== failedTrackId) {
              return;
            }

            if (freshUrl) {
              loadedSrcRef.current = "";
              updateTrackPreviewUrl(failedTrackId, freshUrl);
            } else {
              setAudioError(true);
              syncPlayback(false);
            }
          })
          .finally(() => {
            setIsResolvingQueue(false);
          });
        return;
      }

      setAudioError(true);
      syncPlayback(false);
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("play", handlePlay);
    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("loadstart", handleLoading);
    audio.addEventListener("waiting", handleLoading);
    audio.addEventListener("playing", handleReady);
    audio.addEventListener("canplay", handleReady);
    audio.addEventListener("error", handleError);

    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("loadstart", handleLoading);
      audio.removeEventListener("waiting", handleLoading);
      audio.removeEventListener("playing", handleReady);
      audio.removeEventListener("canplay", handleReady);
      audio.removeEventListener("error", handleError);
    };
  }, [
    currentTrack,
    next,
    syncPlayback,
    tagAudioUrl,
    tagIntervalSeconds,
    updateTrackPreviewUrl,
  ]);

  useEffect(() => {
    const attempt = ++playAttemptRef.current;
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    if (!currentTrack) {
      isSwitchingRef.current = true;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      loadedSrcRef.current = "";
      retriedTrackIdRef.current = null;
      lastTagSlotRef.current = 0;
      isSwitchingRef.current = false;
      requestAnimationFrame(() => {
        setCurrentTime(0);
        setDuration(0);
        setIsBuffering(false);
        setAudioError(false);
      });
      return;
    }

    if (!currentTrack.previewUrl) {
      isSwitchingRef.current = true;
      audio.pause();
      loadedSrcRef.current = "";
      lastTagSlotRef.current = 0;
      isSwitchingRef.current = false;

      if (currentTrack.kind === "track") {
        // Track signed URL is resolved lazily by the effect above when isPlaying is true.
        requestAnimationFrame(() => {
          setCurrentTime(0);
          setDuration(0);
          setIsBuffering(false);
          if (isPlaying) {
            setAudioError(false);
          }
        });
        return;
      }

      syncPlayback(false);
      requestAnimationFrame(() => {
        setCurrentTime(0);
        setDuration(0);
        setIsBuffering(false);
        setAudioError(true);
      });
      return;
    }

    if (loadedSrcRef.current !== currentTrack.previewUrl || audio.error) {
      isSwitchingRef.current = true;
      audio.src = currentTrack.previewUrl;
      loadedSrcRef.current = currentTrack.previewUrl;
      lastTagSlotRef.current = 0;
      if (retriedTrackIdRef.current && retriedTrackIdRef.current !== currentTrack.id) {
        retriedTrackIdRef.current = null;
      }
      requestAnimationFrame(() => {
        setCurrentTime(0);
        setDuration(0);
        setAudioError(false);
      });
    }

    if (isPlaying) {
      if (audio.readyState < 3) {
        requestAnimationFrame(() => {
          setIsBuffering(true);
        });
      }

      void audio
        .play()
        .then(() => {
          if (playAttemptRef.current === attempt) {
            isSwitchingRef.current = false;
          }
        })
        .catch((error: unknown) => {
          if (playAttemptRef.current !== attempt) {
            return;
          }

          isSwitchingRef.current = false;
          setIsBuffering(false);

          const errorName = error instanceof Error ? error.name : "";
          if (errorName === "AbortError") {
            return;
          }

          setAudioError(true);
          syncPlayback(false);
        });
    } else {
      isSwitchingRef.current = false;
      audio.pause();
      requestAnimationFrame(() => {
        setIsBuffering(false);
      });
    }
  }, [currentTrack, isPlaying, syncPlayback]);

  const canMoveQueue = queue.length > 1;

  const seekTo = (nextTime: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(nextTime)) {
      return;
    }

    const clamped = Math.max(0, Math.min(nextTime, duration || 0));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  };

  const handlePrimaryAction = async () => {
    if (currentTrack) {
      togglePlayback();
      return;
    }

    if (pathSection !== "ham" || queue.length === 0) {
      return;
    }

    setShuffle(true);
    playRandom(sectionQueue.length ? sectionQueue : queue);
  };

  const handleRandomAll = () => {
    const randomQueue = sectionQueue.length ? sectionQueue : queue;
    if (!randomQueue.length) {
      return;
    }

    setShuffle(true);
    playRandom(randomQueue);
  };

  if (pathSection !== "beats" && pathSection !== "ham") {
    return null;
  }

  return (
    <div
      data-sticky-player
      data-empty={!currentTrack && pathSection !== "ham"}
      className={`${styles.player} fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-line)] bg-[rgba(12,11,9,0.96)] px-1 pb-[max(env(safe-area-inset-bottom),0px)] backdrop-blur sm:px-0`}
    >
      <audio ref={audioRef} preload="metadata" />
      {tagAudioUrl ? (
        <audio ref={tagAudioRef} preload="none" src={tagAudioUrl} />
      ) : null}
      <div className={styles.mini}>
        <div className={styles.track}>
          <p>{currentTrack?.title ?? t.playerReady}</p>
          <small>
            {audioError
              ? locale === "ru"
                ? "Ошибка аудио — повторите Play"
                : "Audio error — retry Play"
              : `${formatSeconds(currentTime)} / ${duration > 0 ? formatSeconds(duration) : (currentTrack?.duration ?? "0:00")}`}
          </small>
        </div>
        <button
          type="button"
          aria-label={isPlaying ? t.pause : t.play}
          onClick={handlePrimaryAction}
          disabled={isResolvingQueue || (!currentTrack && !queue.length)}
        >
          {isPlaying ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button
          type="button"
          aria-label={locale === "ru" ? "Следующий трек" : "Next track"}
          onClick={next}
          disabled={!canMoveQueue}
        >
          <SkipForward size={18} />
        </button>
        <button
          type="button"
          aria-label={locale === "ru" ? "Настройки плеера" : "Player controls"}
          aria-expanded={expanded}
          aria-controls="player-controls"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
        </button>
      </div>
      <div
        id="player-controls"
        data-expanded={expanded}
        className={`${styles.full} mx-auto grid max-w-7xl gap-3 rounded-t-xl border-x border-[var(--color-line)] bg-[rgba(12,11,9,0.98)] px-3 py-2 shadow-[0_-16px_40px_rgba(0,0,0,0.35)] md:grid-cols-[1.4fr_2fr_auto] md:items-center md:gap-4 md:rounded-none md:border-x-0 md:bg-transparent md:px-4 md:py-3 md:shadow-none`}
      >
        <div className="min-w-0 space-y-1">
          <p className="text-[10px] uppercase tracking-[0.22em] text-[var(--color-paper-400)]">
            {t.stickyPlayer}
          </p>
          {currentTrack ? (
            currentTrack.kind === "track" ? (
              <div className="flex items-center gap-2">
                <p className="min-w-0 flex-1 truncate font-sans text-lg uppercase tracking-[0.05em] text-[var(--color-paper-100)] sm:text-xl">
                  {currentTrack.title}
                </p>
                <TrackFavoriteButton
                  trackId={currentTrack.id}
                  isAuthenticated={isFavoritesAuthenticated}
                  locale={locale}
                  size="small"
                />
              </div>
            ) : (
              <Link
                href={`/beats/${currentTrack.slug}`}
                className="block truncate font-sans text-lg uppercase tracking-[0.05em] text-[var(--color-paper-100)] transition-colors hover:text-[var(--color-gold)] sm:text-xl"
              >
                {currentTrack.title}
              </Link>
            )
          ) : (
            <p className="truncate font-sans text-lg uppercase tracking-[0.05em] text-[var(--color-paper-100)] sm:text-xl">
              {t.playerReady}
            </p>
          )}
          <p className="truncate text-[10px] uppercase tracking-[0.15em] text-[var(--color-paper-200)]">
            {currentTrack
              ? currentTrack.kind === "track"
                ? (currentTrack.artistName ?? "HaM")
                : `${currentTrack.mood} / ${currentTrack.bpm} BPM / ${currentTrack.caseNumber}`
              : "Open Archive and press Play"}
          </p>
          {audioError ? (
            <p role="alert" className="text-xs text-red-300">
              {locale === "ru"
                ? "Не удалось загрузить аудио. Нажми Play, чтобы повторить."
                : "Audio could not load. Press Play to retry."}
            </p>
          ) : null}
          {currentTrack && isPlaying && isBuffering && !audioError ? (
            <p role="status" className="text-xs text-[var(--color-paper-400)]">
              {locale === "ru" ? "Загрузка аудио…" : "Loading audio…"}
            </p>
          ) : null}
        </div>

        <div className="space-y-2 md:space-y-2">
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(currentTime, duration || 0)}
            onChange={(event) => seekTo(Number(event.target.value))}
            className="w-full accent-[var(--color-gold)]"
            aria-label="Seek playback"
            disabled={!currentTrack || duration <= 0}
          />
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-[var(--color-paper-400)]">
            <span>{formatSeconds(currentTime)}</span>
            <span>
              {duration > 0
                ? formatSeconds(duration)
                : (currentTrack?.duration ?? "00:00")}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 md:justify-self-end">
          {/* Shuffle */}
          <button
            type="button"
            onClick={() => {
              toggleShuffle();
              if (!shuffle && queue.length > 1) playRandom();
            }}
            disabled={queue.length <= 1}
            aria-label="Shuffle"
            title={shuffle ? "Перемешать: вкл" : "Перемешать: выкл"}
            className={`flex h-9 w-9 items-center justify-center border transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${shuffle ? "border-amber-500 text-amber-500" : "border-[var(--color-line)] text-[var(--color-paper-400)] hover:border-[var(--color-paper-200)] hover:text-[var(--color-paper-100)]"}`}
          >
            <Shuffle size={12} />
          </button>

          <Button
            className="h-9 min-w-9 px-2 md:h-auto md:w-auto md:px-4"
            variant="ghost"
            icon={<SkipBack size={14} />}
            onClick={previous}
            aria-label="Previous beat"
            disabled={!canMoveQueue}
          />
          <Button
            className="h-9 min-w-9 px-2 md:h-auto md:w-auto md:px-4"
            variant={currentTrack ? "primary" : "ghost"}
            icon={
              isResolvingQueue || (isPlaying && isBuffering) ? (
                <span className="h-3 w-3 animate-spin rounded-full border border-current border-t-transparent" />
              ) : isPlaying ? (
                <Pause size={14} />
              ) : (
                <Play size={14} />
              )
            }
            onClick={handlePrimaryAction}
            disabled={
              isResolvingQueue ||
              (!currentTrack && !(pathSection === "ham" && queue.length > 0))
            }
          >
            <span className="hidden md:inline">
              {isResolvingQueue ? "..." : isPlaying ? t.pause : t.play}
            </span>
          </Button>
          <Button
            className="h-9 min-w-9 px-2 md:h-auto md:w-auto md:px-4"
            variant="ghost"
            icon={<Square size={14} />}
            onClick={stop}
            aria-label="Stop beat"
            disabled={!currentTrack}
          >
            <span className="hidden md:inline">{t.stop}</span>
          </Button>
          <Button
            className="h-9 min-w-9 px-2 md:h-auto md:w-auto md:px-4"
            variant="ghost"
            icon={<SkipForward size={14} />}
            onClick={next}
            aria-label="Next beat"
            disabled={!canMoveQueue}
          />

          <Button
            className="h-9 min-w-9 px-2 md:h-auto md:w-auto md:px-4"
            variant="ghost"
            icon={<Dice5 size={14} />}
            onClick={handleRandomAll}
            disabled={
              (sectionQueue.length ? sectionQueue.length : queue.length) === 0
            }
            title={t.randomAllFromSection}
          >
            <span className="hidden md:inline">
              {pathSection === "ham" ? t.playRandomTracks : t.playRandom}
            </span>
          </Button>

          {/* Play Favorites */}
          <Button
            className="h-9 min-w-9 px-2 md:h-auto md:w-auto md:px-4"
            variant="ghost"
            icon={<Heart size={14} />}
            onClick={() => playFavorites(favoritesQueue)}
            disabled={favoritesQueue.length === 0}
            title={
              locale === "ru" ? "Воспроизвести понравившееся" : "Play Favorites"
            }
          >
            <span className="hidden md:inline">
              {locale === "ru" ? "Понравившееся" : "Favorites"}
            </span>
          </Button>

          {/* Repeat */}
          <button
            type="button"
            onClick={cycleRepeat}
            aria-label={`Повтор: ${repeatMode}`}
            title={
              repeatMode === "none"
                ? "Повтор: выкл"
                : repeatMode === "all"
                  ? "Повтор: все"
                  : "Повтор: один трек"
            }
            className={`flex h-9 w-9 items-center justify-center border transition-colors ${repeatMode !== "none" ? "border-amber-500 text-amber-500" : "border-[var(--color-line)] text-[var(--color-paper-400)] hover:border-[var(--color-paper-200)] hover:text-[var(--color-paper-100)]"}`}
          >
            {repeatMode === "one" ? (
              <Repeat1 size={12} />
            ) : (
              <Repeat size={12} />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
