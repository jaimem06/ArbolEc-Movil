# Matriz de reconciliación — Migración `ArbolEc.v1` → base (`epic/app-migration`)

> ## ✅ CIERRE DE LA MIGRACIÓN (2026-08-04)
>
> **El porte desde el source está prácticamente cerrado.** La auditoría por comportamiento
> (`PARIDAD_SOURCE_AUDIT.md`, la fuente de verdad más reciente) reemplaza a esta matriz commit-por-commit:
> el base absorbió gran parte del source en forma divergente, así que la tabla de abajo describe el
> *plan* original, no el estado actual.
>
> **Cerrado desde la última actualización de este archivo:** el bloque completo del **sistema de selección**
> (M1 validación por step, M2 sitios por tenant, M3 editar/eliminar catálogos locales, M5 diff al editar,
> M6 pseudónimo local, M7 grillas, + orden alfabético y recientes), el **batch de fotos** (H1/M8/C3),
> **H6-visual**, y el **cableado del `RegisterCatalogsContext`** que aquí figuraba como pendiente y riesgoso.
>
> **Descartados tras verificar** (no eran huecos): token Mapbox 3D `johgg10` (el base usa `j4ime06`, que es la
> cuenta real del token), M12 (el 409 con `userMessage` ya se propaga end-to-end) y el workaround de
> 1-inconveniente-por-petición del M5 (el backend arregló el deadlock en `0f97043`, anterior al workaround).
>
> **Actualización 2026-08-07 — PORTE CERRADO.** Ya no queda código del source por traer: `af3c170`
> (**modo prueba**: `eventId` + gating + eliminar, contrato renumerado a **v12**) y los **estilos de marcador
> por zoom** entraron los días 4 y 7 de agosto. Estos últimos sin el refactor que se temía: en vez de partir
> la capa en tres como el source, se puso `interpolate` al tope con los `case` por tipo como salidas, que es
> la única forma legal de usar `['zoom']` sin tocar el `MapComponent` colaborativo.
>
> **Bloqueante que no es código:** deployar el `comentario` de `/tree/tenant-locations` **antes** de que
> cualquier dispositivo en contrato v11 re-pulee. Ver el detalle en `PARIDAD_SOURCE_AUDIT.md`.

## ⚑ ESTADO VERIFICADO (actualización surgical)

**Hallazgo clave:** el base ya absorbió gran parte del trabajo del source vía su commit propio
`1d3f07f` (54 archivos, +5950/−3327), **en forma divergente**. Por eso el delta es un MIX y se adoptó
**triaje verificado + port surgical** (no cronológico ciego).

### ✅ PORTADOS (11 commits, tsc limpio, sobre `2bfc9ca`)
`dab936c` (responsive tablet) · `9c15229` (aislar lista por tenant + quitar fallback público) ·
`9eb107f` (eje verde/emplazamiento) · `8c315f9` (BifurcacionesField) · `aa6af45` (tabs celulares) ·
`ee5819d` (clientRequestId/idempotencia) · `b69059d` (codigo_UNIQUE) ·
`72e92c3` (reconciliar especie + **chunking del base combinado**) · `6fcf932` (auto-sanar meta_caracteristica) ·
`7699394` (**aislamiento cross-tenant**: `CrossTenantTreeError` + guard en adopción + `NOT EXISTS` en getLocalTrees + pre-check en sync; *parte de TenantTreeRepository diferida* por depender de la guardia-FK) ·
`106950c` (**corrección v9**: ALTER `correccionAplicadaAt/Por`, contrato `markCorrectionApplied`/`CORRECTION_STALE` en TreeApiService, filtro `correccionPendienteFilter` aplicado a getCorrectionTrees/Count).

### ✅ PORTADO — feat additivo (integración en UI divergida)
`9bf9d97` (**Open-Meteo**: autocompletar altitud al cambiar coordenadas; hook `useAutoAltitude` +
`elevationService` nuevos, integrado conservando el render divergente del base en RegisterTreeScreen/
StepLocation, props de altitud opcionales).

