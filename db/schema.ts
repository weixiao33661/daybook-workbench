import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const records = sqliteTable("work_records", {
  owner: text("owner").notNull(),
  id: text("id").notNull(),
  body: text("body").notNull(),
  project: text("project").notNull(),
  person: text("person").notNull(),
  action: text("action").notNull(),
  waiting: integer("waiting", { mode: "boolean" }).notNull(),
  due: text("due").notNull(),
  done: integer("done", { mode: "boolean" }).notNull(),
  created: integer("created").notNull(),
  revision: integer("revision").notNull(),
}, table => [
  primaryKey({ columns: [table.owner, table.id] }),
  index("work_records_owner_created").on(table.owner, table.created),
]);
