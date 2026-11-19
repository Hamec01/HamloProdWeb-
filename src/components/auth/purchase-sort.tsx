"use client";

export function PurchaseSort({
  value,
  locale,
}: {
  value: string;
  locale: "ru" | "en";
}) {
  return (
    <select
      key={value}
      id="purchase-sort"
      name="sort"
      defaultValue={value}
      onChange={(event) => event.currentTarget.form?.requestSubmit()}
    >
      <option value="newest">
        {locale === "ru" ? "Новые" : "Newest first"}
      </option>
      <option value="oldest">
        {locale === "ru" ? "Старые" : "Oldest first"}
      </option>
    </select>
  );
}
