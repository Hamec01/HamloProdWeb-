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
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { TrackFavoriteButton } from "@/components/tracks/track-favorite-button";
import { fetchTrackStreamUrl } from "@/lib/audio/fetch-track-stream-url";
import { dictionary, type Locale } from "@/lib/i18n";
import styles from "./sticky-player.module.css";
import { usePlayerStore, type PlayerQueueItem } from "@/store/player-store";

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
  const queue = usePlayerStore((state) => state.queue);
  const sectionQueue = usePlayerStore((state) => state.sectionQueue);
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const next = usePlayerStore((state) => state.next);
  const previous = usePlayerStore((state) => state.previous);
  const stop = usePlayerStore((state) => state.stop);
  const togglePlayback = usePlayerStore((state) => state.togglePlayback);
  const syncPlayback = usePlayerStore((state) => state.syncPlayback);
  const repeatMode = usePlayerStore((state) => state.repeatMode);
  const shuffle = usePlayerStore((state) => state.shuffle);
  const cycleRepeat = usePlayerStore((state) => state.cycleRepeat);
  const toggleShuffle = usePlayerStore((state) => state.toggleShuffle);
  const setShuffle = usePlayerStore((state) => state.setShuffle);
  const playRandom = usePlayerStore((state) => state.playRandom);
  const playFavorites = usePlayerStore((state) => state.playFavorites);
  const playTrack = usePlayerStore((state) => state.play);
  const setFavoritesQueue = usePlayerStore((state) => state.setFavoritesQueue);
  const favoritesQueue = usePlayerStore((state) => state.favoritesQueue);
  const reset = usePlayerStore((state) => state.reset);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isBuffering, setIsBuffering] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [isResolvingQueue, setIsResolvingQueue] = useState(false);
  const [favoriteTrackIds, setFavoriteTrackIds] = useState<string[]>([]);
  const [likedBeats, setLikedBeats] = useState<PlayerQueueItem[]>([]);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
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
        setLikedBeats([]);
        setIsFavoritesAuthenticated(false);
        return;
      }

      const data = (await res.json()) as {
        favorites?: string[];
        likedBeats?: PlayerQueueItem[];
        isAuthenticated?: boolean;
      };
      setFavoriteTrackIds(Array.isArray(data.favorites) ? data.favorites : []);
      setLikedBeats(Array.isArray(data.likedBeats) ? data.likedBeats : []);
      setIsFavoritesAuthenticated(Boolean(data.isAuthenticated));
    } catch {
      setFavoriteTrackIds([]);
      setLikedBeats([]);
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
    const trackFavorites =
      sourceQueue.length && favoriteTrackIds.length
        ? sourceQueue.filter(
            (item) =>
              item.kind === "track" && favoriteTrackIds.includes(item.id),
          )
        : [];

    const combined =
      pathSection === "beats"
        ? likedBeats
        : pathSection === "ham"
          ? trackFavorites.length
            ? trackFavorites
            : likedBeats
          : [...likedBeats, ...trackFavorites];

    const uniqueById = Array.from(
      new Map(combined.map((item) => [item.id, item])).values(),
    );
    setFavoritesQueue(uniqueById);
  }, [favoriteTrackIds, likedBeats, pathSection, queue, sectionQueue, setFavoritesQueue]);

  useEffect(() => {
    if (
      !currentTrack ||
      currentTrack.kind !== "track" ||
      currentTrack.previewUrl ||
      !queue.length
    ) {
      return;
    }

    let cancelled = false;

    const hydrateTrackQueue = async () => {
      setIsResolvingQueue(true);

      try {
        const resolvedQueue = await Promise.all(
          queue.map(async (track) => {
            if (track.kind !== "track" || track.previewUrl) {
              return track;
            }

            const previewUrl = await fetchTrackStreamUrl(track.id);
            return {
              ...track,
              previewUrl,
            };
          }),
        );

        if (cancelled) {
          return;
        }

        const resolvedCurrentTrack =
          resolvedQueue.find((track) => track.id === currentTrack.id) ?? null;
        if (!resolvedCurrentTrack?.previewUrl) {
          syncPlayback(false);
          return;
        }

        usePlayerStore.getState().play(resolvedCurrentTrack, resolvedQueue);
      } finally {
        if (!cancelled) {
          setIsResolvingQueue(false);
        }
      }
    };

    void hydrateTrackQueue();

    return () => {
      cancelled = true;
    };
  }, [currentTrack, queue, syncPlayback]);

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
      // load() pauses the previous source while a new track is being selected.
      if (audio.readyState > 0) syncPlayback(false);
    };
    const handlePlay = () => syncPlayback(true);
    const handleLoadedMetadata = () => setDuration(audio.duration || 0);
    const handleLoading = () => {
      setIsBuffering(true);
      setAudioError(false);
    };
    const handleReady = () => setIsBuffering(false);
    const handleError = () => {
      setIsBuffering(false);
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
  }, [currentTrack, next, syncPlayback, tagAudioUrl, tagIntervalSeconds]);

  useEffect(() => {
    const attempt = ++playAttemptRef.current;
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    if (!currentTrack) {
      audio.pause();
      audio.removeAttribute("src");
      lastTagSlotRef.current = 0;
      requestAnimationFrame(() => {
        setCurrentTime(0);
        setDuration(0);
        setIsBuffering(false);
        setAudioError(false);
      });
      return;
    }

    if (!currentTrack.previewUrl) {
      audio.pause();
      syncPlayback(false);
      lastTagSlotRef.current = 0;
      requestAnimationFrame(() => {
        setCurrentTime(0);
        setDuration(0);
        setIsBuffering(false);
        setAudioError(true);
      });
      return;
    }

    if (
      audio.src !==
        new URL(currentTrack.previewUrl, window.location.href).href ||
      audio.error
    ) {
      audio.src = currentTrack.previewUrl;
      audio.load();
      lastTagSlotRef.current = 0;
      requestAnimationFrame(() => {
        setCurrentTime(0);
        setDuration(0);
        setAudioError(false);
      });
    }

    if (isPlaying) {
      void audio.play().catch((error: unknown) => {
        if (
          playAttemptRef.current !== attempt ||
          (error instanceof DOMException && error.name === "AbortError")
        )
          return;
        setIsBuffering(false);
        setAudioError(true);
        syncPlayback(false);
      });
    } else {
      audio.pause();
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
      {favoritesOpen ? (
        <div
          role="region"
          aria-label={locale === "ru" ? "Понравившиеся" : "Favorites"}
          className="mx-auto max-w-7xl border-b border-[var(--color-line)] bg-[rgba(15,14,12,0.98)] px-3 py-3 md:px-4"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <p className="text-xs uppercase tracking-[0.18em] text-amber-300">
                {locale === "ru" ? "Понравившееся" : "Favorites"}
                {favoritesQueue.length > 0 ? ` (${favoritesQueue.length})` : ""}
              </p>
              {favoritesQueue.length > 0 ? (
                <button
                  type="button"
                  onClick={() => playFavorites(favoritesQueue)}
                  className="border border-amber-500/70 px-2.5 py-1 text-[11px] uppercase tracking-[0.14em] text-amber-200 transition-colors hover:bg-amber-500/15"
                >
                  {locale === "ru" ? "Воспроизвести всё" : "Play all"}
                </button>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setFavoritesOpen(false)}
              aria-label={locale === "ru" ? "Закрыть понравившиеся" : "Close favorites"}
              className="flex h-7 w-7 items-center justify-center border border-[var(--color-line)] text-[var(--color-paper-300)] hover:text-[var(--color-paper-100)]"
            >
              <X size={14} />
            </button>
          </div>
          {!isFavoritesAuthenticated ? (
            <p className="text-xs text-[var(--color-paper-300)]">
              {locale === "ru"
                ? "Войдите в аккаунт, чтобы сохранять и слушать понравившиеся биты. "
                : "Sign in to save and play your liked beats. "}
              <Link href="/auth" className="text-amber-300 underline" onClick={() => setFavoritesOpen(false)}>
                {locale === "ru" ? "Войти" : "Sign in"}
              </Link>
            </p>
          ) : favoritesQueue.length === 0 ? (
            <p className="text-xs text-[var(--color-paper-300)]">
              {locale === "ru"
                ? "Список пока пуст — нажмите ♥ на карточке бита, и он появится здесь."
                : "No favorites yet — tap ♥ on any beat card and it will appear here."}
            </p>
          ) : (
            <ul className="max-h-56 space-y-1 overflow-y-auto pr-1">
              {favoritesQueue.map((item) => {
                const isActive = currentTrack?.id === item.id;
                const isItemPlaying = isActive && isPlaying;
                return (
                  <li
                    key={item.id}
                    className={`flex items-center justify-between gap-2 border px-2.5 py-1.5 text-xs ${
                      isActive
                        ? "border-amber-500/70 bg-amber-500/10 text-[var(--color-paper-100)]"
                        : "border-[var(--color-line)]/60 bg-[rgba(255,255,255,0.02)] text-[var(--color-paper-200)]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (isItemPlaying) {
                          togglePlayback();
                        } else {
                          playTrack(item, favoritesQueue);
                        }
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      {isItemPlaying ? (
                        <Pause size={13} className="shrink-0 text-amber-400" />
                      ) : (
                        <Play size={13} className="shrink-0 text-amber-300" />
                      )}
                      <span className="truncate font-medium">{item.title}</span>
                      {item.kind !== "track" && item.bpm ? (
                        <span className="hidden shrink-0 text-[10px] uppercase tracking-[0.12em] text-[var(--color-paper-400)] sm:inline">
                          {item.bpm} BPM{item.duration ? ` · ${item.duration}` : ""}
                        </span>
                      ) : null}
                    </button>
                    {item.kind !== "track" ? (
                      <Link
                        href={`/beats/${item.slug}`}
                        onClick={() => setFavoritesOpen(false)}
                        className="shrink-0 text-[10px] uppercase tracking-[0.14em] text-amber-300 hover:underline"
                      >
                        {locale === "ru" ? "Открыть" : "Open"}
                      </Link>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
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
            className={`h-9 min-w-9 px-2 md:h-auto md:w-auto md:px-4 ${favoritesOpen ? "border-amber-500 text-amber-300" : ""}`}
            variant="ghost"
            icon={
              <Heart
                size={14}
                fill={favoritesQueue.length > 0 ? "currentColor" : "none"}
              />
            }
            onClick={() => {
              const nextOpen = !favoritesOpen;
              setFavoritesOpen(nextOpen);
              if (nextOpen && favoritesQueue.length > 0 && !isPlaying) {
                playFavorites(favoritesQueue);
              }
            }}
            aria-expanded={favoritesOpen}
            title={
              locale === "ru" ? "Понравившиеся биты и треки" : "Liked beats and tracks"
            }
          >
            <span className="hidden md:inline">
              {locale === "ru" ? "Понравившееся" : "Favorites"}
              {favoritesQueue.length > 0 ? ` (${favoritesQueue.length})` : ""}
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
