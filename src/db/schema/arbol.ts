import { sqliteTable, integer, text, real, uniqueIndex, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { tb_especie } from "./especie";
import { tb_sitio_seccion } from "./sitio";
import { tb_usuario } from "./usuario";

export const tb_arbol = sqliteTable("tb_arbol", {
  idInterno: integer("idInterno").primaryKey({ autoIncrement: true }),
  id_a: text("id_a", { length: 36 }).notNull(),
  codigo: text("codigo", { length: 30 }),
  verificacionCodigo: text("verificacionCodigo", { length: 40 }),
  codigoCorregido: text("codigoCorregido", { length: 25 }),
  colectorRegistro: text("colectorRegistro", { length: 75 }).notNull(),
  idEspecie: integer("idEspecie").notNull().references(() => tb_especie.id_e),
  idSitioSeccion: integer("idSitioSeccion").notNull().references(() => tb_sitio_seccion.id_ss),
  comentario: text("comentario"),
  referencia_ubicacion: text("referencia_ubicacion"),
  biomasaCalculada: real("biomasaCalculada"),
  biomasaActualizadaEn: text("biomasaActualizadaEn"),
  biomasaValida: integer("biomasaValida", { mode: "boolean" }).default(false),
  foto: text("foto"),
  idUsuarioHabilito: text("idUsuarioHabilito", { length: 36 }).notNull().references(() => tb_usuario.id_u),
  fechaRegistro: integer("fechaRegistro", { mode: "timestamp" }).default(sql`(strftime('%s', 'now'))`),
  habilitado: integer("habilitado", { mode: "boolean" }).default(true),
  vivo: integer("vivo", { mode: "boolean" }).default(true),
  arbolVerificado: integer("arbolVerificado", { mode: "boolean" }).default(false),
  // Estado explícito de revisión: 'no_verificado' | 'en_revision' | 'verificado'.
  estadoRegistro: text("estadoRegistro").default("no_verificado"),
  // Observaciones/correcciones del supervisor (JSON serializado o null).
  observacionesRevision: text("observacionesRevision"),
  // Confirmación del personal de campo: fecha (timestamp) y usuario que aplicó la corrección.
  // El árbol sigue 'en_revision' hasta que el admin cierre desde la web.
  correccionAplicadaAt: integer("correccionAplicadaAt", { mode: "timestamp" }),
  correccionAplicadaPor: text("correccionAplicadaPor", { length: 36 }),
  fecha_actualizo: integer("fecha_actualizo", { mode: "timestamp" }),
  reason_deleted: text("reason_deleted", { length: 300 }),
  deleted_at: text("deleted_at"),
  idAdminDeshabilito: text("idAdminDeshabilito", { length: 36 }).references(() => tb_usuario.id_u),
  tenantId: integer("tenantId"),
  idParroquia: integer("idParroquia"),
  googleCode: text("googleCode", { length: 30 }),
  googleCodeSuffix: text("googleCodeSuffix", { length: 5 }),
  codeMode: text("codeMode", { length: 20 }).default("PLUS_CODE"),
  prioridadAtencion: text("prioridadAtencion", { length: 10 }),
  // Evento publico al que pertenece el arbol (null = arbol real/permanente; != null = de prueba).
  // Viene del payload de /tree/tenant-locations. En modo prueba la app solo permite editar/eliminar
  // los arboles cuyo eventId coincide con el de la sesion. integer() plano => afinidad INTEGER en la
  // runtime migration (un mode:'boolean'/'timestamp' caeria a TEXT; ver CLAUDE.md).
  eventId: integer("eventId"),
}, (table) => ([
  uniqueIndex("id_a_UNIQUE").on(table.id_a),
  uniqueIndex("codigo_UNIQUE").on(table.codigo),
  index("idEspecie").on(table.idEspecie),
  index("idSitioSeccion").on(table.idSitioSeccion),
  index("idUsuarioHabilito").on(table.idUsuarioHabilito),
  index("idAdminDeshabilito").on(table.idAdminDeshabilito),
  index("idx_arbol_tenant_estado").on(table.tenantId, table.estadoRegistro),
]));
