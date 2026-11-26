import { LicenseSellerForm } from "@/components/admin/license-seller-form";
import { getSellerIdentity } from "@/lib/contracts/seller";
import { workspaceAdmin } from "@/lib/contracts/workspace/page-data";
import Link from "next/link";
export const dynamic = "force-dynamic";
export default async function Page() {
  await workspaceAdmin();
  return (
    <div className="case-panel space-y-6 p-6">
      <Link href="/admin/contracts/new">← Новый договор</Link>
      <h1 className="text-3xl">Настройки продавца и подпись</h1>
      <p>
        Изменения применяются к новым черновикам. Сохранённые договоры сохраняют
        свои данные продавца.
      </p>
      <LicenseSellerForm
        identity={await getSellerIdentity({ strict: false })}
      />
    </div>
  );
}
