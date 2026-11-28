import { notFound } from "next/navigation";
import { z } from "zod";
import { PayPalReturn } from "@/components/paypal/paypal-return";
import { getLocale } from "@/lib/i18n-server";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "PayPal | HamloProd",
  robots: { index: false, follow: false },
};
export default async function PayPalReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ payment?: string; cancelled?: string }>;
}) {
  const query = await searchParams;
  if (!z.uuid().safeParse(query.payment).success) notFound();
  return (
    <section className="mx-auto w-full max-w-2xl border border-stone-700 bg-stone-950 p-6">
      <PayPalReturn
        paymentId={query.payment!}
        locale={await getLocale()}
        cancelled={query.cancelled === "1"}
      />
    </section>
  );
}
