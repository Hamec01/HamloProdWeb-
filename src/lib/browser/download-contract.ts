export async function downloadContract(url: string, orderId: string) {
  const response = await fetch(url, { cache: "no-store", credentials: "same-origin" });
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(result?.error || "Не удалось скачать PDF. Повторите попытку.");
  }
  if (!response.headers.get("Content-Type")?.includes("application/pdf")) throw new Error("Сервер не вернул PDF. Обновите страницу и повторите попытку.");
  const blobUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = `HamloProd-${orderId}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
}
