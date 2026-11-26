import { notFound } from "next/navigation";
import { z } from "zod";
import { ContractEditor } from "@/components/admin/contracts/contract-editor";
import {
  workspaceAdmin,
  workspaceBeats,
} from "@/lib/contracts/workspace/page-data";
import { loadDraft } from "@/lib/contracts/workspace/service";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await workspaceAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [draft, beats] = await Promise.all([
    loadDraft(id).catch((e) => {
      if (e?.status === 404) notFound();
      throw e;
    }),
    workspaceBeats(),
  ]);
  return (
    <ContractEditor
      beats={beats}
      initial={{
        id: draft.id,
        version: draft.version,
        payload: draft.payload,
        state: draft.state,
        orderId: draft.orderId,
      }}
    />
  );
}
