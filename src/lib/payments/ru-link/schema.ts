import { z } from "zod";
export const ruPaymentLinkSchema = z
  .object({
    url: z
      .string()
      .trim()
      .max(4000)
      .refine((value) => {
        if (!value) return true;
        try {
          const url = new URL(value);
          return (
            url.protocol === "https:" &&
            Boolean(url.hostname) &&
            !url.username &&
            !url.password
          );
        } catch {
          return false;
        }
      }, "Укажите HTTPS-ссылку на оплату без логина и пароля в адресе."),
  })
  .strict();
export const RU_PAYMENT_HOLD_MS = 30 * 60 * 1000;
export const RU_REVIEW_HOLD_MS = 24 * 60 * 60 * 1000;
