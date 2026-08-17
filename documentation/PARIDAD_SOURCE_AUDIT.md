# Auditoría de paridad SOURCE → BASE (2026-07-12)

> ## ✅ REMEDIACIÓN COMPLETA (2026-08-17)
>
> La auditoría exhaustiva de 3 agentes (2026-08-08, ~50 hallazgos A/B/G/F/O/U) se remedió
> ÍNTEGRA en 12 fases sobre `epic/app-migration`. Cerrado: duplicación de árboles en servidor
> (G1/G2/G3 — edición online vía syncLocalTree, contrato de sitio correcto, clientRequestId
> idempotente), visibilidad de adopciones (F-2 mode edit/correction, F-3 filtro con escapes),
> ciclo de sitios pendientes local-only (G5-G9/G12), flujo crear-nuevo restaurado (B1-B6),
> layout+estilos del source en selectores (A1-A12: grillas reales, A-Z, recientes, grid3/grid4,
> guidanceTone, hideSearch, altura dinámica), modo prueba completo (F-7 refresh de campo, F-22
> eliminar con motivo, readOnly hint), mapa/tenant/sheet (F-6 isPackUsable, F-8 tenantContext,
> F-9 merge de marcadores, F-11 dismissal reparado, F-12 slots, F-14 clamps), validaciones
> numéricas estrictas + 5 fotos mínimas, índices Drizzle materializados (ensureIndexes + compuesto
> tenantId/syncStatus), perf (expo-image, InteractionManager, contador de donas), organización
> visual (U-1 fila icon-only, U-3 sheet icon-only + Eliminar full-width, U-4, U-9 PDF con los
> tres campos, U-5 fondos WebP 8.5MB→~400KB) y **medición v2 completa** (F-1: dos fases,
> multipunto, arrastre, unir, grupos, brújula — 8 archivos nuevos + slice reescrito + merge
> manual en MapComponent/MapModal preservando eventId/marcador-por-zoom/slots).
> **NO hecho a propósito**: F-25 (API no lo soporta; WorkManager cubre), O-6 (z12 correcto),
> B10 (taxonomía en modo prueba — bloqueada hasta el proyecto de discriminante eventId en
> catálogos, ver plan aparte), B11/A6-confirmar/F-27 (el base es mejor o es deliberado).
> **Pendiente real**: deploy del `comentario` en el api, rebuild nativo, y TODA la verificación
> en dispositivo (solo hay tsc verde).

**SOURCE** (probado en campo): `ArbolEc.v1` rama `test/mode-offline-v2` (227 commits).
**BASE** (destino): `epic/app-migration` (185 commits), HEAD `2641e17`.

Verificado por **código real** (no por mensajes de commit) con 6 auditores por dominio + verificación
directa de los 4 huecos críticos. Historias git no relacionadas → comparación por comportamiento.

**Veredicto global:** el núcleo está en paridad (sync FK-chain, aislamiento por tenant, reintentos/idempotencia,
medición, "Por Corregir", contrato v9, pipeline de código central, la mayor parte del formulario y las fotos).
Quedan **~25 huecos reales**; abajo priorizados. Varios son "el base lo resuelve distinto pero equivalente"
(no accionables) y se listan aparte.

> ⚠️ **Las tablas de abajo son la foto original del 2026-07-12, no el estado actual.** Casi todos esos huecos
> ya están cerrados. Para saber qué falta hoy, salta a **§ Estado de remediación** y **§ Qué queda realmente**
> al final del documento.

---

## 🔴 CRÍTICOS (pérdida de datos / degradación silenciosa)

