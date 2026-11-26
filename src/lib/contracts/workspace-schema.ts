import { z } from "zod";

const text = (max = 180) => z.string().trim().max(max);
const url = text(2000).refine(
  (s) => !s || /^https?:\/\/[^\s]+$/u.test(s),
  "Нужна ссылка http(s)",
);
export const signature = z
  .string()
  .max(700_000)
  .regex(/^$|^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/);
export const contactSchema = z
  .object({
    fullName: text().min(2, "Укажите имя покупателя"),
    stageName: text(120),
    email: text(254).refine(
      (s) => !s || z.email().safeParse(s).success,
      "Проверьте email",
    ),
    country: text(120),
    city: text(120),
    address: text(300),
    phone: text(60),
    notes: text(4000),
  })
  .strict();
export type ContactData = z.infer<typeof contactSchema>;
export const blankContact: ContactData = {
  fullName: "",
  stageName: "",
  email: "",
  country: "",
  city: "",
  address: "",
  phone: "",
  notes: "",
};
export const contractDraftSchema = z
  .object({
    beatId: z.uuid().nullable(),
    contactId: z.uuid().nullable(),
    buyerUserId: z.uuid().nullable(),
    contractDate: text(10).regex(/^\d{4}-\d{2}-\d{2}$/),
    signingCity: text(120),
    languageOrder: z.enum(["en_first", "ru_first"]),
    beatTitleEn: text(),
    deliveryFormats: text(180),
    deliveryDays: z.number().int().min(0).max(365),
    licenseKind: z.enum(["retained", "unreleased"]),
    originalIsrc: text(40),
    originalIswc: text(40),
    youtubeUrl: url,
    spotifyUrl: url,
    appleMusicUrl: url,
    releases: text(4000),
    retainedConfirmed: z.boolean(),
    samplesStatus: z.enum(["UNKNOWN", "NONE_VERIFIED", "DISCLOSED"]),
    samplesDetails: text(4000),
    priorStatus: z.enum(["UNCHECKED", "NONE_VERIFIED", "DISCLOSED"]),
    priorDetails: text(4000),
    contentIdStatus: z.enum(["UNKNOWN", "NOT_ENROLLED", "ENROLLED"]),
    contentIdDetails: text(4000),
    contentIdAcknowledged: z.boolean(),
    buyer: contactSchema.extend({ fullName: text() }),
    newSongTitle: text(300),
    newMasterIsrc: text(40),
    amount: text(20),
    currency: z.enum(["RUB", "USD", "EUR"]),
    paymentMethod: text(300),
    paymentStatus: z.enum(["UNPAID", "PARTIAL", "PAID"]),
    paymentReference: text(180),
    composerName: text(),
    composerShare: text(10),
    writerName: text(),
    writerShare: text(10),
    otherWriters: text(1000),
    otherShare: text(10),
    proSociety: text(300),
    publisher: text(300),
    splitsAgreed: z.boolean(),
    includeSellerSignature: z.boolean(),
    buyerSignature: signature,
    buyerSignatureReviewed: z.boolean(),
    termsConfirmed: z.boolean(),
    dataConsentConfirmed: z.boolean(),
    comments: text(4000),
  })
  .strict();
export type ContractDraftData = z.infer<typeof contractDraftSchema>;

export function decimalMinor(value: string): number | null {
  if (!/^\d{1,7}(?:[.,]\d{1,2})?$/u.test(value.trim())) return null;
  const [whole, fraction = ""] = value.trim().replace(",", ".").split(".");
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(result) && result <= 100_000_000 ? result : null;
}
export function draftIssues(data: ContractDraftData) {
  const issues: string[] = [];
  if (!data.beatId) issues.push("Выберите бит");
  if (data.buyer.fullName.length < 2 || data.buyer.country.length < 2)
    issues.push("Заполните имя и страну покупателя");
  if (!data.paymentMethod) issues.push("Укажите способ оплаты");
  if (!decimalMinor(data.amount))
    issues.push("Укажите положительную сумму с точностью до копеек");
  if (data.paymentStatus !== "PAID") issues.push("Подтвердите полную оплату");
  const shares = [
    data.composerShare,
    data.writerShare,
    data.otherShare || "0",
  ].map(decimalMinor);
  if (
    !data.splitsAgreed ||
    shares.some((s) => s === null) ||
    shares.reduce<number>((a, b) => a + (b || 0), 0) !== 10000
  )
    issues.push("Подтвердите доли композиции: сумма должна быть 100%");
  if (data.samplesStatus === "UNKNOWN" || data.priorStatus === "UNCHECKED")
    issues.push("Проверьте сэмплы и предыдущие лицензии");
  if (
    (data.samplesStatus === "DISCLOSED" && !data.samplesDetails) ||
    (data.priorStatus === "DISCLOSED" && !data.priorDetails)
  )
    issues.push("Опишите раскрытые ограничения");
  if (
    data.contentIdStatus === "UNKNOWN" ||
    (data.contentIdStatus === "ENROLLED" && !data.contentIdAcknowledged)
  )
    issues.push("Проверьте Content ID и подтвердите условия");
  if (
    (data.releases || data.spotifyUrl || data.appleMusicUrl) &&
    !data.retainedConfirmed
  )
    issues.push("Подтвердите условия для опубликованного инструментала");
  if (
    data.licenseKind === "unreleased" &&
    (data.releases || data.spotifyUrl || data.appleMusicUrl)
  )
    issues.push(
      "Для уже опубликованного инструментала выберите сохранение исходного релиза",
    );
  if (!data.includeSellerSignature) issues.push("Включите подпись продавца");
  if (!data.termsConfirmed || !data.dataConsentConfirmed)
    issues.push(
      "Подтвердите согласие покупателя с договором и обработкой данных",
    );
  return issues;
}
export function blankContractDraft(): ContractDraftData {
  return {
    beatId: null,
    contactId: null,
    buyerUserId: null,
    contractDate: new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Berlin",
    }).format(new Date()),
    signingCity: "",
    languageOrder: "en_first",
    beatTitleEn: "",
    deliveryFormats: "WAV + MP3 + STEMS",
    deliveryDays: 3,
    licenseKind: "retained",
    originalIsrc: "",
    originalIswc: "",
    youtubeUrl: "",
    spotifyUrl: "",
    appleMusicUrl: "",
    releases: "",
    retainedConfirmed: false,
    samplesStatus: "UNKNOWN",
    samplesDetails: "",
    priorStatus: "UNCHECKED",
    priorDetails: "",
    contentIdStatus: "UNKNOWN",
    contentIdDetails: "",
    contentIdAcknowledged: false,
    buyer: { ...blankContact },
    newSongTitle: "",
    newMasterIsrc: "",
    amount: "",
    currency: "RUB",
    paymentMethod: "Банковский перевод / по ссылке продавца",
    paymentStatus: "UNPAID",
    paymentReference: "",
    composerName: "",
    composerShare: "",
    writerName: "",
    writerShare: "",
    otherWriters: "",
    otherShare: "0",
    proSociety: "",
    publisher: "",
    splitsAgreed: false,
    includeSellerSignature: true,
    buyerSignature: "",
    buyerSignatureReviewed: false,
    termsConfirmed: false,
    dataConsentConfirmed: false,
    comments: "",
  };
}
