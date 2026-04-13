import { sqliteTable, integer, text, real, index } from "drizzle-orm/sqlite-core";

export const tb_provincia = sqliteTable("tb_provincia", {
  id_pv: integer("id_pv").primaryKey({ autoIncrement: true }),
  nombre: text("nombre", { length: 50 }).notNull(),
  idPais: integer("idPais").notNull().default(1),
  habilitado: integer("habilitado", { mode: "boolean" }).notNull().default(true),
}, (table) => ([
  index("idx_provincia_idPais").on(table.idPais),
]));

export const tb_canton = sqliteTable("tb_canton", {
  id_ca: integer("id_ca").primaryKey({ autoIncrement: true }),
  nombre: text("nombre", { length: 50 }).notNull(),
  slug: text("slug", { length: 80 }),
  idProvincia: integer("idProvincia").notNull().references(() => tb_provincia.id_pv),
  habilitado: integer("habilitado", { mode: "boolean" }).notNull().default(true),
  center_lng: real("center_lng"),
  center_lat: real("center_lat"),
  zoom: integer("zoom").default(12),
  bounds_sw_lng: real("bounds_sw_lng"),
  bounds_sw_lat: real("bounds_sw_lat"),
  bounds_ne_lng: real("bounds_ne_lng"),
  bounds_ne_lat: real("bounds_ne_lat"),
  boundary_geojson: text("boundary_geojson"),
}, (table) => ([
  index("idx_canton_idProvincia").on(table.idProvincia),
  index("idx_canton_slug").on(table.slug),
]));

export const tb_canton_tenant = sqliteTable("tb_canton_tenant", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  id_canton: integer("id_canton").notNull().references(() => tb_canton.id_ca),
  id_tenant: integer("id_tenant").notNull(),
  orden: integer("orden").notNull().default(0),
  es_principal: integer("es_principal", { mode: "boolean" }).notNull().default(false),
  habilitado: integer("habilitado", { mode: "boolean" }).notNull().default(true),
  fecha_registro: text("fecha_registro"),
}, (table) => ([
  index("idx_canton_tenant_canton").on(table.id_canton),
  index("idx_canton_tenant_tenant").on(table.id_tenant),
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