### ✅ FASE PROVIDER DE CATÁLOGOS (RegisterCatalogsContext) — COMPLETADA
> Ya no está pendiente: `RegisterTreeScreen` se dividió en `RegisterTreeContent` envuelto por
> `<RegisterCatalogsProvider>` (más `<CollabProvider>`), y los steps/hooks consumen `useRegisterCatalogs()`
> (`useStep1Selects`, `useStep3Selects`, `useStepLocationSelects`, `StepPhytosanitary`, `StepRisks`,
> `OptionSelectModal`). El texto de abajo queda como registro histórico del plan.

#### (histórico) infra lista, cableado pendiente

**✅ Infra (sin cablear, aditiva, tsc-limpio):** `context/RegisterCatalogsContext.tsx` (provider +
`useRegisterCatalogs`, adaptado: `getSelectedTenantId` y `getLocalAllSelectData()` sin arg) +
`components/RegisterCatalogsGate.tsx` + `probeLocalDb` en localSelectService. Nada la usa aún → cero cambio
de comportamiento del registro actual.

**⚠️ Cableado pendiente (riesgoso, RegisterTreeScreen +815/−624 + 5 hooks):**
1. RegisterTreeScreen → split `RegisterTreeScreenInner` envuelto en `<RegisterCatalogsProvider>`; Inner usa
   `useRegisterCatalogs()` + `<RegisterCatalogsGate>` cuando status≠'ready'.
2. `useStep1Selects`/`useStep3Selects`/`useStepLocationSelects`/`StepPhytosanitary`/`StepRisks` → consumir el
   context en vez de `getLocalAllSelectData()`/`getLocalCategoryTypes()` por step.
Hacer con foco + prueba en dispositivo (no apurar). Desbloquea `e6ed3a9` (preparar/registrar en tenant sin árboles).

### 🔵 FASE CORE DE SYNC — reconciliación por capas (completada)

Estrategia confirmada: adoptar la versión del source **por capas en orden de dependencia** (el core del
base es un snapshot anterior del mismo código del source, no mejoras propias). Cadencia acordada:
**L1 → parar a probar en dispositivo → L2 → L3 → L4.** Backend del base **ya soporta** la arquitectura:
`/sync/manifest` expone `zone_types/site_types/site_tenants/site_sections` (`syncVersionHooks.js:17-56`).

**✅ L1 — Fundación (PORTADO, tsc limpio, pendiente de prueba en dispositivo):**
- Añadidos 4 repos verbatim: `ZoneTypeRepository` (→`tb_tipo_zona`), `SiteTypeRepository` (→`tb_tipo_sitio`),
  `SiteTenantRepository` (→`tb_sitio_tenant`, paginado+FK-guard), `SiteSectionRepository`
  (→`tb_sitio_seccion`, paginado+FK-guard). Solo referencian símbolos ya presentes en el base.
- Adoptado `SyncCoordinator` del source (era subconjunto estricto, +130/−0): RESOURCE_DEPENDENCIES con la
  jerarquía de sitios, expansión transitiva de scope, chequeo `TREES_REQUIRED_IN_MANIFEST`, y guardia FK
  que fuerza re-sync FULL de `species/site_tenants/site_sections` cuando sincroniza `trees`.
- **Adaptación vs source:** se quitó el import+llamada a `ensureOfflinePreparationSchema` (el base ya crea
  esas 4 tablas al arranque vía `runtimeMigration.runSchemaSyncMigrations` + asset `arbolec.db`; portar la
  función habría duplicado ~400 ln de DDL contra la migración Drizzle del base). Schema, apiConfig y
  `LocalVersionStore` del base **ya tenían** las tablas/endpoints/scaffold FK → sin cambios.
