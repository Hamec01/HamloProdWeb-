import { BeatInquiryActions } from "@/components/beats/beat-inquiry-actions";
import Link from "next/link";
import Image from "next/image";
import { Headphones } from "lucide-react";
import { PlayBeatButton } from "@/components/beats/play-beat-button";
import { BeatLikeButton } from "@/components/beats/beat-like-button";
import { BeatShareButton } from "@/components/beats/beat-share-button";
import { getGenreLabel } from "@/lib/beats-taxonomy";
import { type Locale } from "@/lib/i18n";
import {
  formatMarketMoney,
  getBeatPriceForLocale,
  getMarketContext,
} from "@/lib/market";
import type { Beat } from "@/types";
import type { StripeUnavailableReason } from "@/lib/checkout/stripe-availability";
import type { BeatReactionStats } from "@/lib/beats/pagination";
import { beatCoverSrc } from "@/lib/beats/cover-src";
import styles from "./beat-card.module.css";

export function BeatCard({
  beat,
  queue,
  locale,
  hrefBase = "/beats",
  isAuthenticated,
  initialReactionStats,
  stripeAvailable = false,
  paypalAvailable = false,
  paypalUnavailableReason,
  stripeUnavailableReason,
}: {
  beat: Beat;
  queue: Beat[];
  locale: Locale;
  hrefBase?: string;
  isAuthenticated: boolean;
  initialReactionStats?: BeatReactionStats;
  stripeAvailable?: boolean;
  paypalAvailable?: boolean;
  paypalUnavailableReason?: StripeUnavailableReason | null;
  stripeUnavailableReason?: StripeUnavailableReason | null;
}) {
  const href = `${hrefBase}/${beat.slug}`,
    ru = locale === "ru";
  const sold = beat.status === "sold";
  return (
    <article className={styles.card} data-beat-card>
      <Link href={href} className={styles.art} aria-label={beat.title}>
        {beat.coverImageUrl ? (
          <Image
            src={beatCoverSrc(beat)}
            alt=""
            fill
            sizes="72px"
            quality={60}
          />
        ) : (
          <Headphones size={24} aria-hidden="true" />
        )}
      </Link>
      <div className={styles.info}>
        <p className={styles.case}>{beat.caseNumber}</p>
        <h3>
          <Link href={href} className={styles.title}>
            {beat.title}
          </Link>
        </h3>
        <p className={styles.meta}>
          {getGenreLabel(beat.genre, locale)} · {beat.bpm} BPM · {beat.duration}
        </p>
        {beat.status === "reserved" ? (
          <p className={styles.reserved}>
            {ru ? "Забронирован" : "Reserved"}
            {beat.reservationExpiresAt
              ? ` · ${new Intl.DateTimeFormat(ru ? "ru-RU" : "en-GB", { dateStyle: "medium", timeZone: "Europe/Helsinki" }).format(new Date(beat.reservationExpiresAt))}`
              : ""}
          </p>
        ) : null}
        <p className={styles.description}>{beat.description}</p>
      </div>
      <div className={styles.controls}>
        {!sold ? (
          <PlayBeatButton
            compact
            beat={beat}
            queue={queue.filter((item) => item.status !== "sold")}
            locale={locale}
          />
        ) : null}
        <div className={styles.extras}>
          <BeatLikeButton
            beatId={beat.id}
            locale={locale}
            isAuthenticated={isAuthenticated}
            initialStats={initialReactionStats}
          />
          <BeatShareButton
            beatSlug={beat.slug}
            beatTitle={beat.title}
            locale={locale}
          />
        </div>
        {sold ? (
          <span className={styles.sold}>{ru ? "Продан · SOLD" : "SOLD"}</span>
        ) : (
          <span className={styles.price}>
            {formatMarketMoney(
              getBeatPriceForLocale(beat, locale),
              getMarketContext(locale).currency,
              locale,
            )}
          </span>
        )}
        {beat.status === "available" || beat.status === "reserved" ? (
          <div className={styles.buy}>
            <BeatInquiryActions
              compact
              beatId={beat.id}
              beatSlug={beat.slug}
              isAuthenticated={isAuthenticated}
              locale={locale}
              stripeAvailable={stripeAvailable}
              paypalAvailable={paypalAvailable}
              paypalUnavailableReason={paypalUnavailableReason}
              stripeUnavailableReason={stripeUnavailableReason}
              priceUsd={beat.priceUsd}
              priceRub={beat.priceRub}
            />
          </div>
        ) : null}
      </div>
    </article>
  );
}
