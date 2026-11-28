import { PayPalProductButton } from "@/components/paypal/paypal-product-button";
import { canUsePayPal } from "@/lib/payments/paypal/availability";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { DeveloperDiaryDialog } from "@/components/vst/developer-diary-dialog";
import { HpdgVideoGallery } from "@/components/vst/hpdg-video-gallery";
import { getAdminSessionState } from "@/lib/auth/session";
import { getDiaryPosts } from "@/lib/diary/posts";
import { normalizeLocale } from "@/lib/market";
import styles from "./page.module.css";

/** Stripe Payment Link for the "HPDG Beta" product (EUR 9.99, metadata product=hpdg). */
const buyHref =
  process.env.HPDG_BUY_URL?.trim() ||
  "https://buy.stripe.com/8x214pc2Y4mh5bw9YqcjS01";

/** Page media live in the public Contabo bucket under hpdg/site/ (allowed in next.config remotePatterns). */
const MEDIA = `${(
  process.env.S3_PUBLIC_BASE_URL?.trim() ||
  "https://usc1.contabostorage.com/e83fedb37f3543d0bc6c23caf78439e5:hamloprod-public"
).replace(/\/+$/, "")}/hpdg/site`;
const media = (path: string) => `${MEDIA}/${path}`;

const VERSION_LABEL = "0.1.0 Beta 9";
const PRICE = "€9.99";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const isRu = normalizeLocale(rawLocale) === "ru";
  const locale = isRu ? "ru" : "en";

  return {
    title: isRu ? "HPDG Beta 9 — генератор барабанов и баса VST3" : "HPDG Beta 9 — Drum & Bass Generator VST3",
    description: isRu
      ? "HPDG генерирует барабаны и бас прямо в DAW: Boom Bap, Trap, DnB, Techno и Atmospheric, бит под твой луп, MIDI и WAV в один клик. VST3 для Windows."
      : "HPDG generates drums and bass in your DAW: Boom Bap, Trap, DnB, Techno and Atmospheric, beats built around your loop, MIDI and WAV in one drag. VST3 for Windows.",
    alternates: {
      canonical: `https://hamloprod.org/${locale}/vst/hpdg`,
      languages: { en: "https://hamloprod.org/en/vst/hpdg", ru: "https://hamloprod.org/ru/vst/hpdg" },
    },
    openGraph: {
      type: "website",
      siteName: "HamloProd",
      title: "HPDG — HamloProd Drum Generator · VST3",
      description: isRu
        ? "Барабаны и бас для твоих битов — прямо в DAW. Beta 9 для Windows."
        : "Drums and bass for your beats, generated in your DAW. Beta 9 for Windows.",
      images: [{ url: media("beta6/video-poster.jpg"), width: 1920, height: 1080, alt: "HPDG Drum Generator VST3" }],
    },
  };
}

function Sequencer() {
  const rows = [
    { label: "HI-HAT", hits: [0, 2, 4, 6, 8, 10, 12, 14] },
    { label: "SNARE", hits: [4, 12] },
    { label: "KICK", hits: [0, 7, 10] },
    { label: "SUB 808", hits: [0, 3, 7, 10, 11] },
  ];

  return (
    <div className={styles.sequencer} aria-hidden="true">
      <div className={styles.seqHeader}>
        <span>BOOM BAP / CLASSIC</span>
        <span className={styles.bpm}>90 BPM</span>
      </div>
      <div className={styles.seqRows}>
        {rows.map((row) => (
          <div className={styles.seqRow} key={row.label}>
            <span className={styles.seqLabel}>{row.label}</span>
            <span className={styles.seqCells}>
              {Array.from({ length: 16 }, (_, index) => (
                <i className={row.hits.includes(index) ? styles.hit : ""} key={index} />
              ))}
            </span>
          </div>
        ))}
      </div>
      <div className={styles.generateButton}>GENERATE PATTERN</div>
    </div>
  );
}

type Shot = { src: string; width: number; height: number; alt: string };

type Feature = {
  index: string;
  title: string;
  text: string;
  bullets?: string[];
  shot: Shot;
};

function FeatureBlock({ feature, flip = false }: { feature: Feature; flip?: boolean }) {
  return (
    <article className={`${styles.feature} ${flip ? styles.featureFlip : ""}`}>
      <div className={styles.featureCopy}>
        <span className={styles.index}>{feature.index}</span>
        <h3>{feature.title}</h3>
        <p>{feature.text}</p>
        {feature.bullets ? (
          <ul className={styles.featureList}>
            {feature.bullets.map((item) => <li key={item}>{item}</li>)}
          </ul>
        ) : null}
      </div>
      <figure className={styles.screenshot}>
        <Image src={feature.shot.src} width={feature.shot.width} height={feature.shot.height} sizes="(max-width: 900px) 100vw, 58vw" alt={feature.shot.alt} />
      </figure>
    </article>
  );
}

const GENRES = [
  { name: "Boom Bap", styles: ["Classic", "Dusty", "Jazz", "Underground", "LofiRap"] },
  { name: "Trap", styles: ["ATL Classic", "Dark", "Cloud", "Rage", "Memphis", "Luxury"] },
  { name: "DnB", styles: ["Modern", "Roller", "Liquid", "Neurofunk", "Jump-Up", "Breakbeat"] },
  { name: "Techno", styles: ["Peak Time", "Hypnotic", "Minimal", "Detroit", "Dub", "Acid", "Hard"] },
  { name: "Atmospheric", styles: ["Pulse", "Two-Step", "Broken"] },
];

