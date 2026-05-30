import { sqliteTable, text, real, integer, index } from "drizzle-orm/sqlite-core";

export const tb_public_tree_location_cache = sqliteTable("tb_public_tree_location_cache", {
  cacheKey: text("cacheKey").primaryKey(),
  cacheScope: text("cacheScope").notNull(),
  treeId: text("treeId").notNull(),
  code: text("code"),
  treeVerified: integer("treeVerified", { mode: "boolean" }).default(false),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  tenantSlug: text("tenantSlug"),
  fetchedAt: text("fetchedAt").notNull(),
}, (table) => ([
  index("idx_public_tree_location_scope").on(table.cacheScope),
  index("idx_public_tree_location_tree").on(table.treeId),
]));
