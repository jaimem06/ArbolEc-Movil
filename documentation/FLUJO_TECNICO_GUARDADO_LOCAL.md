# Flujo técnico: guardado de un árbol local

> Actualizado el 18 de octubre de 2026 contra `saveLocalTreeWithSyncStatus`
> (`src/modules/drawer/presentation/screens/RegisterTree/data/localTreeService.ts`).
> Estructura de tablas en [registro_local_arboles.md](./registro_local_arboles.md).

## Cuándo se guarda localmente

`RegisterTreeScreen` comprueba la red (`isConnected && isInternetReachable !== false`):

- **Sin conexión**: `saveLocalTree(form, código)` → `pending_full`.
- **Con conexión**: `submitFullRegistration`; si responde, `saveSyncedLocalTree` (`synced`) o
  `savePhotoUploadPendingTree` (`pending_photos`) si fallaron las fotos. Si el resultado es ambiguo
  (timeout, error de red), `saveLocalTree(..., { forcedTreeId: clientRequestId })` reutiliza la misma
  clave para que el reintento no duplique el árbol en el servidor.
- **Guardar borrador**: `saveLocalTree(form, código, { isDraft: true })` → `pending_draft`.
- **Modo Pipeline** (colaborativo): el maestro guarda cada árbol de la cola como completo o borrador.

## Pasos de `saveLocalTreeWithSyncStatus`

1. **Preparación (fuera de la transacción)**
   - Resuelve códigos (`resolveTreeCodes`).
   - Copia las fotos a almacenamiento persistente de la app (`persistLocalPhotoUris`; las URIs
     `content://` de la galería no sobreviven).
   - Lee `selectedTenantId` y el modo público. **Sin tenant activo lanza
     `MissingActiveTenantError`** y no guarda nada.
   - En modo prueba toma el `eventId` de la sesión.
   - Calcula `principalPhotoUri`.
2. **Transacción** (`getDb().transaction`), todo o nada:
   1. UUID del árbol: `forcedTreeId` o `generateUUID()`.
   2. `tb_sitio_local`: sitio con `idArbol = UUID`, `acronimoSitio = 'GPS'`, eje verde y emplazamiento.
   3. `tb_arbol_local`: fila principal. Si la especie es no confirmada (id negativo) se guarda
      `idEspecie = 0` con `especie_nombre` / `familia_nombre`, para que el envío la cree por nombre y
      nunca mande un id local.
   4. `tb_caracteristica_local`: una fila con `contenido = JSON.stringify(mapFormToFeatures(form))`.
   5. `tb_inconveniente_local`: una fila con `contenido = JSON.stringify(mapFormToInconveniences(form))`.
3. Devuelve `idInterno`.
4. `saveLocalTree` y variantes llaman después a `reorganizeLocalDrafts(googleCode, tenantId)` para
   reasignar sufijos de código entre registros locales de la misma celda Plus Code (un fallo aquí se
   registra y no deshace el guardado).

## Relación entre tablas

```mermaid
graph TD
    Arbol[tb_arbol_local.id_a] --> Sitio[tb_sitio_local.idArbol]
    Arbol --> Caracteristica[tb_caracteristica_local.idArbol · contenido JSON]
    Arbol --> Inconveniente[tb_inconveniente_local.idArbol · contenido JSON]
    Arbol -.->|idEspecie / especie_nombre| Especie[tb_especie]
```

Los nombres comunes nuevos no se guardan en estas tablas: se insertan en `tb_pseudonimo` con id
negativo al crearlos en el selector, y `nombre_comun` queda en `tb_arbol_local`.
