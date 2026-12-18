import type { env as workerEnv } from "cloudflare:workers";

export type AccountRow = {username: string; salt: string; verifier: string; revision: string};
type Database = NonNullable<typeof workerEnv.DB>;
const GUEST_REVISION = "guest-v1";

export function accountStore(db: Database) {
  const profile = (owner: string) => db.prepare(
    "SELECT username, salt, verifier, revision FROM game_accounts WHERE site_user = ?"
  ).bind(owner).first<AccountRow>();
  // Cross-check the profile revision on every session use: an old token is
  // invalid immediately after a change, including concurrent in-flight logins.
  const currentRevision = "(SELECT revision FROM game_accounts WHERE site_user = ?)";
  return {
    profile,
    // Resolve the principal from the hashed, server-issued session, never from a client-supplied ID.
    // Legacy sessions still require their original verified Sites identity.
    async principal(hash: string, now: number, siteUser: string | null) {
      const row = await db.prepare("SELECT s.site_user AS owner FROM game_sessions s " +
        "LEFT JOIN game_accounts a ON a.site_user = s.site_user " +
        "WHERE s.token_hash = ? AND s.expires > ? AND (" +
        "(s.site_user GLOB 'guest:*' AND s.revision = ?) OR " +
        "(s.revision = a.revision AND (a.site_user = ? OR a.site_user GLOB 'playtest:*')))")
        .bind(hash, now, GUEST_REVISION, siteUser).first<{owner: string}>();
      return row?.owner ?? null;
    },
    async issueGuest(owner: string, hash: string, expires: number) {
      await db.batch([
        db.prepare("DELETE FROM game_sessions WHERE site_user = ?").bind(owner),
        db.prepare("INSERT INTO game_sessions (site_user, token_hash, revision, expires) VALUES (?,?,?,?)")
          .bind(owner, hash, GUEST_REVISION, expires),
      ]);
    },
    async issue(owner: string, revision: string, hash: string, now: number, expires: number) {
      const result = await db.batch([
        db.prepare("DELETE FROM game_sessions WHERE site_user = ? AND expires <= ?").bind(owner, now),
        db.prepare("INSERT INTO game_sessions (site_user, token_hash, revision, expires) " +
          "SELECT ?, ?, ?, ? WHERE " + currentRevision + " = ?").bind(owner,hash,revision,expires,owner,revision),
      ]);
      return result[1].meta.changes === 1;
    },
    async revoke(owner: string, hash: string) {
      await db.prepare("DELETE FROM game_sessions WHERE site_user = ? AND token_hash = ?").bind(owner,hash).run();
    },
    async change(owner: string, old: string, next: AccountRow, hash: string, now: number) {
      // D1 batch is transactional. The fresh, unguessable revision is our
      // compare-and-swap marker; losing concurrent changes cannot touch sessions.
      const authorized = "EXISTS (SELECT 1 FROM game_sessions WHERE site_user = ? AND token_hash = ? AND revision = ? AND expires > ?)";
      const write = db.prepare("UPDATE game_accounts SET username=?, salt=?, verifier=?, revision=? WHERE site_user=? AND revision=? AND " + authorized)
          .bind(next.username,next.salt,next.verifier,next.revision,owner,old,owner,hash,old,now);
      const result = await db.batch([
        write,
        db.prepare("UPDATE game_sessions SET revision=? WHERE site_user=? AND token_hash=? AND revision=? AND " +
          currentRevision + "=?").bind(next.revision,owner,hash,old,owner,next.revision),
        db.prepare("DELETE FROM game_sessions WHERE site_user=? AND token_hash<>? AND " +
          currentRevision + "=?").bind(owner,hash,owner,next.revision),
      ]);
      return result[0].meta.changes === 1;
    },
  };
}
export type AccountStore = ReturnType<typeof accountStore>;
