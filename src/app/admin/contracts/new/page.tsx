import { ContractEditor } from "@/components/admin/contracts/contract-editor";
import {
  workspaceAdmin,
  workspaceBeats,
} from "@/lib/contracts/workspace/page-data";
export const dynamic = "force-dynamic";
export default async function Page() {
  await workspaceAdmin();
  return <ContractEditor beats={await workspaceBeats()} />;
}
