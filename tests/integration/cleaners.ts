import { randomUUID } from "node:crypto";
import { afterAll } from "vitest";
import { adminClient } from "./test-project";

// A window can only be booked while its agency has a cleaner for it (20261202090000_cleaner_capacity_cutoff.sql),
// so a test that books gives its own agencies some. They cannot sign in; they go when the file is done.

const made: string[] = [];

export async function giveCleaners(agencyId: string | undefined, count: number): Promise<string[]> {
  const admin = adminClient();
  const ids: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const { data, error } = await admin.auth.admin.createUser({ email: `homeklin-crew-${randomUUID().slice(0, 8)}@example.com`, email_confirm: true });
    if (error || !data.user) throw new Error(`Could not create a test cleaner: ${error?.message}`);
    made.push(data.user.id);
    ids.push(data.user.id);
    const row = await admin.from("cleaners").insert({ user_id: data.user.id, agency_id: agencyId, full_name: `Uji Petugas ${i + 1}` });
    if (row.error) throw new Error(`Could not add a test cleaner: ${row.error.message}`);
  }
  return ids;
}

afterAll(async () => {
  for (const id of made.splice(0)) await adminClient().auth.admin.deleteUser(id);
});
