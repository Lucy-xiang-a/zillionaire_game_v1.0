import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// Legacy profiles belong to a verified Site identity. Only public tester
// profiles need globally unique login names within their reserved namespace.
export const gameAccounts = sqliteTable("game_accounts", {
  siteUser: text("site_user").primaryKey(),
  username: text("username").notNull(),
  salt: text("salt").notNull(),
  verifier: text("verifier").notNull(),
  revision: text("revision").notNull(),
}, t => [uniqueIndex("game_accounts_tester_username").on(t.username)
  .where(sql`site_user GLOB 'playtest:*'`)]);
export const gameSessions = sqliteTable("game_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  siteUser: text("site_user").notNull(),
  revision: text("revision").notNull(),
  expires: integer("expires").notNull(),
}, t => [index("game_sessions_owner_expiry").on(t.siteUser, t.expires)]);

export const onlineRooms=sqliteTable('online_rooms',{id:text('id').primaryKey(),code:text('code').notNull().unique(),revision:integer('revision').notNull(),stamp:text('stamp').notNull(),data:text('data').notNull()});
export const onlineSeats=sqliteTable('online_seats',{userId:text('user_id').primaryKey(),roomId:text('room_id').notNull()});
export const onlineReceipts=sqliteTable('online_receipts',{id:text('id').primaryKey(),roomId:text('room_id').notNull(),userId:text('user_id').notNull(),revision:integer('revision').notNull()});
export const onlineResults=sqliteTable('online_results',{id:text('id').primaryKey(),data:text('data').notNull(),ended:integer('ended').notNull()});
export const onlineParticipants=sqliteTable('online_participants',{id:text('id').primaryKey(),matchId:text('match_id').notNull(),userId:text('user_id').notNull(),name:text('name').notNull(),won:integer('won').notNull(),exited:integer('exited').notNull()});

export const localTunnelInvite = sqliteTable("local_tunnel_invite", {
  slot: integer("slot").primaryKey(),
  launch: text("launch").notNull(),
  origin: text("origin").notNull(),
  expires: integer("expires").notNull(),
});