- `mapService.TENANT_PRELOAD_SYNC_RESOURCES`: +`zone_types`,`site_types` (match con source).
- **Aditivo, sin doble escritor:** antes nadie poblaba esas 4 tablas (el base usaba `DEFAULT_ZONE_TYPE_ID=1`/
  `DEFAULT_SITE_TYPE_ID=5` en registerService, que se conserva como fallback).
- **Cambio de comportamiento a vigilar en prueba:** preparar-tenant y full sync ahora **abortan** si el
  manifest no incluye los recursos de jerarquía de sitios (guard FK del source). El backend del base los
  expone, pero si una build apunta a un backend viejo, el sync fallaría con "Manifest incompleto".

**✅ L2 — Taxonomía por nombre en push (`f37ac1b`, commit `9bceb78`, tsc limpio):** `findLocalSpecieByName`
(localSelectService) + `resolveTreeTaxonomyForSync` (localTreeService) reemplaza el `isNewTaxonomy` inline en
los 2 bloques del push; ancla especie/familia al catálogo por nombre (repara FK 500 `idEspecie` / familia
perdida en árboles atascados). Preservados los campos extra del formData del base.

**✅ L3 — Resiliencia de envío (`a41b497`, tsc limpio, pendiente de prueba en dispositivo):**
- 3 services nuevos verbatim: `treeSyncRetryService` (recordSyncSuccess/Failure, resetForManualRetry,
  deriveSyncHealth), `treeExportService` (export JSON portable v1 + Sharing), `classifySyncError`.
- 4 columnas en `tb_arbol_local` (`retryCount/lastSyncError/nextRetryAt/exportedAt`, integer/text planos →
  afinidad INTEGER/TEXT; runtimeMigration las crea con ALTER). SyncManager: registra éxito/fallo + `retryTreeNow`.
- localTreeService: getLocalTrees expone `syncHealth` derivado; `getLocalTreeForExport`/`markLocalTreeExported`;
  centinela de backoff (`CAST(COALESCE(nextRetryAt,0))<=now`) excluye del auto-retry. MyRecords: chip de salud
  (Reintentando n/5 / Error de envío / otro tenant) + acciones Reintentar/Exportar JSON/Descartar; descarte
  manual con aviso reforzado si no se exportó.
- **Adaptaciones:** dropeadas columnas `observacionesRevision`/`estadoRegistro` (el base no las tiene en
  tb_arbol_local; estadoRegistro se deriva de `arbolVerificado`). `expo-file-system` → `/legacy` (Expo 56).
- **Diferido (H6):** el re-throw del pre-check de `pending_photos` (anti-duplicados) — el base maneja
  pending_photos distinto (sin el bloque pre-check del source); requiere revisar ese path aparte.

**✅ L4 — Reconcile / aislamiento FK (completo en lo práctico, tsc limpio, pendiente prueba en dispositivo):**
- **A-funcional (commit `be0ee97`):** `LocalVersionStore` adoptado del tip (check-loop FK-chain + bump **v2**)
  → re-pull único de la cadena FK; con el full-sync de species de L1, los árboles antes omitidos por
  especie ausente **aterrizan**.
- **B+A-diagnóstico — FK-guard (sin commitear):** `tb_arbol_sync_skip` (schema + LOCAL_TABLES runtime) +
  `SyncSkipService` (recordSkips/clearResolved/countByReason) + **guardia FK en `TenantTreeRepository.upsertAll`**:
  detecta especie/sección ausente, **OMITE** esos árboles (no aborta el sync), los registra para diagnóstico,
  y excluye los omitidos del reconcile (`skippedOrphanIds`, no se marcan deshabilitados). **Preservado todo el
  flujo de coords del base (`tb_caracteristica`)** — no se adoptó el tip wholesale por eso. Meta-check omitido
  (el base ya siembra meta_caracteristica).
- **Ya en el base (NO portar — regresaría):** **C disable/enable** completo (`treeStatusService` 318 ln
  superconjunto, tab "Deshabilitados", handlers, cola offline) + filtros cross-tenant (`getLocalTrees`/
  `myRecordsCount`) + campo `status`/clasificación 403 terminal_tenant (`classifySyncError`). Absorbidos por
  `1d3f07f` en forma divergente y más rica que el source.
