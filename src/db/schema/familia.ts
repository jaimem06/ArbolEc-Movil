import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";

export const tb_familia = sqliteTable("tb_familia", {
  id_f: integer("id_f").primaryKey({ autoIncrement: true }),
  nombre: text("nombre", { length: 30 }).notNull(),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
  estado_validacion: text("estado_validacion").default("verificado"),
});