import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";

export const tb_categoria = sqliteTable("tb_categoria", {
  id_ctg: integer("id_ctg").primaryKey({ autoIncrement: true }),
  nombre: text("nombre", { length: 30 }).notNull(),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
});

export const tb_tipo_categoria = sqliteTable("tb_tipo_categoria", {
  id_ctgT: integer("id_ctgT").primaryKey({ autoIncrement: true }),
  idCategoria: integer("idCategoria").notNull().references(() => tb_categoria.id_ctg),
  key: text("key", { length: 25 }),
  descripcion: text("descripcion", { length: 60 }).notNull(),
  enum: text("enum", { length: 45 }),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
}, (table) => ([
  index("idCategoria").on(table.idCategoria),
]));