- **⏸ D diferido:** `e6ed3a9` (preparar/registrar en tenant sin árboles) — depende de `RegisterCatalogsContext`
  (fase del provider, aparte).

### 🟠 DIFERIDOS — feats de mapa (entangled con MapComponent/InicioScreen/BottomSheet divergidos)
`2605f99` (mi-ubicación: su InicioScreen mezcla el wiring de `useMapTreeEdit` que el base no tiene
cableado) · `9b0854d` (tree codes: cambia 171 líneas del MapComponent colaborativo divergido) ·
`05c6b7e` (dismissal del BottomSheet divergido). Requieren primero la integración de `useMapTreeEdit`
en InicioScreen (4030742/a00acef) y reconciliar el MapComponent del base (mapa colaborativo).

### 🟠 DIFERIDO — core de sync divergente (~1000 líneas)
`a41b497` (retry/needs_attention/export JSON), `f37ac1b`, `7e1bbbf`, `b7a35d9`, `026342e`, `e6ed3a9`,
`30bb120` rutean por `localTreeService.syncLocalTree` / `resolveTreeTaxonomyForSync` / FK-guard de
`TenantTreeRepository`, divergidos del base. Reconciliar el core de sync es un esfuerzo separado y
testeado en dispositivo (riesgo de regresar el push probado del base). El source además sincroniza la
jerarquía de sitios como 4 repos extra (ZoneType/SiteType/SiteTenant/SiteSection) que el base puebla
distinto (mapService/seed).

### 🟠 DIFERIDOS — entangled con estructura de push divergente del base
`f37ac1b` (recuperar taxonomía por nombre: usa `updateTaxonomy`/`resolvedSpecieId`/`principalPhotoIndex` del push del source; el base usa `isNewTaxonomy`). El núcleo `findLocalSpecieByName` es extraíble, pero la integración en el push requiere el contexto actual del push del base.

### ✅ YA EN BASE → OMITIR (absorbidos por `1d3f07f`/`54aa14d`, en forma divergente)
`b859d1f` (observaciones en cards) y el **clúster de fotos/registro/modales**: `5774a23` (captura/menú
foto, add/add), `8d61baa` (foto principal), `f666426`/`a114a74`/`4404c8f`/`697b5f5` (taxonomía toggles),
`41d43e8` (OOM fotos), refactors de `StepGeneral` (base difiere ~1015 líneas). Re-aplicarlos **regresaría**
el base al stack viejo.

### ⏸ DIFERIDOS — feats de UI (núcleo extraíble, pero wiring en registro/mapa divergido)
`9bf9d97` (Open-Meteo: hook+service nuevos OK, 7 regiones de integración) · `2605f99` (mi-ubicación) ·
`9b0854d` (tree codes en mapa) · `05c6b7e` (dismissal sheet) · `0fac722` (coordenada única) ·
`a41b497` (retry/needs_attention/export JSON: 3 services nuevos + wiring MyRecords).

### ⏸ DIFERIDOS — data/sync en archivos divergidos (requieren integración quirúrgica per-commit)
`7699394` (aislar por tenant: localTreeService/TenantTreeRepository) · `106950c` (corrección v9) ·
`f37ac1b` (recuperar taxonomía en push) · `7e1bbbf`/`b7a35d9` (disable/enable offline) ·
`de0958d`/`900870f`/`5b233b4` (marcadores/fotos) · correcciones (`49b6b11`/`712e6ee`/`97c96fa`/`b4a9a2a`/
`026be64`/`f777db2`/`bb64ecb`/`a00acef`).

### ⏸ DIFERIDOS — falta infraestructura del source en el base
`30bb120` (SiteType/ZoneTypeRepository ausentes) · `026342e` (guardia-FK previa) ·
`e6ed3a9` (RegisterCatalogsContext ausente) · `57c452e` (modelo de marcadores isLastFinished/mirrorExists).