| # | Hueco | Commit source | Evidencia base | Impacto |
|---|---|---|---|---|
| C1 | **DROP incondicional** de `tb_caracteristica_local`/`tb_inconveniente_local` cuando falta la col `contenido`, sin guard `COUNT(*)`+`ALTER` | `a28556a` | `config.ts:344,372` | Un dispositivo con borradores y esquema legacy **los pierde** al actualizar. |
| C2 | **Admin "En revisión" + observaciones NO se persiste ni pushea** en registro/edición nuevos; colapsa a boolean `arbolVerificado` | `b4a9a2a` | `tb_arbol_local` solo tiene `arbolVerificado` (`local_drafts.ts:32`); push manda solo `treeVerified` Y/N | El admin elige "En revisión" en el móvil y se degrada a "No verificado" **en silencio**. Faltan cols `estadoRegistro`/`observacionesRevision` + envío. |
| C3 | **Foto principal nunca llega al backend** (UI + persistencia local completas, mitad móvil→servidor ausente) | `8d61baa` | sin `PHOTO_SET_PRINCIPAL`, sin `setPrincipalTreePhoto`, `reconcileTreePhotos` de 2 args (`registerService.ts:760`), corrections ignora principal del server (`CorrectionsScreen.tsx:70-98`) | **SOLO-MÓVIL** (backend YA listo: `treePhoto/model.js:52` `es_principal`, `PATCH /tree-photos/:photoId/principal`, upload acepta `principalIndex`, GET devuelve `es_principal`). Falta cablear el móvil: leer `es_principal`, enviar `principalIndex`/PATCH, `reconcileTreePhotos` de 3 args. |

## 🟠 ALTOS (fixes probados en campo / funcionales)

| # | Hueco | Commit | Evidencia base | Nota |
|---|---|---|---|---|
| H1 | **Guard OOM de fotos NO migrado**: sin `photoProcessingService` (resize 2048/JPEG 0.7), sin `treePhotoPicker`, sin dep `expo-image-manipulator`, sin `largeHeap` | `41d43e8` | pickers inline full-res sin try-catch (`RegisterTreeScreen.tsx:1011,1033`) | **Crash en campo** que el source corrigió. Solo se migró el render con `expo-image`. |
| H2 | **`googleCode`/`googleCodeSuffix`/`codeMode` NO se mapean server→local** en el sync | `6bc174e` | `TenantTreeRepository.ts` (grep vacío) | Synced traídos del server quedan sin código. **Debilita la feature editar-desde-mapa recién hecha** (`getServerTreeCodePayloadById` lee vacío). |
| H3 | **Recalcular código al mover el pin en edición synced**: FALTA completo | `9da89da` | `RegisterTreeScreen.tsx:276` (`if(preserveCode) return`), `:638` | Mover un synced a otra celda Plus Code conserva el código viejo. |
| H4 | **Deshabilitar/rehabilitar offline no se drena**: `processTreeStatusChangeQueue` sin caller | `b7a35d9` | solo su propio catch (`treeStatusService.ts:310`); falta wire en `SyncManager`/`SyncProvider` | Acción offline nunca se sincroniza al reconectar. |
| H5 | **`validateTenantOfflineSync` + recuperación `invalidateResources` on-failure** ausentes | `a28556a`/`e6ed3a9` | sin la función (grep vacío); `mapService.ts:495-517` sin try/catch de recovery | Sin validación FK-chain post-sync (PRAGMA foreign_key_check) ni re-sync forzado ante prepareTenant fallido. |
| H6 | **Marcadores del mapa: modelo antiguo** — sin `mirrorExists` (synced sin espejo) ni "resaltar ÚLTIMO" (`isLastFinished`) ni radio/halo por tipo | `57c452e`/`900870f`/`5b233b4` | `mapService.fetchLocalDraftLocations:860` (banderas viejas `isNewRegistration`/`isLocalDraft`); `treeLayerStyles.ts` sin estilos de zoom por tipo | Base = versión previa/divergente de la capa de marcadores. |

## 🟡 MEDIOS (parciales / funcionales menores)

