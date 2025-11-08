import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";
import { tb_parroquia } from "./geografia";

export const tb_sitio = sqliteTable("tb_sitio", {
  id_s: integer("id_s").primaryKey({ autoIncrement: true }),
  nombre: text("nombre", { length: 60 }).notNull(),
  tipo: text("tipo", { length: 45 }),
  acronimoSitio: text("acronimoSitio", { length: 20 }).notNull(),
  seccion: text("seccion", { length: 200 }),
  idParroquia: integer("idParroquia").references(() => tb_parroquia.id_pa),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
}, (table) => ([
  index("idParroquia").on(table.idParroquia),
]));