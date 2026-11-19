import { BeatsContentSection } from "@/components/beats/beats-content-section";
import { getPublicSessionState } from "@/lib/auth/public-session";
import { dictionary } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n-server";
import { localizeBeats } from "@/lib/localize-content";
import { getBeatCatalog, getCatalogReactions } from "@/lib/beats/catalog";
import { normalizeBeatSearch } from "@/lib/beats/search";
import { parseBeatGenre } from "@/lib/beats/pagination";

export default async function BeatsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; genre?: string; q?: string }>;
}) {
  const query = await searchParams;
  const genre = parseBeatGenre(query.genre);
  const search = normalizeBeatSearch(query.q);
  const locale = await getLocale();
  const t = dictionary[locale];
  const [catalog, session] = await Promise.all([
    getBeatCatalog(query.page, genre, search),
    getPublicSessionState(),
  ]);
  const [localizedBeats, carouselBeats, reactions] = await Promise.all([
    localizeBeats(catalog.beats, locale),
    localizeBeats(catalog.carousel, locale),
    getCatalogReactions(
      catalog.beats.map((beat) => beat.id),
      session.userId,
    ),
  ]);

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-sans text-3xl uppercase tracking-wide sm:text-4xl">
            {t.beatsTitle}
          </h1>
          <p className="mt-2 text-sm text-stone-300">
            {locale === "ru"
              ? "Найди свой звук. Слушай и выбирай."
              : "Find your sound. Listen and choose."}
          </p>
        </div>
        <p className="text-sm text-stone-400">
          {catalog.total} {locale === "ru" ? "битов" : "beats"}
        </p>
      </header>
      <BeatsContentSection
        beats={localizedBeats}
        carousel={carouselBeats}
        page={catalog.page}
        pages={catalog.pages}
        total={catalog.total}
        genre={genre}
        query={search}
        reactions={reactions}
        locale={locale}
        isAuthenticated={session.isAuthenticated}
      />
    </section>
  );
}