| # | Hueco | Commit | Evidencia base |
|---|---|---|---|
| M1 | Validación de obligatorios **ampliada** (ubicación step0, fitosanitario step3, riesgos granulares/nivel/prioridad step4) | `bd014de` | `RegisterTreeScreen.tsx:1087-1129` (set viejo) |
| M2 | **Sitios NO filtrados por tenant activo** (sin join `tb_sitio_tenant`, sin vínculo al crear, `fetchSites` sin tenantId) | `5b00700` | `localSelectService.ts:81-96,263-278` |
| M3 | **Editar/eliminar catálogos pendientes** (rename/delete cascada + bloqueo si un árbol lo usa): FALTA | `aa69ea0` | sin equivalente |
| M4 | **Ocultar "Guardar borrador" al editar synced**: FALTA gating por `isServerBackedEdit` | `19843de` | `FooterActions.tsx:52,77` |
| M5 | **Enviar solo campos modificados al editar** (diff vs `getTreeById`; 1 inconveniente/request): FALTA | `a25fc6d` | `TreeApiService.ts:656-718` (manda todo) |
| M6 | Nombre común nuevo **no persiste pseudónimo local** ni valida duplicados offline | `697b5f5` | `localSelectService.ts:218-237` sin invocar |
| M7 | **Grid de opciones** (`optionLayout:'grid'`) ignorado; `StepRisks` renderiza 1 columna | `b850f29` | `OptionSelectModal` FlatList 1 col; `StepRisks.tsx:221,260` |
| M8 | **Recuperación de galería tras recreación de Activity** (no existe `treePhotoPicker`/`getPendingResultAsync`) | `99f3ac6` | pickers directos |
| M9 | Sección **"Correcciones por aplicar" en el sheet del mapa** no renderizada | `f777db2` | `TreeDetailBottomSheet.tsx` sin observaciones |
| M10 | Redirigir a tab **Borradores/Pendientes** tras guardar borrador/registrar offline | `55dfa26`/`0105bf2` | `handleSaveDraft` no navega con `initialTab` |
| M11 | **Cap de 20 min** (1200 s) en `duracionRegistroSeg` | `28090d9` | `RegisterTreeScreen.tsx:720` sin límite |
| M12 | `codeConflictWarning` post-submit + **400 `duplicateLiveCoordinate` amable** (no crudo) | `2958f3c`/`0fac722` | `RegisterTreeScreen.tsx:286,822-829` |
| M13 | `getLocalTrees` WHERE sin `CAST(... AS INTEGER)` ni filtro `adoptedForEdit` (frágil en DB legacy) | `8360c15` | `localTreeService.ts:777,902` |
| M14 | Labels de progreso `zone_types`/`site_types` en preparación | `2ffd38e` | `tenantPreparationService.ts` (cosmético) |
| M15 | Normalización DATETIME MySQL (`YYYY-MM-DD HH:MM:SS`) en fechas del server | (posterior) | `TenantTreeRepository` usa `new Date()` directo |

## ⚪ OMITIDO A PROPÓSITO — re-evaluar (el usuario quiere "todo")

| Hueco | Commit | Nota |
|---|---|---|
| **Modo prueba: ELIMINAR árboles + gating por `eventId`==sesión** (+ columna `eventId` de árbol + contrato `tenant_locations_v10`) | `af3c170` | Se omitió al portar editar-desde-mapa. Es un set de "modo prueba" completo. Decidir si se trae. |

## 🔧 CONFIG / BUILD (decisión de infra, no código de producto)

| Item | Commit | Nota |
|---|---|---|
| Estilo 3D apunta a `j4ime06`, source usa **`johgg10`** | `5e41387` | `mapStyles.ts:5` — **puede romper el 3D** si el token de runtime es de johgg10. |
| `eas.json`: `arm64-v8a` + token Mapbox en env | `d46ac9a`/`c64339b` | build |
| `eas.json` perfil `preview` → `buildType: apk` | `195641e` | sin esto EAS genera AAB |
| `.gitignore` `*.swp/*.swo` | `b843d62` | trivial |

---

## ✅ En paridad verificada (NO accionable)
Sync FK-chain completo (SiteTenant/SiteSection/SiteType/ZoneType byte-idénticos, SyncCoordinator,
TenantTreeRepository skip-huérfanos + `tb_arbol_sync_skip`, codigo_UNIQUE, colisión nombre_cientifico,
LocalVersionStore v2), reintentos+needs_attention+export JSON, clientRequestId, orden determinístico,
aislamiento cross-tenant; medición A↔B **y multipunto**, códigos en marcadores, mi-ubicación efímero,
dismissal, colores+leyenda, copiar código, editar/descargar synced y locales; foto principal (UI+local),
captura/menú/visor/recorte/georref de fotos, fotos server en MyRecords/Corrections; "Por Corregir",
contrato v9, read-only investigador + checklist (el "toggle Corregido por card" evolucionó a checkbox
único — paridad), tabs/búsqueda/fechas/RangeError de MyRecords; altitud Open-Meteo, bifurcaciones+inclinación,
Plus Code core. El esquema local del base se crea por `runtimeMigration.ts` (reflexión Drizzle), por eso
muchas columnas "no listadas en config.ts" sí existen.

---

## 📌 Estado de remediación (actualizado 2026-08-04, HEAD `4bb1f36` + tanda M3 sin commitear)

