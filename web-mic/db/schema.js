import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
export const rooms = sqliteTable('rooms', {
  id: text('id').primaryKey(), hostHash: text('host_hash').notNull(), joinHash: text('join_hash').notNull(),
  hostSeen: integer('host_seen').notNull(), expires: integer('expires').notNull(),
  created: integer('created').notNull(), creator: text('creator').notNull(),
}, (table) => [index('rooms_expiry').on(table.expires), index('rooms_creator').on(table.creator, table.created)]);
export const peers = sqliteTable('peers', {
  id: text('id').primaryKey(), room: text('room').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
  secretHash: text('secret_hash').notNull(), offer: text('offer').notNull(), answer: text('answer'), error: text('error'),
  created: integer('created').notNull(),
}, (table) => [index('peers_room').on(table.room)]);
