import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";

/**
 * Diagnóstico/medición: árboles que el backend SÍ devolvió en el sync pero se OMITIERON
 * al insertar por FK ausente (su idEspecie o idSitioSeccion no existe en los catálogos locales).
 * No aterrizan en tb_arbol → no son listables ni buscables por código en "Árboles".
 *
 * reason clasifica la causa para separar lo arreglable de lo no arreglable en móvil:
 *  - 'missingSpecies'                 → especie ausente (catálogo global incompleto): arreglable.
 *  - 'missingSection'                 → sección de otro tenant (scopeada por tenant en backend):
 *                                       NO arreglable en móvil; insumo para reportar al backend.
 *  - 'missingSpecies,missingSection'  → ambas.
 *
 * Un registro por árbol (id_a PK) → upsert idempotente. Cuando el árbol deja de ser huérfano
 * (su especie/sección ya bajó y aterriza), su fila se elimina (SyncSkipService.clearResolved),
 * de modo que el conteo refleja el estado actual y permite medir el efecto del fix.
 */
export const tb_arbol_sync_skip = sqliteTable("tb_arbol_sync_skip", {
  id_a: text("id_a", { length: 36 }).primaryKey(),
  tenantId: integer("tenantId"),
  idEspecie: integer("idEspecie"),
  idSitioSeccion: integer("idSitioSeccion"),
  reason: text("reason").notNull(),
  detectedAt: integer("detectedAt", { mode: "timestamp" }),
}, (table) => ([
  index("idx_arbol_sync_skip_tenant").on(table.tenantId),
  index("idx_arbol_sync_skip_reason").on(table.reason),
]));
