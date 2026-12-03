# Lista de Árboles (Inventario) — Implementación

> Rediseño del 18 de octubre de 2026: datos ampliados, búsqueda, atajos, filtros avanzados, orden y
> paginación en SQL. La primera versión consumía `GET /public-reports/data` desde un módulo
> `src/modules/tree-list/` que ya no existe.

## Resumen

Pantalla del Drawer "Lista de Árboles" (ruta `TreeList`). Lista **desde SQLite** los árboles del
tenant activo: sincronizados (espejo `tb_arbol`) y registros locales pendientes (`tb_arbol_local`).
Funciona sin conexión y permite abrir la edición de cada árbol.

## Archivos

```
src/modules/drawer/presentation/screens/TreeList/
├── TreeListScreen.tsx            # Estado, carga paginada, búsqueda con debounce, edición
├── components/
│   ├── TreeListToolbar.tsx       # Búsqueda, orden, filtros, atajos, chips activos y resumen
│   ├── TreeCard.tsx              # Tarjeta del árbol (memo) con detalle expandible
│   ├── FilterModal.tsx           # Filtros avanzados con vista previa del resultado
│   ├── SortModal.tsx             # Opciones de orden
│   └── treeListUi.ts             # Paleta, etiquetas de estado, formato, atajos y orden
└── data/
    ├── treeListService.ts        # fetchTreeData, countTrees, fetchTreeFilterOptions
    └── TreeApiService.ts         # Edición contra el servidor (lo usa el push)
```

## Datos (`treeListService.ts`)

### `fetchTreeData(page, limit, filters, sort)`

1. Sin tenant activo devuelve una lista vacía.
2. **Conteos** por origen con los mismos filtros (`counts: { total, synced, local }`).
3. **Página**: `UNION ALL` de dos selecciones mínimas (origen, id y claves de orden), con
   `ORDER BY … LIMIT … OFFSET` en SQLite. Las métricas de orden (DAP/altura) solo se calculan si se
   ordena por ellas. En un `UNION`, `ORDER BY` solo admite nombres de columna: los árboles sin medida
   llevan `-1` para quedar al final.
4. **Hidratación** solo de las filas de la página (≤ 25), en lote:
   - Sincronizados: `tb_arbol` + especie/familia/sitio/sección/parroquia, primer pseudónimo,
     `tb_caracteristica` (metas 2-18), `tb_inconveniente` + `tb_tipo_categoria`, foto descargada de
     `tb_arbol_detalle_local` o `tb_arbol.foto`.
   - Locales: `tb_arbol_local` + `tb_sitio_local`, JSON `contenido` de características e
     inconvenientes, foto principal local.

Antes se traían todas las filas de ambos orígenes y se recortaba en memoria en cada página.
Referencia medida en PC con 6.200 árboles (68k características, 50k inconvenientes): 37-71 ms por
página, incluida la búsqueda y el orden por DAP.

### Reglas de visibilidad

- Sincronizados: `CAST(tb_arbol.tenantId AS INTEGER) = <tenant activo>` y habilitados.
- Locales: `tenantId` del tenant activo y sin espejo en `tb_arbol` (`NOT EXISTS` por `remoteTreeId`).
  Si el espejo es del mismo tenant ya aparece como sincronizado; si es de otro, es una adopción
  cruzada. Una edición pendiente se muestra con los valores del espejo hasta que se envía.

### Campos derivados

| Campo | Sincronizados | Locales |
|---|---|---|
| `riskLevel` | Valor (`tb_tipo_categoria.enum`) de la key de nivel general (`nivelRiesgoGeneral` o sus alias); si no existe, el mayor de los `rsgo*` | `nivelRiesgoGeneral` del JSON; si falta, el mayor de los `rsgo*` |
| `diseaseCount` / `pestCount` / `physicalCount` | Inconvenientes con `idCategoria` 2 / 4 / 6 | Valores separados por comas de `enfermedades` / `plagas` / `problemasFisicos` ("Ninguno/a" no cuenta) |
| `registrationStatus` | `estadoRegistro`, con respaldo en `arbolVerificado` | Igual |
| `localId` | `null` | `idInterno`: es lo que abre el editor (antes se pasaba el UUID y el editor no abría el registro) |
| `biomass` | `biomasaCalculada` si `biomasaValida` | — |

### Filtros (`TreeFilters`)

`search` (código, especie, nombre común, familia, sitio; `LIKE` con comodines escapados), `source`,
`registrationStatus`, `alive`, `familia`, `sitio`, `section`, `parroquia`, `madurez`, `riesgo`.
`section` y `parroquia` no aplican a registros locales (no tienen esos datos).

