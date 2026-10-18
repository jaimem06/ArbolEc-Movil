# Guía rápida — Lista de Árboles

> Actualizado el 18 de octubre de 2026. Detalle técnico en [TREE_LIST_IMPLEMENTATION.md](./TREE_LIST_IMPLEMENTATION.md).

## Dónde está

`src/modules/drawer/presentation/screens/TreeList/`. Menú lateral → "Lista de Árboles" (ruta `TreeList`).

## Qué hace

- Lista el inventario del tenant activo desde SQLite (sincronizados + registros locales pendientes),
  sin conexión. Los datos llegan al preparar el tenant para campo.
- Búsqueda por código, especie, nombre común, familia o sitio.
- Atajos: Pendientes, Sincronizados, Verificados, En revisión, Riesgo alto, Muertos.
- Filtros avanzados (origen, estado, condición, riesgo, madurez, familia, sitio, parroquia) con
  vista previa del número de resultados.
- Orden: recientes, antiguos, código, especie, mayor DAP, mayor altura.
- Tarjetas con foto, estado, medidas, sanidad y riesgo; detalle completo al expandir; edición.

## Si no aparecen datos

1. Verifica que haya un tenant activo y que se haya ejecutado "Preparar tenant para campo".
2. Revisa las tablas con Drizzle Studio (en desarrollo `App.tsx` monta `useDrizzleStudio`).
3. Un error de SQLite muestra "Reintentar"; no hay respaldo en el servidor.

## Cambios frecuentes

- Tamaño de página: `PAGE_SIZE` en `TreeListScreen.tsx`.
- Nuevo filtro: añadirlo a `TreeFilters`, a `buildSyncedConditions` y `buildLocalConditions`
  (`treeListService.ts`), a `describeActiveFilters` (`treeListUi.ts`) y al `FilterModal`.
- Nuevo atajo: añadirlo a `QUICK_FILTERS` en `treeListUi.ts`.
- Nueva medida: añadir su meta a `META`, leerla en `hydrateSynced`/`hydrateLocal` y mostrarla en
  `TreeCard` (`DETAIL_SECTIONS`).
