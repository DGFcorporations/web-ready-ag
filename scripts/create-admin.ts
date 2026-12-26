/* Usage: ADMIN_EMAIL=you@x.com ADMIN_PASSWORD='12+ chars' npx tsx scripts/create-admin.ts */
import { hashPassword } from "../api/auth/password";
import { upsertUser } from "../api/queries/users";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (!email || !password) {
  console.error("ADMIN_EMAIL and ADMIN_PASSWORD are required.");
  process.exit(1);
}
await upsertUser({
  unionId: `local:${email}`,
  email,
  name: "Administrator",
  role: "admin",
  passwordHash: await hashPassword(password),
});
console.log(`Admin ${email} created/updated.`);
process.exit(0);
