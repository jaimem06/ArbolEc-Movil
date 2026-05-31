import { sqliteTable, integer, text, real, index } from "drizzle-orm/sqlite-core";

// tb_sitio simplificado — el nuevo backend solo usa id_s y nombre
export const tb_sitio = sqliteTable("tb_sitio", {
  id_s: integer("id_s").primaryKey({ autoIncrement: true }),
  nombre: text("nombre", { length: 60 }).notNull(),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
});

// Catálogo de tipos de emplazamiento (acera, parque, parterre, etc.)
export const tb_tipo_sitio = sqliteTable("tb_tipo_sitio", {
  id_ts: integer("id_ts").primaryKey({ autoIncrement: true }),
  nombre: text("nombre", { length: 80 }).notNull(),
  slug: text("slug", { length: 80 }).notNull(),
  prefijo: text("prefijo", { length: 4 }),
  descripcion: text("descripcion", { length: 255 }),
  icono: text("icono", { length: 60 }),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
  por_defecto: integer("por_defecto", { mode: "boolean" }).default(false),
});

// Catálogo de tipos de eje verde/zona
export const tb_tipo_zona = sqliteTable("tb_tipo_zona", {
  id_tz: integer("id_tz").primaryKey({ autoIncrement: true }),
  nombre: text("nombre", { length: 100 }).notNull(),
  slug: text("slug", { length: 100 }).notNull(),
  prefijo: text("prefijo", { length: 4 }),
  descripcion: text("descripcion"),
  icono: text("icono", { length: 50 }),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
  por_defecto: integer("por_defecto", { mode: "boolean" }).default(false),
  categoria: text("categoria", { length: 30 }),
  color: text("color", { length: 7 }).default("#9E9E9E"),
});

// Relación sitio ↔ tenant con acrónimo y tipo
export const tb_sitio_tenant = sqliteTable("tb_sitio_tenant", {
  id_st: integer("id_st").primaryKey({ autoIncrement: true }),
  idSitio: integer("idSitio").notNull().references(() => tb_sitio.id_s),
  tenantId: integer("tenantId").notNull(),
  idTipoZona: integer("idTipoZona").notNull(),
  idTipoSitio: integer("idTipoSitio"),
  acronimoSitio: text("acronimoSitio", { length: 20 }).notNull(),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
}, (table) => ([
  index("idx_st_idSitio").on(table.idSitio),
  index("idx_st_tenantId").on(table.tenantId),
  index("idx_st_idTipoZona").on(table.idTipoZona),
  index("idx_st_idTipoSitio").on(table.idTipoSitio),
]));

// Secciones dentro de un sitio-tenant (referenciadas por tb_arbol.idSitioSeccion)
export const tb_sitio_seccion = sqliteTable("tb_sitio_seccion", {
  id_ss: integer("id_ss").primaryKey({ autoIncrement: true }),
  idSitioTenant: integer("idSitioTenant").notNull().references(() => tb_sitio_tenant.id_st),
  codigo: text("codigo", { length: 150 }).notNull(),
  acronimoSeccion: text("acronimoSeccion", { length: 20 }).notNull(),
  nombre: text("nombre", { length: 200 }),
  boundary_geojson: text("boundary_geojson"),
  center_lng: real("center_lng"),
  center_lat: real("center_lat"),
  area_m2: real("area_m2"),
  fill_color: text("fill_color", { length: 7 }).default("#3388ff"),
  orden: integer("orden").default(0),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
}, (table) => ([
  index("idx_ss_idSitioTenant").on(table.idSitioTenant),
  index("idx_ss_acronimo").on(table.acronimoSeccion),
]));