### ✅ Hecho y commiteado
C1, C2 (+fixups), H2, **H3** (recalc código al mover pin synced), **H4** (drenar cola deshabilitar/rehabilitar),
**H5** (`validateTenantOfflineSync` FK-chain + `invalidateResources`, con CAST), **M9** (correcciones en sheet),
**H6-datos** (`mirrorExists`: no duplicar marcador synced/espejo), **M4** (ocultar Guardar borrador en synced),
**M10** (aterrizar en tab tras guardar — probado), **M11** (cap 20 min), **M13** (CAST en getLocalTrees),
**M14** (labels progreso), **M15** (normalizar DATETIME). **UI cards:** botones icon-only + comentario visible
sin expandir (incl. synced vía **sync de `comentario` + contrato v11**). **Fix crash Worklets:** los 3 editores de
foto (recorte/pin/visor) reescritos con **gesture-handler + `.runOnJS(true)`** (misma lib que el source, sin
reanimated); Crop con `transform:scale` (fluido). Fixes de crash: Text-strings en TreeCard, galería externa.

### ✅ Batch de fotos — implementado (necesita **rebuild nativo** para probar)
- **H1** (`41d43e8`): guard OOM. Nuevos `src/services/photoProcessingService.ts` (resize 2048/JPEG 0.7,
  fallback a original, cleanup del temporal) + `src/services/treePhotoPicker.ts` (picker blindado
  try-catch + concurrencia acotada). Dep `expo-image-manipulator@~56.0.23` + `largeHeap` en `app.json`.
  Cableados `RegisterTreeScreen` (`handleTakePhoto`/`handlePickImage`→status) y `MyRecordsScreen`
  (`pickFromGallery`/`pickFromCamera`). `expo-image` en thumbnails ya estaba.
- **M8** (`99f3ac6`): recuperación unificada de cámara **y** galería tras recreación de Activity
  (`getPendingResultAsync`, marcador único + un solo consumidor). Cableado en `RegisterTreeScreen` vía
  `useFocusEffect` + `InteractionManager` (`consumePendingPickerOnFocus`, guard de reentrada). Logs
  `[item4]` del source **descartados** (regla no-console.log).
- **C3** (`8d61baa`): foto principal → backend, extremo a extremo. `PHOTO_SET_PRINCIPAL` en apiConfig;
  `isPrincipalFlag`, `es_principal` en `UploadedPhoto`, `registerTreePhotos(opts.principalUri)` +
  append `principalIndex`, `setPrincipalTreePhoto`, `reconcileTreePhotos(principalUri)` (nueva vs
  remota) en `registerService`. `submitFullRegistration` y `TreeApiService` pasan la principal. Push
  offline (`localTreeService`) propaga `principalUriForSync` en photo-only/corrección/nuevas/solo-flag/
  primer-push + PATCH seguro en el skip idempotente (sin reconcile, para no borrar el subconjunto
  pendiente). **Cerrado el `@ts-ignore` de MyRecords**: `updateLocalTreePhotos` ahora persiste
  `principalPhotoUri` (antes la principal marcada offline se perdía).

### ⏳ Backend a deployar
`tree/controller.js`: `comentario` en `/tree/tenant-locations` (necesario para que el comentario llegue a
`tb_arbol` en synced). El bump a v11 ya fuerza el re-pull → **deployar backend ANTES de que la móvil re-pulee**.
El backend de **C3** (`treePhoto`: `principalIndex`/`PATCH /principal`/`es_principal`) ya está en el repo api;
confirmar que esté **deployado** antes de usar la marca de principal desde la móvil con v11.