export default async function SectorVstPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocale(rawLocale);
  const isRu = locale === "ru";
  const adminSession = await getAdminSessionState();
  const posts = await getDiaryPosts(locale, adminSession.isAuthenticated);

  const t = isRu
    ? {
        nav: ["Возможности", "Видео", "Обновления", "Что нового", "Купить"],
        heroLead: "Барабаны и бас для твоих битов — прямо в DAW. VST3 для Windows.",
        heroBullets: [
          "Пять жанров, 27 стилей: Boom Bap, Trap, DnB, Techno, Atmospheric",
          "Собирает бит под твой луп или копирует брейк",
          "Перетаскивай MIDI или WAV прямо в любую DAW",
        ],
        heroBuy: `Купить HPDG — ${PRICE}`,
        heroVideo: "Смотреть видео",
        heroMeta: `Версия ${VERSION_LABEL} · Windows 10/11 64-bit · VST3 · без активации`,
        trust: [["5", "жанров"], ["27", "стилей"], ["1478", "семплов"], [PRICE, "Beta 9"]],
        videoTitle: "Посмотри, как это звучит",
        videoText: "Демо и короткие разборы с канала @hpdgvst. Выбери жанр и послушай HPDG в работе.",
        aboutTitle: "Что такое HPDG",
        about: [
          "HPDG пишет барабанные партии и бас за тебя. Выбери жанр и стиль, нажми Generate Pattern — и в сетке появится полный бит: кик, снейр, хэты, перкуссия, тарелки и линия 808 или баса, сразу со своими звуками.",
          "Слушай, меняй то, что не нравится — одну дорожку или весь бит, — и перетаскивай результат в DAW как MIDI или аудио. У каждого стиля свои правила грува, свинга, плотности и сбивок, поэтому каждый клик даёт новый бит в том же стиле, а не случайные ноты.",
        ],
        aboutAlt: "HPDG с бит-паттерном Trap на сетке",
        genresTitle: "Жанры и стили",
        genresNotes: [
          ["Trap", "ATLClassic — разреженные кики и ответы 808; DarkTrap — тёмный бас, длинные опорные ноты и короткие подходы. Trap Rolls: Off / Style / Fills, точная сетка и триоли."],
          ["Techno", "Прямая бочка, хэты на офбитах, перкуссия, свои басовые звуки (включая tech-house кит)."],
          ["Atmospheric", "Ритмы Pulse, Two-Step и Broken с мелодичным басом над минорной гармонией и свой кит барабанов и баса."],
        ],
        genresAlt: "Жанр Atmospheric в HPDG",
        workflowTitle: "От идеи до дорожки",
        workflowText: "Генерируй основу, направляй грув своим семплом и забирай результат в свой проект.",
        sampleTitle: "Стартуй от своего семпла",
        sampleText: "Загрузи WAV, AIFF, FLAC, MP3 или OGG — сразу несколько файлов или перетащи звук на нужную дорожку. Свои звуки сохраняются для жанра и подстиля и остаются после обновлений. HPDG определит темп и тональность, найдёт басовые ноты и соберёт бит под материал. Play w/ HPDG играет твой луп и бит вместе прямо в плагине.",
        sampleBullets: [
          "Sample 1 / 2 / 3 задаёт силу влияния семпла на Guide: 3 следует близко, 1 оставляет ведущим грув жанра.",
          "Copy + Sample Tempo копирует брейк в его собственном темпе на 1–16 тактов; темп DAW не меняется.",
          "Темп округляется до целого BPM, когда длина лупа это подтверждает; лупы читаются целыми тактами.",
          "Ручной выбор тональности имеет приоритет. Оценка помогает, но может ошибаться на сложном аудио.",
        ],
        sampleAlt: "Анализ семпла и Guide generation в HPDG",
        breakTitle: "Разбери брейк на дорожки",
        breakText: "Режим Copy break (K/S/H): брось барабанный брейк, и HPDG расшифрует его удар за ударом в дорожки Kick, Snare и Hi-Hat с исходным таймингом и свингом. Дальше меняй звуки, квантуй сколько хочешь (Quantize), добавь бас, мутируй.",
        breakAlt: "Режим Copy break в HPDG",
        dawTitle: "Прямо в DAW",
        dawText: "Всё, что получилось, уходит в проект одним перетаскиванием.",
        dawBullets: [
          "Export Full MIDI создаёт одну дорожку как drum map: Kick 36, Snare 37, HiHat 38 и другие барабаны на своих нотах, бас ниже.",
          "Кнопка MIDI на дорожке тащит только её партию, кнопка WAV — партию уже со звуком.",
          "Export Loop WAV сохраняет весь микс аудиолупом.",
          "Пока тянешь файл, окно плагина отходит в сторону (FL Studio и другие).",
          "Всё сохраняется вместе с проектом DAW; Presets хранят понравившиеся настройки.",
        ],
        dawAlt: "Перетаскивание MIDI-паттерна из HPDG в DAW",
        lanesTitle: "Каждая дорожка под контролем",
        lanesText: "Каждый инструмент — своя дорожка: HiHat, Hat Accent, OpenHat, Snare, Kick, Kick Ghost, Ride, Cymbal, Sub808.",
        lanes: [
          "RG перегенерирует одну дорожку и оставляет остальные; Mutate делает вариацию всего бита.",
          "S — Solo, M — Mute, L — Lock (защитить дорожку от изменений), C — Clear; < > листают звуки кита.",
          "Strength на каждой дорожке: влево убирает самые слабые удары, вправо добавляет типичные для жанра. На хэтах Trap сначала уходят роллы, четверти остаются.",
          "Intensity 1–5 для всего рэка: 1 — самый простой бит, 5 — самый плотный.",
          "Sub808: количество баса 1 / 2 / 3, – / + сдвигают октаву (Shift — полутон, MIDI-экспорт это сохраняет). Движок HPDG 808: редактор звука, слой семпла, фильтры, Drive, огибающие, Glide и сохранение пресетов. Стереобас, мастер-секция и 200 переработанных пресетов; каждый подстиль использует свои басовые семплы и пресеты.",
          "Rack Vol для всего кита; в сетке паттерна удары можно рисовать и править вручную.",
        ],
        lanesAlt: "Ручка Strength на дорожке HiHat: роллы убраны",
        grooveTitle: "Настрой грув",
        grooveText: "BPM (с Lock и Sync к темпу DAW), Swing, Density, Bars (1, 2, 4, 8, 16), Tempo Mode (Auto, Original, Half-time), Snap (от 1/4 до 1/64, триоли, Adaptive, Micro), Seed (точно повторить генерацию), Playback (Play Flag или Loop Range), Start play with DAW. В расширенном виде — ещё Velocity, Timing и Humanize.",
        updatesTitle: "Обновления прямо в плагине",
        updatesText: "Рядом с версией в шапке плагина есть маленькая кнопка Update.",
        updates: [
          "Нажми её: HPDG спросит у hamloprod.org, вышла ли новая версия — Latest, Update: <версия> или Offline.",
          "Если вышла, нажми ещё раз и один раз введи ключ лицензии. HPDG скачает установщик, проверит, что он целый и не изменён (SHA-256), и запустит его после подтверждения. Сначала сохрани проект и бэкап. После загрузки подтверди запуск установщика и закрой DAW до замены файлов; выполни просьбу установщика закрыть приложения.",
          "Нажми HPDG в шапке — откроется меню: Update, Instruction (руководство), Site.",
          "Нет интернета? HPDG работает как обычно.",
        ],
        keyTitle: "Ключ лицензии",
        keyText: "Выглядит как HPDG-XXXX-XXXX-XXXX-XXXX и приходит на email, с которого ты покупал HPDG. Он нужен только для скачивания и обновлений — все функции работают без него, активации нет. Потерял ключ? Напиши на hello@hamloprod.org с email покупки.",
        updatesAlt: "Шапка HPDG с кнопкой Update рядом с версией",
        guideLabel: "Руководство Beta 8 (PDF, English)",
        reqTitle: "Требования и установка",
        req: [
          "Windows 10 / 11, 64-bit; 64-битная DAW с поддержкой VST3. Проверено в FL Studio.",
          "Один установщик (~188 МБ): плагин, 1478 фабричных семплов и Visual C++ Runtime. Больше ничего качать не нужно, аккаунт не нужен.",
          "Ставится в C:\\Program Files\\Common Files\\VST3\\HPDG.vst3 — после установки пересканируй VST3-плагины в DAW.",
          "Формат: только VST3, только Windows.",
        ],
        devlogTitle: "Что нового",
        devlogArchive: "Старые версии · дневник разработчика",
        releaseNotes: "список изменений",
        changelog: [
          { version: "0.1.0 Beta 8", items: [
            "Boom Bap Underground полностью перестроен: двухтактовые барабаны, четыре семейства грува, собственная басовая линия по реальным кикам и новый кит из 18 звуков. Анализ семпла стал точнее. Проекты Beta 7 продолжают открываться.",
            "Sample 1 / 2 / 3 задаёт силу влияния семпла на Guide; Copy + Sample Tempo копирует брейк в темпе семпла на 1–16 тактов.",
            "Темп определяется целыми BPM, а лупы читаются целыми тактами.",
            "Export Full MIDI создаёт одну дорожку как drum map, с барабанами на отдельных нотах и басом ниже.",
            "Можно загружать WAV, AIFF, FLAC, MP3 и OGG, несколько файлов сразу, или бросать звук прямо на дорожку.",
            "LuxuryTrap и DarkTrap доработаны; DarkTrap получил новый кит из 131 звука с 20 вариантами 808. Всего в библиотеке 1147 аудиосемплов.",
            "Copy Break сохраняет флэмы на дорожке Snare и тихие кики перед снейром на дорожке Kick; шапка рэка стала чище.",
          ] },
          { version: "0.1.0 Beta 7", items: [
            "Разные правила ATLClassic и DarkTrap: кик, хэты и 808, компактный басовый регистр и улучшенная работа по семплу.",
            "Движок HPDG 808 в Sub808: слой семпла, фильтры, Drive с компенсацией уровня, огибающие, пресеты и шесть новых голосов ATL/Dark.",
            "Trap Rolls: Off / Style / Fills. Более точная сетка, триоли и отображение роллов.",
            "Тональность по нотам Basic Pitch с резервным chroma-анализом; ручной выбор сохраняет приоритет.",
            "Исправления треска на окончании нот Sub808 и меньше прерываний аудио при работе с интерфейсом. При высокой нагрузке прерывания ещё возможны.",
          ] },
          { version: "0.1.0 Beta 6", items: ["Установщик и руководство на английском.", "В FAQ объяснено, что такое ключ лицензии."] },
          { version: "0.1.0 Beta 5", items: ["Кнопка Update и обновления прямо в плагине по ключу лицензии.", "Меню HPDG: Update, Instruction, Site."] },
          {
            version: "0.1.0 Beta 3",
            items: [
              "Новый жанр Atmospheric (64 новых семпла).",
              "Intensity 1–5 и ручка Strength на каждой дорожке.",
              "808 в Trap в правильном регистре и с глайдами; синт-саб HPDG по умолчанию.",
              "Окно отходит в сторону, пока тянешь файл в DAW; Guide generation по умолчанию.",
            ],
          },
        ],
        beta2Intro: "Beta 2 углубила работу с семплами и басом, добавила ещё один характер Techno и сделала интерфейс гибче.",
        beta2Items: [
          "Trim Sample: Loop / Play / Stop и курсор воспроизведения по клику на волну",
          "Selection = N bars: темп считается по точному количеству тактов",
          "Sub808 следует MIDI-нотам; − / + меняет октаву, Shift — полутон",
          "Второй Techno-кит в эстетике tech house и 100 новых семплов",
        ],
        buyEyebrow: "РАННИЙ ДОСТУП",
        buyTitle: "Купить HPDG",
        buyText: `HPDG ${VERSION_LABEL} стоит ${PRICE}. После оплаты на email, указанный при оплате приходит ключ лицензии.`,
        tierDescription: "Текущая бета HPDG для Windows и обновления через кнопку Update.",
        tierIncludes: ["VST3-плагин и 1478 фабричных семплов (один установщик ~188 МБ)", "Ключ лицензии на email — обновления прямо в плагине", "Windows 10/11 64-bit · без активации"],
        tierButton: `Купить за ${PRICE}`,
        howTitle: "Как это работает",
        how: "Выбери Stripe или PayPal и укажи email. На него придёт ключ лицензии: с ним скачай HPDG на hamloprod.org/hpdg/download и введи ключ один раз в плагине — дальше новые версии приходят через кнопку Update. Вопросы: hello@hamloprod.org.",
        honest: "Честно: HPDG — бета. Делай бэкапы проектов и пиши нам об ошибках (версия HPDG, Windows, DAW, жанр, стиль, BPM, Seed и шаги).",
        faqTitle: "Частые вопросы",
        faq: [
          ["Нужен ли интернет или активация?", "Нет. Кнопка Update выходит в интернет только когда ты проверяешь или скачиваешь обновление."],
          ["Какие DAW поддерживаются?", "Проверено в FL Studio. Должна работать любая 64-битная DAW для Windows, которая загружает VST3 — если что-то не так, напиши нам."],
          ["Можно ли продавать и выпускать биты, сделанные в HPDG?", "Да. Паттерны, MIDI и аудио, которые ты делаешь в HPDG, — включая встроенные звуки внутри твоих треков — твои: выпускай и продавай их без отчислений. Нельзя только перепродавать или раздавать сами фабричные семплы (как семпл-пак или кит)."],
          ["Есть версия для Mac?", "Нет. HPDG — VST3-плагин только для Windows."],
          ["Как получить HPDG после оплаты?", "Ключ лицензии приходит на email, указанный при оплате. С ним HPDG скачивается на hamloprod.org/hpdg/download."],
          ["Как обновиться?", "Нажми Update в шапке плагина. Или запусти новый установщик поверх старого — проекты и настройки сохранятся."],
          ["Как удалить?", "Параметры Windows → Приложения → HPDG VST3."],
        ],
        adminLabel: "Управление VST-постами",
      }
    : {
        nav: ["Features", "Video", "Updates", "What's new", "Get HPDG"],
        heroLead: "Drums and bass for your beats, generated in your DAW. VST3 for Windows.",
        heroBullets: [
          "Five genres, 27 styles: Boom Bap, Trap, DnB, Techno, Atmospheric",
          "Builds a beat around your own loop or copies a drum break",
          "Drag MIDI or WAV straight into any DAW",
        ],
        heroBuy: `Get HPDG — ${PRICE}`,
        heroVideo: "Watch the video",
        heroMeta: `Version ${VERSION_LABEL} · Windows 10/11 64-bit · VST3 · no activation`,
        trust: [["5", "genres"], ["27", "styles"], ["1478", "samples"], [PRICE, "Beta 9"]],
        videoTitle: "See and hear it in action",
        videoText: "Demos and quick walkthroughs from @hpdgvst. Choose a genre and hear HPDG at work.",
        aboutTitle: "What HPDG is",
        about: [
          "HPDG writes drum patterns and a bass line for you. Pick a genre and a style, press Generate Pattern, and a full beat appears in the grid: kick, snare, hats, percussion, cymbals and an 808 or bass line, already playing with its own sounds.",
          "Listen, change what you don't like — one lane or the whole beat — and drag the result into your DAW as MIDI or audio. Every style has its own rules for groove, swing, density and fills, so each click gives a new beat in the same style, not random notes.",
        ],
        aboutAlt: "HPDG with a Trap pattern in the grid",
        genresTitle: "Genres and styles",
        genresNotes: [
          ["Trap", "ATLClassic: sparse kicks and 808 answers. DarkTrap: darker bass, sustained anchors and short pickups. Trap Rolls: Off / Style / Fills, a finer grid and triplets."],
          ["Techno", "Four-on-the-floor kick, off-beat hats, percussion, its own bass sounds (including a tech-house kit)."],
          ["Atmospheric", "Pulse, Two-Step and Broken rhythms with a melodic bass over minor harmony and its own drum and bass kit."],
        ],
        genresAlt: "The Atmospheric genre in HPDG",
        workflowTitle: "From idea to track",
        workflowText: "Generate the foundation, guide the groove with your sample, and move the result into your project.",
        sampleTitle: "Start from your sample",
        sampleText: "Load WAV, AIFF, FLAC, MP3 or OGG files — several at once, or drop a sound straight onto a lane. Your own lane samples are kept per genre and substyle, including across updates. HPDG estimates tempo and key, finds bass notes, and builds the beat around the material. Play w/ HPDG plays your loop and the beat together inside the plugin.",
        sampleBullets: [
          "Sample 1 / 2 / 3 controls how strongly the sample steers Guide: 3 follows closely, while 1 lets the genre lead.",
          "Copy + Sample Tempo copies a break at its own tempo for 1–16 bars; the DAW tempo stays unchanged.",
          "Tempo lands on a whole BPM when the loop confirms it, and loops are read as whole bars.",
          "Manual key selection takes priority. The estimate is a guide and can be wrong on complex audio.",
        ],
        sampleAlt: "Sample Analysis and Guide generation in HPDG",
        breakTitle: "Turn a break into lanes",
        breakText: "Copy break (K/S/H): drop a drum break and HPDG transcribes it hit by hit into Kick, Snare and Hi-Hat lanes with the original timing and swing. Then swap the sounds, quantize as much as you like (Quantize), add a bass line, mutate it.",
        breakAlt: "Copy break mode in HPDG",
        dawTitle: "Into your DAW",
        dawText: "Whatever you made goes into your project with one drag.",
        dawBullets: [
          "Export Full MIDI writes one drum-map track: Kick 36, Snare 37, HiHat 38 and the other drums on their own notes, with bass below.",
          "The MIDI button on a lane drags just that part; the WAV button drags it rendered with its sound.",
          "Export Loop WAV saves the full mix as an audio loop.",
          "While you drag, the plugin window steps aside once the file leaves it (FL Studio and others).",
          "Everything is saved with your DAW project; Presets keep settings you like.",
        ],
        dawAlt: "Dragging a MIDI pattern from HPDG into a DAW",
        lanesTitle: "Control every lane",
        lanesText: "Each instrument is one lane: HiHat, Hat Accent, OpenHat, Snare, Kick, Kick Ghost, Ride, Cymbal, Sub808.",
        lanes: [
          "RG regenerates one lane and keeps the rest; Mutate makes a variation of the whole beat.",
          "S Solo, M Mute, L Lock (protect a lane from changes), C Clear; < > flip through the kit sounds.",
          "Strength per lane: left removes the weakest hits, right adds hits typical for the genre. On Trap hats it removes whole rolls first and keeps the quarter notes.",
          "Intensity 1–5 for the whole rack: 1 is the simplest beat, 5 the busiest.",
          "Sub808: bass amount 1 / 2 / 3, – / + shift the octave (Shift — a semitone; MIDI export keeps it). The HPDG 808 engine includes a sound editor, sample layer, filters, Drive, envelopes, Glide and preset saving. Stereo bass, a master stage and 200 refitted presets; each substyle uses its own bass samples and presets.",
          "Rack Vol for the whole kit; the pattern grid lets you draw and edit hits by hand.",
        ],
        lanesAlt: "Strength knob on the HiHat lane: rolls removed",
        grooveTitle: "Shape the groove",
        grooveText: "BPM (with Lock and Sync to the DAW tempo), Swing, Density, Bars (1, 2, 4, 8, 16), Tempo Mode (Auto, Original, Half-time), Snap (1/4 to 1/64, triplets, Adaptive, Micro), Seed (repeat a generation exactly), Playback (Play Flag or Loop Range), Start play with DAW. Advanced view adds Velocity, Timing and Humanize.",
        updatesTitle: "Updates inside the plugin",
        updatesText: "Next to the version in the header there is a small Update button.",
        updates: [
          "Click it: HPDG asks hamloprod.org whether a new version is out — Latest, Update: <version> or Offline.",
          "When a new version is out, click again and enter your license key once. HPDG downloads the installer, checks that it is complete and unchanged (SHA-256), and starts it when you confirm. Save your project and a backup first. Confirm the installer launch, then close the DAW before files are replaced and follow any request to close applications.",
          "Click HPDG in the header for the menu: Update, Instruction (the guide), Site.",
          "No internet? HPDG works exactly as before.",
        ],
        keyTitle: "Your license key",
        keyText: "Looks like HPDG-XXXX-XXXX-XXXX-XXXX and comes by email to the address you used to buy HPDG. It is only for downloads and updates — every feature works without it, and there is no activation. Lost it? Write to hello@hamloprod.org from your purchase email.",
        updatesAlt: "HPDG header with the Update button next to the version",
        guideLabel: "Beta 8 guide (PDF, English)",
        reqTitle: "Requirements and install",
        req: [
          "Windows 10 / 11, 64-bit; a 64-bit DAW with VST3 support. Tested in FL Studio.",
          "One installer (~188 MB): the plugin, 1478 factory samples and the Visual C++ Runtime. Nothing else to download, no account.",
          "Installs to C:\\Program Files\\Common Files\\VST3\\HPDG.vst3 — rescan VST3 plugins in your DAW.",
          "Format: VST3 plugin only, Windows only.",
        ],
        devlogTitle: "What's new",
        devlogArchive: "Earlier versions · developer diary",
        releaseNotes: "release notes",
        changelog: [
          { version: "0.1.0 Beta 8", items: [
            "Boom Bap Underground rebuilt: two-bar drums, four groove families, its own bass line on the real kicks and a new 18-sound kit. Sample analysis is now more accurate. Beta 7 projects still open.",
            "Sample 1 / 2 / 3 controls Guide influence; Copy + Sample Tempo copies a break at the sample tempo for 1–16 bars.",
            "Tempo detection lands on whole BPMs, and loops are read as whole bars.",
            "Export Full MIDI writes one drum-map track, with every drum on its own note and bass below.",
            "Load WAV, AIFF, FLAC, MP3 or OGG files, several at once, or drop a sound directly onto a lane.",
            "LuxuryTrap and DarkTrap refined; DarkTrap gets a new 131-sound kit with 20 808s. The library now contains 1147 audio samples.",
            "Copy Break keeps snare flams on the Snare lane and quiet pre-snare kicks on Kick; the rack header is cleaner.",
          ] },
          { version: "0.1.0 Beta 7", items: [
            "Distinct ATLClassic and DarkTrap kick, hat and 808 rules, a compact bass register and improved sample guidance.",
            "The HPDG 808 engine in Sub808: sample layer, filters, level-compensated Drive, envelopes, presets and six new ATL/Dark voices.",
            "Trap Rolls: Off / Style / Fills. A finer grid, triplets and clearer roll notes.",
            "Key estimation from Basic Pitch notes with a chroma fallback. Manual key selection keeps priority.",
            "Fixes for Sub808 note-end crackle and fewer UI-related audio interruptions. Heavy load can still cause interruptions.",
          ] },
          { version: "0.1.0 Beta 6", items: ["The installer and the guide in English.", "The FAQ explains the license key."] },
          { version: "0.1.0 Beta 5", items: ["The Update button and in-plugin updates with your license key.", "The HPDG menu: Update, Instruction, Site."] },
          {
            version: "0.1.0 Beta 3",
            items: [
              "New genre Atmospheric (64 new samples).",
              "Intensity 1–5 and a Strength knob on every lane.",
              "Trap 808 in the right register with glides; HPDG synth sub by default.",
              "The window steps aside while you drag into the DAW; Guide generation by default.",
            ],
          },
        ],
        beta2Intro: "Beta 2 deepened sample and bass control, added another Techno character, and made the interface more flexible.",
        beta2Items: [
          "Trim Sample: Loop / Play / Stop plus click-to-position playback",
          "Selection = N bars calculates tempo from an exact bar count",
          "Sub808 follows written MIDI notes; − / + changes octave, Shift changes semitone",
          "A second Techno kit focused on tech house, plus 100 new samples",
        ],
        buyEyebrow: "EARLY ACCESS",
        buyTitle: "Get HPDG",
        buyText: `HPDG ${VERSION_LABEL} costs ${PRICE}. After payment, your license key is sent to the email entered at checkout.`,
        tierDescription: "The current HPDG beta for Windows plus updates through the Update button.",
        tierIncludes: ["VST3 plugin and 1147 factory samples (one ~160 MB installer)", "License key by email — updates right in the plugin", "Windows 10/11 64-bit · no activation"],
        tierButton: `Buy for ${PRICE}`,
        howTitle: "How it works",
        how: "Choose Stripe or PayPal and enter your email. Your license key arrives there: download HPDG at hamloprod.org/hpdg/download and enter the key once in the plugin — new versions then arrive through its Update button. Questions: hello@hamloprod.org.",
        honest: "Honest note: HPDG is in beta. Keep backups of your projects and tell us about bugs (HPDG version, Windows, DAW, genre, style, BPM, Seed and the steps).",
        faqTitle: "FAQ",
        faq: [
          ["Does it need internet or activation?", "No. The Update button uses the internet only when you check for or download an update."],
          ["Which DAWs?", "Tested in FL Studio. Any 64-bit Windows DAW that loads VST3 should work — tell us if something doesn't."],
          ["Can I sell and release beats made with HPDG?", "Yes. Patterns, MIDI and audio you make with HPDG — including the factory sounds inside your tracks — are yours to release and sell, royalty-free. You just can't resell or share the factory samples themselves (as a sample pack or kit)."],
          ["Is there a Mac version?", "No. HPDG is a VST3 plugin for Windows only."],
          ["How do I get HPDG after paying?", "Your license key is sent to the email entered at checkout. With it you download HPDG at hamloprod.org/hpdg/download."],
          ["How do I update?", "Press Update in the plugin header. Or run the new installer over the old one — projects and settings stay."],
          ["How do I uninstall?", "Windows Settings → Apps → HPDG VST3."],
        ],
        adminLabel: "VST post management",
      };

  const beta9Updates = isRu
    ? [
      { title: "Boom Bap завершён", text: "Пять подстилей: Classic, Dusty, Jazz, Underground и LofiRap. Gold убран: проекты с Gold открываются как Classic." },
      { title: "Dusty перестроен", text: "Расслабленный грув вне сетки: спешащий снейр, пьяный кик и дорожки со встречным свингом. Собственный Dusty-кит и более глубокое влияние Guide by Sample." },
      { title: "Новый Jazz", text: "Свинг на райде, педаль хэта на 2 и 4, ответы снейра и кика без бэкбита и шагающий контрабас. Собственный Jazz-кит." },
      { title: "LofiRap перестроен", text: "Ленивые запаздывающие хэты, медленный темп (чаще 74–80 BPM), низкий протяжный бас по кикам и свой Lofi-кит. [C] добавляет тёплую ламповую компрессию, [N] — виниловый шум, приглушаемый киком и снейром." },
      { title: "У каждого подстиля свои звуки", text: "Generate, кнопки < > и список дорожки используют один кит подстиля. На басовой дорожке чередуются собственные басовые семплы подстиля и его пресеты HPDG 808." },
      { title: "Твои семплы сохраняются", text: "Правый клик по имени семпла → Load new sample: звук сохраняется в пользовательской папке для жанра и подстиля, остаётся после закрытия плагина, обновления и переустановки и участвует в Generate. Удаляй свои семплы, скрывай фабричные и восстанавливай их в любой момент." },
      { title: "Басовая дорожка стала лучше", text: "Движок HPDG 808 с мастер-секцией теперь работает в стерео, без треска, с 200 переработанными басовыми пресетами." },
      { title: "1478 аудиосемплов", text: "Полная библиотека с новыми Dusty-, Jazz- и Lofi-китами и текстурами винилового шума." },
    ]
    : [
      { title: "Boom Bap, finished", text: "Five substyles: Classic, Dusty, Jazz, Underground and LofiRap. Gold was removed; Gold projects open as Classic." },
      { title: "Dusty, rebuilt", text: "The laid-back, off-grid feel: a rushed snare, a drunk kick, lanes swinging against each other, with its own Dusty kit and deeper Guide by Sample influence." },
      { title: "Jazz, new", text: "Swing on the ride, the hi-hat foot on 2 and 4, snare and kick comping, no backbeat, and a walking upright bass. Its own Jazz kit." },
      { title: "LofiRap, rebuilt", text: "Lazy late hats, slow tempos (mostly 74–80 BPM), a low held bass that follows the kick and its own Lofi kit. [C] adds warm tube compression; [N] adds vinyl noise under the beat, ducked by the kick and snare." },
      { title: "Every substyle plays its own sounds", text: "Generate, the < > keys and the lane list stay inside the substyle's kit; the bass lane rotates the substyle's own bass samples and HPDG 808 presets." },
      { title: "Your own samples, kept", text: "Right-click a lane's sample name and Load new sample: it is saved in your user folder for that genre and substyle, stays after closing the plugin, survives updates and reinstalls, and Generate uses it with the kit. Delete your own samples, hide factory sounds and restore them any time." },
      { title: "Better bass lane", text: "The HPDG 808 engine with its master stage, now in stereo, without crackles, and with 200 refitted bass presets." },
      { title: "1478 audio samples", text: "The full library with new Dusty, Jazz and Lofi kits and vinyl noise textures." },
    ];

  const features: Feature[] = [
    { index: "01", title: t.sampleTitle, text: t.sampleText, bullets: t.sampleBullets, shot: { src: media("beta6/guide.webp"), width: 1600, height: 833, alt: t.sampleAlt } },
    { index: "02", title: t.breakTitle, text: t.breakText, shot: { src: media("beta6/copybreak.webp"), width: 1600, height: 833, alt: t.breakAlt } },
    { index: "03", title: t.dawTitle, text: t.dawText, bullets: t.dawBullets, shot: { src: media("beta6/daw-drag.webp"), width: 1600, height: 900, alt: t.dawAlt } },
  ];

  // Dev log: built-in release notes + VST/general posts, newest first. The newest entry is
  // always open; older ones are <details> (click opens, click again closes).
  // Show the current release date; older dates only order the archived notes.
  type DevlogEntry = { id: string; date: number; title: string; showDate: boolean; content: ReactNode };
  const formatDevlogDate = (time: number) =>
    new Intl.DateTimeFormat(isRu ? "ru-RU" : "en-GB", { day: "numeric", month: "short", year: "numeric" }).format(time);
  const builtInSortKeys = [Date.UTC(2026, 10, 23, 12), Date.UTC(2026, 10, 14, 12), Date.UTC(2026, 10, 6, 12), Date.UTC(2026, 9, 20, 12), Date.UTC(2026, 9, 20, 10), Date.UTC(2026, 9, 16)];
  const devlogEntries: DevlogEntry[] = [
    ...[{ version: "0.1.0 Beta 9", items: beta9Updates.map((item) => item.text) }, ...t.changelog].map((release, index) => ({
      id: `release-${release.version}`,
      date: builtInSortKeys[index],
      title: `HPDG ${release.version}`,
      showDate: index === 0,
      content: (
        <div className={styles.releaseNotes}>
          <ol className={styles.updateList}>
            {release.items.map((item, i) => <li key={item}><span>{String(i + 1).padStart(2, "0")}</span>{item}</li>)}
          </ol>
        </div>
      ),
    })),
    {
      id: "beta2",
      date: Date.UTC(2026, 9, 13),
      title: "HPDG 0.1.0 Beta 2",
      showDate: false,
      content: (
        <div className={styles.releaseNotes}>
          <p className={styles.releaseIntro}>{t.beta2Intro}</p>
          <ol className={styles.updateList}>
            {t.beta2Items.map((item, index) => <li key={item}><span>{String(index + 1).padStart(2, "0")}</span>{item}</li>)}
          </ol>

        </div>
      ),
    },
  ].sort((a, b) => b.date - a.date);
  const [latestEntry, ...olderEntries] = devlogEntries;
  const entryMeta = (entry: DevlogEntry) => (entry.showDate ? formatDevlogDate(entry.date) : t.releaseNotes);

  return (
    <div className={styles.page}>
      <nav className={styles.localNav} aria-label={isRu ? "Разделы страницы" : "Page sections"}>
        <a href="#features">{t.nav[0]}</a>
        <a href="#video">{t.nav[1]}</a>
        <a href="#updates">{t.nav[2]}</a>
        <a href="#beta9">{t.nav[3]}</a>
        <a href="#support">{t.nav[4]}</a>
        <DeveloperDiaryDialog posts={posts} locale={locale} isAdmin={adminSession.isAuthenticated} />
      </nav>

      <section className={styles.hero}>
        <Image className={styles.heroMark} src={media("logo-white.webp")} width={850} height={1024} alt="" priority />
        <div className={styles.heroGrid}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>BETA 9 · WINDOWS 10/11 · VST3</p>
            <Image className={styles.heroLogo} src={media("logo-white.webp")} width={106} height={128} alt="HPDG" priority />
            <h1>HPDG <span className={styles.heroVersion}>Beta 9</span></h1>
            <p className={styles.heroSubtitle}>HAMLOPROD DRUM GENERATOR</p>
            <p className={styles.heroLead}>{t.heroLead}</p>
            <ul className={styles.heroBullets}>
              {t.heroBullets.map((item) => <li key={item}>{item}</li>)}
            </ul>
            <div className={styles.heroActions}>
              <a className={styles.primaryButton} href="#support">
                {t.heroBuy}<span>↓</span>
              </a>
              <a className={styles.secondaryButton} href="#video">
                <span aria-hidden="true">▶</span>{t.heroVideo}
              </a>
            </div>
            <p className={styles.heroMeta}>{t.heroMeta}</p>
          </div>
          <Sequencer />
        </div>
      </section>

      <section className={styles.trustStrip} aria-label={isRu ? "Основные факты" : "Key facts"}>
        {t.trust.map(([value, label]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}
      </section>

      <section className={styles.releaseSpotlight} id="beta9" aria-labelledby="beta9-title">
        <header className={styles.sectionHeader}>
          <span>{isRu ? "НОВЫЙ РЕЛИЗ / 0.1.0 BETA 9 · 23 НОЯБРЯ 2026" : "NEW RELEASE / 0.1.0 BETA 9 · 23 NOVEMBER 2026"}</span>
          <h2 id="beta9-title">{isRu ? "Что нового в Beta 9" : "What's new in Beta 9"}</h2>
          <p>{isRu
            ? "Где сейчас HPDG. Boom Bap завершён — все пять подстилей. В Trap готовы ATL Classic, Dark Trap и Luxury Trap. Drum & Bass, Techno и Atmospheric уже генерируют полные паттерны, но ещё дорабатываются. Цель — Beta 10 до конца года с завершёнными Boom Bap, Trap, Drum & Bass и Techno."
            : "Where HPDG stands. Boom Bap is finished — all five substyles. Trap has three finished substyles: ATL Classic, Dark Trap and Luxury Trap. Drum & Bass, Techno and Atmospheric already generate full patterns but are still in progress. Goal: Beta 10 by the end of the year, with Boom Bap, Trap, Drum & Bass and Techno finished."}</p>
        </header>
        <HpdgVideoGallery isRu={isRu} featuredOnly />
        <div className={styles.releaseCards}>
          {beta9Updates.map((item) => <article key={item.title}><h3>{item.title}</h3><p>{item.text}</p></article>)}
        </div>
        <div className={styles.releaseLinks}>
          <a href="#devlog">{isRu ? "История версий" : "Release history"}</a>
          <a href="/hpdg/releases/beta9/BETA-RELEASE.txt" target="_blank" rel="noreferrer">{isRu ? "Изменения Beta 9 (EN)" : "Beta 9 release notes"}</a>
          <a href="/hpdg/releases/beta9/HPDG_VST3_Setup_0.1.0-beta.9.exe.sha256" download>SHA-256</a>
          <a href={`/hpdg/download?lang=${locale}`}>{isRu ? "Скачать по своему ключу" : "Download with your key"}</a>
        </div>
      </section>

      <section className={styles.videoSection} id="video">
        <header className={styles.sectionHeader}>
          <span>HPDG / YOUTUBE</span>
          <h2>{t.videoTitle}</h2>
          <p>{t.videoText}</p>
        </header>
        <HpdgVideoGallery isRu={isRu} />
        <details className={styles.directVideo}>
          <summary>{isRu ? "Обзор Beta 6 — смотреть без YouTube" : "Beta 6 overview — watch without YouTube"}</summary>
          <div className={styles.videoFrame}>
            <video controls preload="none" playsInline poster={media("beta6/video-poster.jpg")}>
              <source src={media("beta6/hpdg-beta6-demo-720p.mp4")} type="video/mp4" media="(max-width: 900px)" />
              <source src={media("beta6/hpdg-beta6-demo-1080p.mp4")} type="video/mp4" />
              <a href={media("beta6/hpdg-beta6-demo-720p.mp4")}>HPDG Beta 6 demo (MP4)</a>
            </video>
          </div>
        </details>
      </section>

      <section className={styles.aboutSection}>
        <div className={styles.aboutCopy}>
          <span className={styles.index}>HPDG</span>
          <h2>{t.aboutTitle}</h2>
          {t.about.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        </div>
        <figure className={styles.aboutShot}>
          <Image src={media("beta6/main-trap.webp")} width={1600} height={1003} sizes="(max-width: 900px) 100vw, 60vw" alt={t.aboutAlt} />
        </figure>
      </section>

      <section className={styles.genresSection} id="genres">
        <header className={styles.sectionHeader}>
          <span>5 GENRES / 27 STYLES</span>
          <h2>{t.genresTitle}</h2>
        </header>
        <div className={styles.genreGrid}>
          {GENRES.map((genre) => (
            <article key={genre.name} className={styles.genreCard}>
              <h3>{genre.name}</h3>
              <p>{genre.styles.join(" · ")}</p>
            </article>
          ))}
        </div>
        <div className={styles.genreDetail}>
          <ul className={styles.genreNotes}>
            {t.genresNotes.map(([name, text]) => <li key={name}><strong>{name}</strong>{text}</li>)}
          </ul>
          <figure className={styles.screenshot}>
            <Image src={media("beta6/atmospheric.webp")} width={1600} height={1003} sizes="(max-width: 900px) 100vw, 55vw" alt={t.genresAlt} />
          </figure>
        </div>
      </section>

      <section className={styles.features} id="features">
        <header className={styles.sectionHeader}>
          <span>WORKFLOW</span>
          <h2>{t.workflowTitle}</h2>
          <p>{t.workflowText}</p>
        </header>
        {features.map((feature, index) => <FeatureBlock feature={feature} flip={index % 2 === 1} key={feature.index} />)}
      </section>

      <section className={styles.lanes}>
        <div className={styles.lanesCopy}>
          <span className={styles.index}>04</span>
          <h2>{t.lanesTitle}</h2>
          <p className={styles.lanesLead}>{t.lanesText}</p>
          <ul>
            {t.lanes.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
        <figure className={styles.lanesImage}>
          <Image src={media("beta6/lanes-strength.webp")} width={1600} height={1003} sizes="(max-width: 900px) 100vw, 62vw" alt={t.lanesAlt} />
        </figure>
      </section>

      <section className={styles.grooveSection}>
        <span className={styles.index}>05</span>
        <h2>{t.grooveTitle}</h2>
        <p>{t.grooveText}</p>
      </section>

      <section className={styles.updatesSection} id="updates">
        <div className={styles.updatesCopy}>
          <span className={styles.index}>UPDATE</span>
          <h2>{t.updatesTitle}</h2>
          <p>{t.updatesText}</p>
          <ul>
            {t.updates.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
        <div className={styles.updatesSide}>
          <figure className={styles.updatesShot}>
            <Image src={media("beta6/header-update.webp")} width={1120} height={300} sizes="(max-width: 900px) 100vw, 45vw" alt={t.updatesAlt} />
          </figure>
          <div className={styles.keyCard}>
            <strong>{t.keyTitle}</strong>
            <code>HPDG-XXXX-XXXX-XXXX-XXXX</code>
            <p>{t.keyText}</p>
          </div>
        </div>
      </section>

      <section className={styles.reqSection}>
        <header className={styles.sectionHeader}>
          <span>WINDOWS / VST3</span>
          <h2>{t.reqTitle}</h2>
        </header>
        <ul className={styles.reqList}>
          {t.req.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </section>

      <section className={styles.devlog} id="devlog">
        <header className={styles.sectionHeader}>
          <span>DEV LOG</span>
          <h2>{t.devlogTitle}</h2>
          <a href="/hpdg/releases/beta8/HPDG_Beta8_Guide_EN.pdf" target="_blank" rel="noreferrer">{t.guideLabel} ↗</a>
        </header>
        {latestEntry ? (
          <div className={styles.devlogLatest}>
            {latestEntry.showDate ? (
              <time className={styles.devlogDate}>{entryMeta(latestEntry)}</time>
            ) : (
              <h3 className={styles.releaseTitle}>{latestEntry.title}</h3>
            )}
            {latestEntry.content}
          </div>
        ) : null}
        {olderEntries.length ? (
          <div className={styles.devlogArchive}>
            <p className={styles.devlogArchiveLabel}>{t.devlogArchive}</p>
            {olderEntries.map((entry) => (
              <details key={entry.id} className={styles.devlogItem} id={entry.id === "beta2" ? "beta2" : undefined}>
                <summary>
                  <span>{entry.title}</span>
                  <time>{entryMeta(entry)}</time>
                </summary>
                <div className={styles.devlogBody}>{entry.content}</div>
              </details>
            ))}
          </div>
        ) : null}
      </section>

      <section className={styles.supportSection} id="support">
        <div className={styles.supportIntro}>
          <p className={styles.eyebrow}>{t.buyEyebrow}</p>
          <h2>{t.buyTitle}</h2>
          <p>{t.buyText}</p>
        </div>
        <div className={styles.tierGrid}>
          <article className={styles.tierCard}>
            <Image src={media("item-01.webp")} width={696} height={464} sizes="(max-width: 700px) 100vw, 33vw" alt="" />
            <div className={styles.tierBody}>
              <p className={styles.tierPrice}>{PRICE}</p>
              <h3>HPDG {VERSION_LABEL}</h3>
              <p className={styles.tierDescription}>{t.tierDescription}</p>
              <ul>
                {t.tierIncludes.map((item) => <li key={item}>{item}</li>)}
              </ul>
              <a className={styles.tierButton} href={buyHref} target="_blank" rel="noreferrer">
                {t.tierButton}<span aria-hidden="true">↗</span>
              </a>
              {(await canUsePayPal()) ? <PayPalProductButton sandbox={process.env.PAYPAL_MODE?.trim() === "sandbox"} product="hpdg" locale={locale} className={styles.tierButton} /> : null}
            </div>
          </article>
        </div>
        <div className={styles.supportNote}>
          <strong>{t.howTitle}</strong>
          <p>{t.how}</p>
          <p>{t.honest}</p>
          <span>Windows 10/11 64-bit · VST3</span>
        </div>
      </section>

      <section className={styles.faq}>
        <header className={styles.sectionHeader}>
          <span>FAQ</span>
          <h2>{t.faqTitle}</h2>
        </header>
        <div className={styles.faqGrid}>
          {t.faq.map(([question, answer], index) => (
            <details key={question} open={index === 0}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <aside className={styles.supportNote}>
        <strong>HPDG 808</strong>
        <p>{isRu ? "Басовый движок HPDG как отдельный бесплатный инструмент: 200 пресетов, VST3 и Standalone." : "The HPDG bass engine as a separate free instrument: 200 presets, VST3 and Standalone."}</p>
        <Link href={`/${locale}/vst/hpdg808`}>
          {isRu ? "Открыть HPDG 808 →" : "Explore HPDG 808 →"}
        </Link>
      </aside>

    </div>
  );
}
