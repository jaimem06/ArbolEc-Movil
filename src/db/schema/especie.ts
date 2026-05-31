import { sqliteTable, integer, text, uniqueIndex, index } from "drizzle-orm/sqlite-core";
import { tb_familia } from "./familia";

export const tb_especie = sqliteTable("tb_especie", {
  id_e: integer("id_e").primaryKey({ autoIncrement: true }),
  nombre_cientifico: text("nombre_cientifico", { length: 35 }).notNull(),
  clasificador: text("clasificador", { length: 50 }),
  idFamilia: integer("idFamilia").notNull().references(() => tb_familia.id_f),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
  estado_validacion: text("estado_validacion").default("verificado"),
}, (table) => ([
  uniqueIndex("nombre_cientifico").on(table.nombre_cientifico),
  index("idFamilia").on(table.idFamilia),
]));