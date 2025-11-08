import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";

export const tb_provincia = sqliteTable("tb_provincia", {
  id_pv: integer("id_pv").primaryKey({ autoIncrement: true }),
  nombre: text("nombre", { length: 50 }).notNull(),
  habilitado: integer("habilitado", { mode: "boolean" }).notNull().default(true),
});

export const tb_canton = sqliteTable("tb_canton", {
  id_ca: integer("id_ca").primaryKey({ autoIncrement: true }),
  nombre: text("nombre", { length: 50 }).notNull(),
  idProvincia: integer("idProvincia").notNull().references(() => tb_provincia.id_pv),
  habilitado: integer("habilitado", { mode: "boolean" }).notNull().default(true),
}, (table) => ([
  index("idProvincia").on(table.idProvincia),
]));

export const tb_parroquia = sqliteTable("tb_parroquia", {
  id_pa: integer("id_pa").primaryKey({ autoIncrement: true }),
  nombre: text("nombre", { length: 100 }).notNull(),
  idCanton: integer("idCanton").notNull().references(() => tb_canton.id_ca),
  tipo: text("tipo", { enum: ["urbana", "rural"] }),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
}, (table) => ([
  index("fk_parroquia_canton").on(table.idCanton),
]));