### ✅/🔲 visual/registro
- **H6-visual — clasificación HECHA** (necesita device para ver): nueva `fetchRegisterLocalTreeLocations`
  (`mapService.ts`) resalta en verde SOLO el ÚLTIMO registro nuevo finalizado (antes: todos los de hoy),
  para coincidir con la leyenda "Último registro" (singular); resto en gris. Preserva el guard
  `mirrorExists` (que el source no tenía) e **Inicio sigue con `fetchLocalDraftLocations` (intacto)**.
  Rewire en `registerMapTreeLocationService`. Reusa flags/colores/leyenda del base (ya alineados al
  diseño FINAL del source: 2 items — verde `newRegistration` + gris `registerDraft`; el violeta/naranja+halo
  intermedios se descartaron en el source). MapModal y MapComponent ya renderizan estos flags.
  - ✅ **Estilos por zoom — PORTADOS** (2026-08-07) sin el refactor que se temía. El source partió la capa en
    TRES `CircleLayer` con filtros porque una expresión `['zoom']` no puede anidarse dentro de un `case`. Aquí
    se invirtió el anidamiento: `interpolate` al tope (única posición legal para `zoom`) y los `case` por tipo
    como SALIDAS de cada parada → mismo resultado visual conservando la capa única del base, sin tocar el
    `MapComponent` colaborativo. `TREE_CIRCLE_RADIUS` / `TREE_CIRCLE_STROKE_WIDTH` en `treeLayerStyles.ts`,
    reusados también en `MapModal` (que duplicaba los mismos valores). La parada cercana conserva los valores
    que el base ya usaba, así que por debajo de zoom 20 el mapa se ve idéntico a antes.
- ✅ **M12 — CERRADO, no queda nada que portar** (verificado 2026-08-04). El guard local de coordenada existe
  (`duplicateCoordinateService` + pre-check en `handleRegister`), `codeConflictWarning` está cableado, el backend
  responde **409** con `userMessage` redactado (`tree/controller.js:2219`), `ApiError` ya usa ese `userMessage`
  como mensaje (`apiUtils.ts:35`) y `classifySyncError` lo clasifica `terminal_conflict` con `autoRetry:false`,
  así que un árbol en cola no quema sus 5 reintentos contra un error irreparable. No hay "400 crudo".

### ✅ Sistema de selección — COMPLETO (2026-08-04, commits `37cb01d` / `4bb1f36` + tanda M3)
- **M2** (sitios por tenant): `getLocalSites` con `innerJoin tb_sitio_tenant` + dedupe por nombre (menor `id_s`);
  `[]` sin tenant activo; `fetchSites?tenantId`; `insertLocalSite(name, tenantId, {remoteSiteId})` transaccional
  que asegura el vínculo y repunta duplicados locales. **Se preservó el id reservado negativo del base** (el
  source usaba `lastInsertRowId`). Defaults `GPS`/zona 1/tipo 5 exportados desde `registerService` (no duplicados).
- **M1** (validación ampliada): step 0 (+referencia/ejeVerde/emplazamiento), step 3 (6 fitosanitarios), step 4
  (5 riesgos granulares + nivel + prioridad, reemplazando el ítem agrupado). `onFieldLayout` cableado a
  StepPhytosanitary y StepRisks. **Bug latente corregido:** `Col` descartaba `onLayout` → los `<Col onLayout>`
  que ya existían en StepRisks nunca registraron posición (tsc no lo ve, props `any`).
- **M7** (grillas): `optionLayout:'grid'` ya lo emitía StepRisks; ahora `OptionSelectModal` lo respeta
  (2 col celular / 3 tablet, `key` en el FlatList porque `numColumns` no cambia en caliente).
- **M6** (pseudónimo local): faltaba la rama `nombreComun` en `handleAddNewItem` — el nombre nuevo no dejaba
  pseudónimo. `insertLocalCommonName` ahora bloquea duplicados por especie ignorando tildes (NFD) y devuelve id.
- **M5** (diff al editar): `updateTree` lee el servidor (`getTreeById` + `transformServerToForm`) y envía por
  `diffPayloadByKey` solo lo cambiado en features/inconvenientes; fallback a enviar todo si no logra leerlo.
  **NO se portó** el workaround de 1-inconveniente-por-petición del source: era para un deadlock que este backend
  arregló en `0f97043` (2026-05-25, ya en `origin/develop`), anterior al propio workaround.
- **M3** (editar/eliminar catálogos locales): 8 funciones transaccionales (delete/rename × familia/especie/
  nombre común/sitio) + `isTaxonomyInUseByTree` (bloquea si un borrador lo referencia por TEXTO), cascada solo
  sobre lo local (aborta si cuelga algo del servidor), y propagación del rename al snapshot del borrador
  (`tb_arbol_local`, `tb_sitio_local`). **Criterio adaptado:** "local" = **id negativo** (`isUnconfirmedCatalogId`),
  no `estado_validacion` — un admin que crea taxonomía offline la marca `verificado` con id negativo y el
  criterio del source la habría vuelto ineditable. UI: iconos lápiz/papelera en fila (no menú oculto),
  `showConfirm` al borrar, mutación de `picker.options` en vivo (es una instantánea del momento de abrir).
