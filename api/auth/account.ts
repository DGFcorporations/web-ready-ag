/**
 * Owner decision 2A (2026-12-18): WebReady-AG is admin-provisioned only.
 * An account is active only if it carries a local scrypt password hash, which
 * exists solely for accounts created through the in-repo admin script. Legacy
 * accounts from the retired third-party login have no hash and stay retired.
 */
export function isActiveAccount(user: { passwordHash?: string | null }): boolean {
  return typeof user.passwordHash === "string" && user.passwordHash.startsWith("scrypt$");
}
