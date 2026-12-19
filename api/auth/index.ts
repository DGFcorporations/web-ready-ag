import * as cookie from "cookie";
import { Session } from "@contracts/constants";
import { Errors } from "@contracts/errors";
import { findUserById } from "../queries/users";
import { verifySessionToken } from "./session";
import { isActiveAccount } from "./account";

export async function authenticateRequest(headers: Headers) {
  const token = cookie.parse(headers.get("cookie") || "")[Session.cookieName];
  const userId = token ? await verifySessionToken(token) : null;
  if (!userId) throw Errors.forbidden("Invalid authentication token.");
  const user = await findUserById(userId);
  if (!user) throw Errors.forbidden("User not found. Please sign in again.");
  if (!isActiveAccount(user)) throw Errors.forbidden("Account retired. Contact the administrator.");
  return user;
}
