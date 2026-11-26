import { AdminBeatCrudManager } from "@/components/admin/admin-beat-crud-manager";
import { requireAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/client";
import { getAdminBeats } from "@/services/content";

export const dynamic = "force-dynamic";

export default async function AdminBeatsPage() {
  await requireAdminSession();
  const [beats, deliveries] = await Promise.all([
    getAdminBeats(),
    prisma.beatDelivery.findMany({ where: { url: { not: "" } }, select: { beatId: true } }),
  ]);

  return <AdminBeatCrudManager beats={beats} linkedBeatIds={deliveries.map((delivery) => delivery.beatId)} />;
}
