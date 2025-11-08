import { sqliteTable, integer, text, real, index } from "drizzle-orm/sqlite-core";
import { tb_especie } from "./especie";

export const tb_conservacion_uicn = sqliteTable("tb_conservacion_uicn", {
  id_uicn: integer("id_uicn").primaryKey({ autoIncrement: true }),
  estado: text("estado", { length: 40 }).notNull(),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
});

export const tb_procedencia = sqliteTable("tb_procedencia", {
  id_pr: integer("id_pr").primaryKey({ autoIncrement: true }),
  nombre: text("nombre", { length: 20 }).notNull(),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
});

export const tb_habito_crecimiento = sqliteTable("tb_habito_crecimiento", {
  id_hc: integer("id_hc").primaryKey({ autoIncrement: true }),
  descripcion: text("descripcion", { length: 20 }).notNull(),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
});

export const tb_descripcion_especie = sqliteTable("tb_descripcion_especie", {
  id_de: integer("id_de").primaryKey({ autoIncrement: true }),
  idEspecie: integer("idEspecie").notNull().references(() => tb_especie.id_e),
  habitat: text("habitat"),
  idProcedencia: integer("idProcedencia").notNull().references(() => tb_procedencia.id_pr),
  idHabitoCrecimiento: integer("idHabitoCrecimiento").notNull().references(() => tb_habito_crecimiento.id_hc),
  hojas: text("hojas"),
  flores: text("flores"),
  frutos: text("frutos"),
  semillas: text("semillas"),
  distr_geo: text("distr_geo"),
  usos: text("usos"),
  idConservacionUICN: integer("idConservacionUICN").references(() => tb_conservacion_uicn.id_uicn),
  crecimiento_d: real("crecimiento_d"), // DECIMAL(4,4)
  anatomia_m: text("anatomia_m"),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
}, (table) => ([
  index("idEspecie").on(table.idEspecie),
  index("idProcedencia").on(table.idProcedencia),
  index("idHabitoCrecimiento").on(table.idHabitoCrecimiento),
  index("tb_descripcion_especie_ibfk_4").on(table.idConservacionUICN),
]));