> Para cada diferido de data/sync: **verificar primero si el base ya lo resuelve** (en su forma) antes de
> portar, y aplicar solo el fix puntual adaptado, sin pisar la versión del base.

---


> **Fuente:** `v1-source/test/mode-offline-v2` (remoto temporal `v1-source` =
> `/Users/j0hn/Documents/ArbolEc.v1/ArbolEc-Movil`). **Destino:** rama `epic/app-migration` de este repo.
> El base integró el source por última vez el **2026-06-04** (`71dbb4e`). Todo lo del source posterior a
> esa fecha es el **delta a portar**: **61 commits (2026-06-06 → 2026-06-23)**.
>
> **Mecanismo:** `git cherry-pick -x <hash>` en **orden cronológico** (viejo→nuevo, como abajo) para
> respetar dependencias entre commits. El cherry-pick es el oráculo preciso de "ya presente": si el cambio
> ya está, git lo reporta vacío/sin efecto; si choca, se adapta. Antes de adaptar cada commit, **leer la
> memoria relacionada** (col. *Memoria*).

## Leyenda
- **Tipo:** `fix` · `feat` · `chore` · y marca **★crítico** (integridad de datos / sync / multi-tenant).
- **Riesgo de conflicto:** **ALTO** (toca zonas con refactor fuerte del base: modales `SelectModal`/
  `OptionSelectModal`/`BottomSheet`, pasos de `RegisterTree`, Reanimated 4, `MapComponent`/`MapScreen`),
  **MEDIO** (lógica de sync/DB/repos, `runtimeMigration`, contratos de versión), **BAJO** (feature aislada
  o tweak de estilo en archivo poco tocado por el base).
- **Estado en base:** `FALTA` (confirmado ausente por grep de señal distintiva), `FALTA?` (probable
  ausente — posterior a la frontera 06-04), `VERIFICAR` (el base tiene trabajo propio paralelo del mismo
  tema; confirmar solapamiento con diff antes de portar).

## Tabla (orden de aplicación = cronológico)

