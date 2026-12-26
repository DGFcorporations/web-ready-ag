import * as cookie from "cookie";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { Session } from "@contracts/constants";
import { getSessionCookieOptions } from "./lib/cookies";
import { createRouter, authedQuery, publicQuery } from "./middleware";
import { verifyPassword } from "./auth/password";
import { signSessionToken } from "./auth/session";
import { allowLoginAttempt, clearLoginAttempts } from "./auth/rate-limit";
import { findUserByEmail, touchSignIn } from "./queries/users";

function sessionCookie(headers: Headers, value: string, maxAgeSeconds: number) {
  const opts = getSessionCookieOptions(headers);
  return cookie.serialize(Session.cookieName, value, {
    httpOnly: opts.httpOnly,
    path: opts.path,
    sameSite: "lax",
    secure: opts.secure,
    maxAge: maxAgeSeconds,
  });
}

// Constant-cost dummy hash so unknown emails take the same time as wrong passwords.
const DUMMY_HASH =
  "scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + "A".repeat(86) + "==";

export const authRouter = createRouter({
  me: authedQuery.query((opts) => {
    const { passwordHash: _omit, ...safe } = opts.ctx.user;
    void _omit;
    return safe;
  }),
  login: publicQuery
    .input(z.object({ email: z.string().email().max(320), password: z.string().min(1).max(1024) }))
    .mutation(async ({ input, ctx }) => {
      const email = input.email.toLowerCase();
      const ip = ctx.req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
      const key = `${ip}|${email}`;
      if (!allowLoginAttempt(key)) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many attempts. Try again later." });
      }
      const user = await findUserByEmail(email);
      const ok = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
      if (!user || !ok) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid email or password." });
      }
      clearLoginAttempts(key);
      await touchSignIn(user.id);
      const token = await signSessionToken(user.id);
      ctx.resHeaders.append("set-cookie", sessionCookie(ctx.req.headers, token, Session.maxAgeMs / 1000));
      return { success: true };
    }),
  logout: authedQuery.mutation(async ({ ctx }) => {
    ctx.resHeaders.append("set-cookie", sessionCookie(ctx.req.headers, "", 0));
    return { success: true };
  }),
});