- **Orden alfabético + recientes** (no existe en el source, diseñado aquí): `recentOptionsService` con hasta 5
  etiquetas por campo en AsyncStorage **con clave por tenant**. Aplica solo a familia/especie/nombreComun/sitio;
  se excluyen los pickers de escala (riesgo, prioridad, fitosanitario) donde el orden del catálogo ES la información.
- **Slices de 1 click preservados** (sin botón de confirmación).

> Pendiente de estos 7: **prueba en dispositivo**. `tsc --noEmit` limpio no valida persistencia; M2 y M3 piden
> verificación con Drizzle Studio (crear catálogo offline → renombrar → confirmar propagación al snapshot).

### Config/build + modo prueba
- ✅ **`eas.json`**: `android.buildType: apk` + `ORG_GRADLE_PROJECT_reactNativeArchitectures: arm64-v8a` en `preview`.
- ❌ **Mapbox 3D token — DESCARTADO, no es un hueco.** El `RNMAPBOX_MAPS_DOWNLOAD_TOKEN` del `.env` pertenece a
  la cuenta **`j4ime06`**, la misma del estilo en `mapStyles.ts:5`. El base es consistente; traer `johgg10` del
  source **rompería** el 3D. (Verificado decodificando el payload del token.)
- ✅ **Modo prueba** (`af3c170`) — **PORTADO** (2026-08-04, commit `a38bf69`). Columna `eventId` en `tb_arbol` y
  `tb_arbol_local` (`integer()` plano → afinidad INTEGER vía el mapper de `runtimeMigration`), persistida por
  `TenantTreeRepository` en sus 3 puntos de escritura, estampada al registrar desde `StorageService.getEventId()`
  y expuesta en `TreeLocation` para los dos orígenes de marcador. Gating en `useMapTreeEdit` (`sessionEventId` +
  `getTreeEventId`) y acción `disable`: borra el borrador local si no existe en el servidor, o deshabilitado
  lógico offline-first vía `disableServerTree`. Botón **Eliminar** en el detalle, solo con sesión de prueba activa.
  - **Contrato renumerado a `tenant_locations_v12`** (el source usaba v10). Fuerza full re-pull.
  - El índice id→eventId vive en una **ref** actualizada por efecto: `mapLocations` se define después de la
    llamada al hook y ponerlo en deps sería un TDZ.
  - "Eliminar" es **deshabilitado lógico**, no borrado físico, salvo borradores locales sin sincronizar.

---

## 🎯 Qué queda realmente (2026-08-07)

**El porte desde el source está CERRADO. No queda código pendiente de traer.** Todo lo que sigue es
despliegue, compilación y verificación:

**No es código (bloqueantes reales)**
1. 🔴 **Deploy del backend.** El `comentario` de `/tree/tenant-locations` sigue **sin commitear** en el repo api
   (working tree, junto a 21 archivos modificados) + 3 commits locales sin pushear. La móvil ya está en **v12**:
   si un dispositivo re-pulea antes del deploy graba `comentario = null` y **no vuelve a re-pulear** (la versión
   local queda registrada) → hueco silencioso y permanente. **Deployar ANTES de distribuir cualquier build.**
   (`eventId`, lo único nuevo de v12, sí está commiteado y pusheado en el api.)
2. **Rebuild nativo.** `expo-image-manipulator` es módulo nativo y `largeHeap` es flag del AndroidManifest
   (verificado ausente en `android/app/src/main/AndroidManifest.xml`, carpeta gitignoreada/CNG). Sin recompilar,
   H1/M8/C3 no se pueden probar. Para probar en local basta `npx expo prebuild -p android` + `expo run:android`;
   el APK de preview solo hace falta para campo contra producción.
3. **Prueba en dispositivo** de las dos últimas tandas (M1/M2/M3/M5/M6/M7 + recientes), del batch de fotos y de
   H6-visual. Nada de eso se ha ejecutado: `tsc` verde no valida persistencia.

> Gotcha de env recordado: `react-native-dotenv` inlinea `.env` **en tiempo de bundle** e ignora el `env` del
> `eas.json`. El APK de preview congela la URL; el dev-client la relee de Metro. Ver `project_local_build_env_injection`.
