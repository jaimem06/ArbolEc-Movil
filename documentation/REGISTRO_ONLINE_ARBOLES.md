# Registro online de árboles

> Actualizado el 18 de octubre de 2026. La versión anterior describía un registro en varias llamadas
> (`/site/register-site`, `/tree/register-tree`, `/feature/create-feature` por característica,
> `/inconvenience/update-inconvenience`) y enlaces `file:///` a otra máquina. Hoy el alta es una sola
> llamada a `POST /tree/register-complete`.

## Archivos

| Archivo (`src/modules/drawer/presentation/screens/RegisterTree/`) | Propósito |
|---|---|
| `RegisterTreeScreen.tsx` | Wizard y `handleRegister`: decide entre envío online y guardado local. |
| `data/registerService.ts` | `submitFullRegistration`, taxonomía, inconvenientes y fotos. |
| `data/localTreeService.ts` | Guardado local y envío diferido (`syncLocalTree`). |
| `data/duplicateCoordinateService.ts` | Bloqueo local de coordenada duplicada para árbol vivo. |
| `src/utils/treeCodeResolver.ts` | Código Plus Code propuesto (`ResolvedTreeCode`). |
| `src/utils/apiUtils.ts` | `apiFetch`, `ApiError` (usa el `userMessage` del backend). |

La URL base sale de `BASE_URL` (`@env`) a través de `API_CONFIG` (`src/config/apiConfig.ts`).
Las cabeceras llevan el JWT con el `tenantId` embebido (`POST /auth/activate-tenant`); el cuerpo no
envía el tenant.

## Flujo

```mermaid
flowchart TD
    A[handleRegister] --> B{¿Conexión?}
    B -->|No| L[saveLocalTree → pending_full]
    B -->|Sí| S[submitFullRegistration]
    S --> C1[GET /category-type]
    C1 --> C2[resolveServerTaxonomy: crear o encontrar familia/especie por nombre]
    C2 --> C3[buildInconveniencesBody]
    C3 --> C4[POST /tree/register-complete]
    C4 --> C5[Pseudónimo nuevo: POST /pseudonym/register-pseudonym-batch]
    C5 --> C6[POST /tree-photos/upload/:treeId con principalIndex]
    C6 -->|OK| OK[saveSyncedLocalTree → synced]
    C6 -->|Falla fotos| P[savePhotoUploadPendingTree → pending_photos]
    S -->|Error ambiguo| R[saveLocalTree con forcedTreeId = clientRequestId]
```

## `POST /tree/register-complete`

Campos principales del cuerpo:

- Ubicación y sitio: `lat`, `lng`, `altitud`, `sitio`, `acronimoSitio: 'GPS'`, `seccion: 'S1'`,
  `idTipoZona`, `idTipoSitio`, `referencia_ubicacion`.
- Taxonomía: `specieId` (resuelto en el servidor; nunca un id local negativo).
- Registro: `colector`, `comentario`, `vivo`, `prioridadAtencion`, `duracionRegistroSeg`,
  `arbolVerificado`, `estadoRegistro` (3 estados) y `observacionesRevision` (solo `en_revision`; el
  backend lo aplica solo a administradores).
- Medidas: `dap`, `ht`, `cap`, `hc`, `bifurcaciones`, `inclArbol`, `compInclArbol`, `copaNS`,
  `copaEW`, `follaje`, `madurez`, `floracion`, `fructificacion`, `fusteRectitud`, `espaciamiento`.
- `inconveniences`: objeto generado por `buildInconveniencesBody`.
- Código: `googleCode`, `googleCodeSuffix`, `codigoFinal`, `codigoTemporal`,
  `pendingLocalOccupiedSuffixes`, `modoCodigoPlusCode: true`.
- `clientRequestId`: el `id_a` del registro local; el backend deduplica reenvíos.

La respuesta debe traer `action` `created` o `success`. Los códigos del nivel raíz de la respuesta son
los definitivos y `codeConflictWarning` se muestra al usuario si existe. Un 409 (p. ej. coordenada
duplicada) llega con `userMessage` legible.

## Inconvenientes (`buildInconveniencesBody`)

1. **Enumerados** (fitosanitario y riesgos): coincidencia exacta entre la `key` del campo y el valor
   en `tb_tipo_categoria`.
2. **Multiselección**: valores separados por comas, buscados por `descripcion` y prefijo de `key`
   para evitar colisiones (p. ej. "Copa" como calidad y como ubicación):

   | Campo | Prefijo |
   |---|---|
   | `enfermedades` | `enf` |
   | `ubicEnfermedades` | `enfUbic` |
   | `plagas` | `plg` |
   | `ubicPlagas` | `plgUbic` |
   | `problemasFisicos` | `prob` |
   | `acciones` | `recom` |

3. **Texto libre** ("otros"): ids de categoría específicos para valores fuera del catálogo.

## Fotos

Entre `MIN_TREE_PHOTOS = 5` y `MAX_TREE_PHOTOS = 6`. Se procesan antes con
`photoProcessingService` (2048 px, JPEG 0.7). `registerTreePhotos` envía `principalIndex`;
`setPrincipalTreePhoto` (`PATCH /tree-photos/:photoId/principal`) y `reconcileTreePhotos` mantienen la
foto principal en ediciones.

## Edición de un árbol existente

No usa `register-complete`: `TreeApiService.updateTree` lee el árbol del servidor y envía solo los
campos modificados. Se ejecuta desde `syncLocalTree` para filas `pending_update`. Las correcciones
(`fromCorrection`) omiten los campos de verificación para conservar `en_revision`.
