import { CustomerManager } from "@/components/admin/contracts/customer-manager";
import { workspaceAdmin } from "@/lib/contracts/workspace/page-data";
export const dynamic = "force-dynamic";
export default async function Page() {
  await workspaceAdmin();
  return <CustomerManager />;
}
