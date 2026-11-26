import { prisma } from "@/lib/db/client";
import { contactSchema, type ContactData } from "../workspace-schema";

export async function saveContact(data: ContactData, id?: string) {
  const email = data.email.trim().toLowerCase() || null;
  const user = email
    ? await prisma.user.findFirst({
        where: { email, emailVerifiedAt: { not: null } },
        select: { id: true },
      })
    : null;
  const value = { ...data, email, userId: user?.id ?? null };
  if (id) return prisma.buyerContact.update({ where: { id }, data: value });
  return prisma.buyerContact.create({ data: value });
}
export async function importContacts(
  records: { importKey: string; data: ContactData }[],
) {
  const result = { added: 0, existing: 0 };
  for (const record of records) {
    const data = contactSchema.parse(record.data),
      email = data.email.toLowerCase() || null;
    await prisma.$transaction(async (tx) => {
      const existing = await tx.buyerContact.findFirst({
        where: {
          OR: [{ importKey: record.importKey }, ...(email ? [{ email }] : [])],
        },
      });
      if (existing) {
        result.existing++;
        return;
      }
      const user = email
        ? await tx.user.findFirst({
            where: { email, emailVerifiedAt: { not: null } },
            select: { id: true },
          })
        : null;
      await tx.buyerContact.create({
        data: {
          ...data,
          email,
          importKey: record.importKey,
          userId: user?.id ?? null,
        },
      });
      result.added++;
    });
  }
  return result;
}
