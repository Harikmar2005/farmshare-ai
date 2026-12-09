import { LOCKOUT_MAX_FAILURES, LOCKOUT_WINDOW_MS } from "../../shared/constants.ts";
import { db } from "../db.ts";

/**
 * Returns remaining lockout seconds if an email is currently locked out, or null.
 */
export function getActiveLockoutSeconds(normalizedEmail: string, now: number): number | null {
  const lockRow = db
    .prepare("SELECT failed_count, window_start, locked_until FROM login_lockouts WHERE email = ?")
    .get(normalizedEmail) as
    { failed_count: number; window_start: number; locked_until: number } | undefined;

  if (lockRow && lockRow.locked_until > now) {
    return Math.max(1, Math.ceil((lockRow.locked_until - now) / 1000));
  }
  return null;
}

/**
 * Records a failed password login attempt and applies a 15-minute lock after 10 failures.
 */
export function recordFailedLoginAttempt(normalizedEmail: string, now: number): void {
  const recordTx = db.transaction(() => {
    const current = db
      .prepare(
        "SELECT failed_count, window_start, locked_until FROM login_lockouts WHERE email = ?"
      )
      .get(normalizedEmail) as
      { failed_count: number; window_start: number; locked_until: number } | undefined;

    if (
      !current ||
      now - current.window_start > LOCKOUT_WINDOW_MS ||
      (current.locked_until > 0 && current.locked_until <= now)
    ) {
      db.prepare(
        `INSERT OR REPLACE INTO login_lockouts (email, failed_count, window_start, locked_until)
         VALUES (?, 1, ?, 0)`
      ).run(normalizedEmail, now);
      return;
    }

    const nextCount = current.failed_count + 1;
    const lockedUntil = nextCount >= LOCKOUT_MAX_FAILURES ? now + LOCKOUT_WINDOW_MS : 0;
    db.prepare("UPDATE login_lockouts SET failed_count = ?, locked_until = ? WHERE email = ?").run(
      nextCount,
      lockedUntil,
      normalizedEmail
    );
  });

  recordTx();
}

/**
 * Clears recorded login failure counters after a successful login.
 */
export function clearLoginLockout(normalizedEmail: string): void {
  db.prepare("DELETE FROM login_lockouts WHERE email = ?").run(normalizedEmail);
}
