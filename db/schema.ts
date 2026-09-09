import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  owner: text('owner').notNull(),
  title: text('title'),
  data: text('data').notNull(),
  createdAt: integer('created_at').notNull(),
}, (table) => [index('idx_projects_owner').on(table.owner), index('idx_projects_created').on(table.createdAt)]);
