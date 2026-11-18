import { PublicHeader } from "./public-header";
import type { Locale } from "@/lib/i18n";
export function SectorHeader({ locale }: { locale: Locale }) {
  return <PublicHeader locale={locale} />;
}