`fetchTreeFilterOptions()` devuelve las familias, sitios, parroquias y madureces **presentes en el
inventario del tenant**. `countTrees(filters)` es el conteo sin filas que usa la vista previa.

### Orden (`TreeSort`)

`recent`, `oldest`, `code`, `species`, `dap`, `height`.

## Pantalla

- **Barra superior**: búsqueda con debounce de 300 ms, botón de orden y de filtros (con contador).
  Atajos rápidos: Pendientes, Sincronizados, Verificados, En revisión, Riesgo alto, Muertos. Los
  filtros del panel avanzado aparecen como chips que se quitan con un toque. Resumen: total,
  pendientes y orden actual.
- **Tarjeta**: foto o ícono con el color del estado, nombre común, especie, familia, estado
  (Verificado / Sin verificar / En revisión), código, sitio y parroquia. Siempre visibles: DAP,
  altura, copa media y madurez, más etiquetas de riesgo, enfermedades, plagas, daños físicos y
  "Muerto". Pie con estado de envío y fecha relativa. Al expandir: dendrometría, ubicación con
  coordenadas, registro y observaciones.
- **Filtros avanzados**: segmentos (origen, estado, condición), riesgo, madurez y selectores con
  búsqueda (familia, sitio, parroquia). El botón muestra "Ver N árboles" antes de aplicar.
- Carga inicial con tarjetas esqueleto, scroll infinito (25 por página), pull-to-refresh, botón
  "volver arriba" y aviso de fin de inventario. Se recarga al volver de editar (`refreshAt`) y al
  terminar una preparación del tenant.
- Edición: local → `RegisterTree` con `localTreeId = localId`; sincronizado → descarga/usa el detalle
  y `adoptRemoteTreeForEdit(..., { mode: 'edit' })`, con aviso modal "Preparando edición…".
  En modo prueba solo se editan árboles del usuario dentro del periodo de la sesión.

### Rendimiento de la lista

`TreeCard` memorizada, `renderItem`/`keyExtractor` estables, `initialNumToRender` 6,
`maxToRenderPerBatch` 8, `windowSize` 9, `removeClippedSubviews` en Android y miniaturas con
`expo-image` (caché en memoria y disco, `recyclingKey`). Las respuestas de una búsqueda anterior se
descartan si llegan tarde.

### Fotos y ficha al expandir (17-nov-2026)

- Toda foto remota se pinta con `components/RemotePhoto` (`expo-image`): spinner mientras baja,
  aviso "Foto no disponible · Toca para reintentar" si falla (sin conexión o foto borrada) y caída
  automática a la foto completa si la variante reducida no existe. Antes el `Image` básico dejaba el
  recuadro vacío.
- `utils/treePhotoUrl.ts` deriva las variantes que genera el backend junto a cada foto nueva
  (`_th` 200 px, `_mb` 640 px, `_md` 800 px; las legacy `arbolec/...` no tienen) y reemplaza el
  origen de la URL por el `BASE_URL` de la app (el backend la arma con su `API_BASE_URL`, que en
  desarrollo es `localhost`). Miniatura de la tarjeta = `_th`; galería al expandir = `_th`; visor
  (`PhotoViewerModal`) = `_md`. La foto de 1920 px solo la usa el gestor de fotos al editar.
- `TreeDataItem.photoUris` trae todas las fotos conocidas (ficha descargada en
  `tb_arbol_detalle_local` o `tb_arbol.foto` del espejo) y `TreeDataItem.detail` la ficha que el
  teléfono ya tiene: características por `key` de `tb_meta_caracteristica` e inconvenientes por tipo y
  categoría (`RegisterTree/utils/mirrorRecordFields.ts`, compartido con Mis Registros). "Ver
  detalles" muestra fenología, estado fitosanitario, sanidad, riesgos, acciones, eje verde y
  emplazamiento sin descargar nada; sin conexión se ve todo salvo las fotos que no estén en caché.

## Pruebas

`node --test scripts/optimization/tree-list.test.cjs` ejecuta el servicio real con Drizzle sobre
`node:sqlite` en memoria: tenant, duplicados, orden, paginación, búsqueda, filtros, campos derivados
y opciones de filtro.
`tree-photo-detail.test.cjs` cubre las variantes de URL, el origen de la API, los mapeos espejo →
ficha y los estados de `RemotePhoto`.

## Limitaciones

- La búsqueda distingue acentos (`LIKE` de SQLite solo ignora mayúsculas en ASCII).
- El orden por DAP/altura calcula la métrica en todas las filas filtradas; sigue siendo rápido, pero
  es la consulta más costosa.