| # | hash | fecha | tipo | tema | resumen | memoria | riesgo | estado base |
|--:|------|-------|------|------|---------|---------|--------|-------------|
| 1 | dab936c | 06-06 | fix | mapa/tablet | ajustar controles públicos del mapa en tablet | user_responsive_design | BAJO | FALTA? |
| 2 | 9c15229 | 06-07 | fix ★ | tenant | aislar lista de árboles al tenant activo + eliminar fallback público | cross_tenant_adoption_bug | MEDIO | FALTA? |
| 3 | 5774a23 | 06-07 | feat | fotos | captura directa + menú por foto (recortar/pin/eliminar) y visor | foto_principal | ALTO | FALTA? |
| 4 | 5b00700 | 06-07 | fix | tenant/sitios | filtrar selector de sitios por tenant activo (registro/edición) | cross_tenant_adoption_bug | ALTO | FALTA? |
| 5 | c8d1679 | 06-07 | fix | registro/tablet | medir chrome del selector con onLayout (buscador en tablet) | user_responsive_design | ALTO | FALTA? |
| 6 | fbf0e11 | 06-08 | feat | registro | selector/escritura bifurcaciones de fuste [0,1,2,3] | — | ALTO | FALTA? |
| 7 | fd8a020 | 06-09 | feat | mapa | copiar código del árbol desde el detalle (confirmación temporal) | — | MEDIO | FALTA? |
| 8 | 8360c15 | 06-09 | fix ★ | DB/registro | mostrar árboles locales con columnas boolean de afinidad TEXT (CAST) | runtime_migration_boolean_affinity | MEDIO | VERIFICAR (base ya tiene `CAST(COALESCE`) |
| 9 | 629bf03 | 06-09 | chore | registro | remover herramienta de diagnóstico temporal de Mis Registros | — | BAJO | FALTA? |
| 10 | 8d61baa | 06-09 | feat | fotos | marcar foto principal (registro/edición/MyRecords) offline-first | foto_principal | ALTO | VERIFICAR (base tiene 23f379e fotos) |
| 11 | f666426 | 06-10 | feat | registro | formulario offline-first: catálogos precargados + fix edición synced | new_catalog_offline_creation | ALTO | FALTA? |
| 12 | d8fcfbc | 06-10 | fix | mis-registros | mostrar todos mis registros | adopted_visibility_bug | MEDIO | FALTA? |
| 13 | 4030742 | 06-10 | feat | mapa-inicio | editar árbol desde el detalle del mapa (descargar/editar offline) | map_inicio_tree_edit | ALTO | FALTA? |
| 14 | 9eb107f | 06-10 | fix | edición/sitio | persistir eje verde/emplazamiento en tb_sitio_local al editar | site_zone_type_fk_desync | MEDIO | FALTA? |
| 15 | 7e1bbbf | 06-10 | fix ★ | offline | deshabilitar/rehabilitar offline-first sin perder árboles sin espejo + orden borrado FK | disable_enable_offline | MEDIO | FALTA? |
| 16 | 7699394 | 06-10 | fix ★ | tenant | aislar árboles por tenant en Mis Registros, sync y reconcile | cross_tenant_adoption_bug | MEDIO | FALTA? |
| 17 | 106950c | 06-10 | feat ★ | correcciones | confirmación de corrección aplicada (contrato v9) | correccion_aplicada_field | MEDIO | VERIFICAR (base contrato v8) |
| 18 | b7a35d9 | 06-10 | feat | mis-registros | deshabilitar/rehabilitar con tab "Deshabilitados" | disable_enable_offline | ALTO | FALTA? |
| 19 | 30bb120 | 06-11 | fix ★ | sync | deshabilitar tipos de sitio/zona obsoletos en full sync | site_zone_type_fk_desync | MEDIO | FALTA? |
| 20 | de0958d | 06-11 | fix | fotos | mostrar fotos descargadas en card y visor de synced | foto_principal | MEDIO | FALTA? |
| 21 | 900870f | 06-12 | feat | mapa/registro | resaltar último árbol registrado + borradores en el mapa | registro_visibilidad_pendientes | MEDIO | FALTA? |
| 22 | df6ac13 | 06-12 | fix | registro/UI | aumentar altura de slices de selección (celulares verticales) | user_responsive_design | ALTO | FALTA? |
| 23 | b859d1f | 06-12 | feat | mis-registros | mostrar observaciones en cards de borradores | corrections_feature | MEDIO | FALTA? |
| 24 | 19843de | 06-12 | fix | edición | ocultar "Guardar borrador" al editar árboles respaldados por servidor | adopted_visibility_bug | MEDIO | FALTA? |
| 25 | 8d1d045 | 06-17 | feat ★ | catálogos | crear taxonomía/sitio nuevos confiables (online+offline) + chips de desambiguación | new_catalog_offline_creation | ALTO | FALTA? |
| 26 | f37ac1b | 06-17 | fix ★ | sync | recuperar taxonomía por nombre en el push (árboles atascados) | new_catalog_offline_creation | MEDIO | FALTA? |
| 27 | aa69ea0 | 06-17 | feat | catálogos | editar/eliminar catálogos pendientes antes de enviarlos | new_catalog_offline_creation | ALTO | FALTA? |
| 28 | a114a74 | 06-18 | feat | taxonomía | toggle Especie/Familia, chips y menú de acciones | new_catalog_offline_creation | ALTO | FALTA? (sustituido por 4404c8f) |
| 29 | 026342e | 06-18 | fix ★ | sync | recuperar árboles omitidos por especie ausente + medir huérfanos | reconcile_orphan_disabled | MEDIO | FALTA? |
| 30 | 4404c8f | 06-18 | feat | taxonomía | toggle Común/Especie/Familia y menú de acciones | new_catalog_offline_creation | ALTO | FALTA? |
| 31 | 8c315f9 | 06-18 | fix | registro/UI | BifurcacionesField: separación con input inferior | — | BAJO | FALTA? |
| 32 | 697b5f5 | 06-18 | feat | taxonomía | nombre común por modo (búsqueda/crear en Especie-Familia) | new_catalog_offline_creation | ALTO | FALTA? |
| 33 | 9bf9d97 | 06-18 | feat | registro | autocompletar altitud al cambiar coordenadas (Open-Meteo) | — | BAJO | **FALTA** (grep) |
| 34 | 41d43e8 | 06-18 | fix ★ | fotos | evitar crash OOM al cargar fotos de galería/cámara | foto_principal | MEDIO | FALTA? |
| 35 | f777db2 | 06-18 | feat | inicio | detalle de árbol con Descargar/Editar y correcciones por aplicar | map_inicio_tree_edit | ALTO | FALTA? (precede bb64ecb) |
| 36 | 97c96fa | 06-18 | feat | mapa | colores estado "por corregir" (paleta web) + leyenda | corrections_feature | MEDIO | FALTA? |
| 37 | b4a9a2a | 06-19 | feat ★ | registro/admin | admin fija estado de registro (3 estados) + correcciones en formularios | admin_registration_status_3estados | ALTO | FALTA? |
| 38 | bb64ecb | 06-19 | feat | inicio | detalle de árbol con Descargar/Editar y correcciones por aplicar | map_inicio_tree_edit | ALTO | FALTA? |
| 39 | 7b4f313 | 06-19 | fix | registro | respetar onSelectOption en SelectModal (no borrar nombre común) | new_catalog_offline_creation | ALTO | FALTA? |
| 40 | 5b233b4 | 06-19 | fix | offline/mapa | unificar marcadores locales y fotos pendientes | registro_visibilidad_pendientes | MEDIO | FALTA? |
| 41 | a00acef | 06-19 | feat | inicio | editar/descargar árboles desde marcadores locales del mapa | map_inicio_tree_edit | ALTO | FALTA? |
| 42 | a24f4f5 | 06-19 | fix | taxonomía | conservar toggle + fijar ids de familia/especie/nombre común nuevos | new_catalog_offline_creation | ALTO | FALTA? |
| 43 | e6ed3a9 | 06-19 | fix ★ | offline | permitir preparar y registrar en tenant sin árboles/sitios | fk_validation_and_local_protection | MEDIO | FALTA? |
| 44 | 336587f | 06-19 | fix | registro/UI | corregir scroll en selectores con grid | user_responsive_design | ALTO | FALTA? |
| 45 | 49b6b11 | 06-19 | feat | correcciones | toggle único "Corregido" y confirmación desde cualquier entrada | correccion_aplicada_field | MEDIO | FALTA? (dup de 712e6ee) |
| 46 | 6fcf932 | 06-19 | fix ★ | offline | auto-sanar catálogo base tb_meta_caracteristica en init | fk_validation_and_local_protection | MEDIO | FALTA? |
| 47 | db1f5ea | 06-19 | fix | tenant | diferenciar errores de activación de tenant en campo | cross_tenant_adoption_bug | BAJO | FALTA? |
| 48 | f69b95c | 06-19 | fix | registro/UI | grids de opciones con icono responsive en celulares | user_responsive_design | ALTO | FALTA? |
| 49 | 57c452e | 06-19 | fix ★ | mapa | mostrar árboles synced sin espejo en tb_arbol | adopted_visibility_bug | MEDIO | FALTA? |
| 50 | aa6af45 | 06-19 | fix | mis-registros/UI | ajustar tabs en celulares (etiquetas abreviadas) | user_responsive_design | MEDIO | FALTA? |
| 51 | 712e6ee | 06-19 | feat | correcciones | toggle único "Corregido" y confirmación desde cualquier entrada | correccion_aplicada_field | MEDIO | FALTA? |
| 52 | ee5819d | 06-19 | feat ★ | resiliencia | enviar clientRequestId estable + timeouts/idempotencia | send_resilience_retry_policy | MEDIO | **FALTA** (grep) |
| 53 | 2605f99 | 06-19 | feat | mapa-inicio | botón "mi ubicación" con punto efímero + guard de límites | — | MEDIO | **FALTA** (grep) |
| 54 | 72e92c3 | 06-19 | fix ★ | sync | reconciliar colisión de nombre_cientifico en upsert de especies | codigo_unique_sync_collision | MEDIO | FALTA? |
| 55 | a41b497 | 06-19 | feat ★ | resiliencia | política de reintentos + estado needs_attention + export JSON | send_resilience_retry_policy | MEDIO | **FALTA** (grep) |
| 56 | 026be64 | 06-19 | feat ★ | correcciones | estado read-only investigador + checklist de aceptación centralizado | investigador_readonly_correction_checklist | ALTO | **FALTA** (grep) |
| 57 | 0fac722 | 06-20 | feat ★ | registro | guard de coordenada única para árbol vivo + mensajes amables (no 400 crudo) | send_resilience_retry_policy | MEDIO | FALTA? |
| 58 | 9b0854d | 06-20 | feat | mapa | mostrar códigos de árbol en el mapa | — | MEDIO | FALTA? |
| 59 | 05c6b7e | 06-20 | fix | mapa/UI | mejorar dismissal del tree detail sheet | — | ALTO (BottomSheet/Reanimated) | FALTA? |
| 60 | c64339b | 06-23 | fix | build/env | variable faltante para construir apk | local_build_env_injection | BAJO | VERIFICAR (base tiene su propio eas/env) |
| 61 | b69059d | 06-23 | fix ★ | sync | liberar slot codigo_UNIQUE antes del upsert (choque al preparar tenant) | codigo_unique_sync_collision | MEDIO | FALTA? |

