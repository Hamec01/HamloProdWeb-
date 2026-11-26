/** Usage: node --env-file=.env --import tsx scripts/import-contract-contacts.ts /absolute/private/contacts.json
 * Input is deliberately kept outside the repository. Does not register accounts,
 * send email, create orders, or overwrite existing contacts/admin edits. */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { prisma } from "../src/lib/db/client";
import { contactSchema } from "../src/lib/contracts/workspace-schema";
import { importContacts } from "../src/lib/contracts/workspace/contacts";
async function main() {
  const file = process.argv[2];
  try {
    if (!file || !path.isAbsolute(file))
      throw Error(
        "Specify an absolute private JSON path outside the repository",
      );
    const relative = path.relative(process.cwd(), file);
    if (!relative.startsWith("..") && !path.isAbsolute(relative))
      throw Error("Keep customer seed data outside the repository");
    const records = z
      .array(
        z
          .object({
            importKey: z.string().min(1).max(180),
            data: contactSchema,
          })
          .strict(),
      )
      .max(1000)
      .parse(JSON.parse(await readFile(file, "utf8")));
    const result = await importContacts(records);
    console.log(JSON.stringify(result));
  } catch {
    console.error(
      "Contact import failed; private customer data was not logged",
    );
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
void main();