## Notas de ejecución
- **Orden:** aplicar cronológicamente (1→61). Varios commits son iteraciones del mismo tema (p.ej. 28→30
  toggle de taxonomía; 45↔51 toggle "Corregido"; 35↔38 detalle inicio): al portar en orden, el último
  prevalece; los intermedios pueden resultar vacíos al cherry-pick → `--skip`.
- **`VERIFICAR` (solapamiento con trabajo propio del base):** filas 8, 10, 17, 60. El base ya tiene
  versión propia de afinidad boolean (`CAST(COALESCE`), de fotos (`23f379e`), de contrato (`v8`) y de
  env/eas. Antes de portar estas, hacer `git show <hash>` + diff contra el base y decidir adaptar vs
  omitir, para no pisar lo del base ni duplicar.
- **Contratos de versión:** el base está en `TREE_CONTRACT_VERSION v8`; el source llega a `v9` (fila 17).
  Al portar, mantener la numeración **monótona y única** en el base (no introducir saltos/duplicados).
- **Riesgo ALTO concentrado en UI de registro/modales/mapa:** el base refactorizó `SelectModal`/
  `OptionSelectModal`/`MultiSelectModal` (BottomSheet↔Modal), migró a **Reanimated 4** y cambió
  `MapComponent`/`MapScreen`. Esos cherry-picks casi seguro chocan: adaptar al patrón del base, no forzar
  el del source.
- **Confirmado ausente por grep (alta prioridad, features de fondo):** 33 (Open-Meteo), 52
  (clientRequestId), 53 (mi ubicación), 55 (needs_attention/export JSON), 56 (read-only investigador).

## Siguiente paso
Revisar/ajustar esta matriz (orden, omitir filas, agrupar). Tras tu visto bueno, se inicia el porte por
lotes vía cherry-pick + adaptación guiada, validando con `npx tsc --noEmit` tras cada lote.
