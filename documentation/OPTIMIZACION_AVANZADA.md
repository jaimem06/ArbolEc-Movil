# Revisión general y optimizaciones

Fecha: 18 de octubre de 2026.

## Alcance

Se revisaron el arranque y la inicialización de SQLite, autenticación y selección de tenant,
mapas/dashboard, registro y edición local, catálogos, fotografías, exportación, colaboración P2P,
sincronización y tareas en segundo plano. La revisión fue estática, complementada con pruebas
automatizadas de los servicios modificados. No equivale a ejecutar todos los flujos en teléfonos.

Se conservaron las pantallas, reglas de negocio, formato de mensajes, cálculos de biomasa,
política de reintentos, claves de almacenamiento y contratos del backend. Esta intervención
no actualiza dependencias ni agrega índices o migraciones al esquema SQLite.

## Cambios aplicados

| Área / archivo | Situación anterior | Mejora |
| --- | --- | --- |
| P2P — `CollabManager.ts` | El coordinador serializaba cada mensaje en `sendMessage` y otra vez en `broadcast`. | Una serialización por envío, reutilizada para todos los destinatarios. Se conserva el delimitador `###EOM###` y la exclusión del remitente en los relays. |
| Versiones — `LocalVersionStore.ts` | Tres lecturas secuenciales de almacenamiento por consulta. Al migrar ambos contratos se escribía dos veces el mapa de versiones. | Una lectura `multiGet` para las tres claves; una escritura del mapa invalidado y un lote para los contratos que cambiaron. |
| Envíos — `SyncManager.ts` | Dos llamadas podían superar la comprobación de exclusión mientras esperaban la red y enviar los mismos pendientes. | Reserva del turno antes del primer `await`, compartida por sincronización automática y reintentos manuales, con liberación en `finally`. |
| Dashboard — `mapService.ts` | Varias pasadas y cuatro arreglos filtrados temporales para calcular los indicadores locales. | Una pasada para validar coordenadas, contar especies/estados y sumar biomasa. Conserva orden de suma, interpretación de booleanos y redondeo. |
| Contexto — `SyncProvider.tsx` | Un objeto de contexto nuevo en cada render del proveedor. | `useMemo` conserva la referencia mientras no cambie el estado o las acciones expuestas. |
| Animaciones — `OptionSelectModal.tsx`, `TreeQueueBar.tsx` | Los bucles no se detenían explícitamente al desmontar o cambiar la cola. | Se detiene cada bucle en la limpieza del efecto. La advertencia de cola deja de animarse cuando el modo pipeline está oculto. |
| Sync de árboles — `TenantTreeRepository.ts` (17-nov-2026) | `db.transaction(async …)` de Drizzle sobre expo-sqlite hace COMMIT al invocar la callback (driver síncrono): las miles de sentencias del pull corrían en autocommit (un fsync cada una) y bloqueaban el hilo JS durante toda la descarga. Además un `UPDATE` por árbol existente y chunks de 50. | `runInTransaction` con BEGIN IMMEDIATE/COMMIT reales: una transacción para la guardia FK + reconcile y una por chunk de 200 árboles (atómico con sus coordenadas e inconvenientes), cediendo el hilo a la UI entre chunks. Nuevos y existentes van en un solo upsert `ON CONFLICT(id_a)`. Prueba: `tenant-tree-photos.test.cjs`. |
| Conexión SQLite — `database/config.ts` | Journal DELETE y `synchronous` FULL por defecto. | `PRAGMA journal_mode = WAL` y `synchronous = NORMAL` en cada apertura: menos fsync por transacción y las lecturas del mapa/lista no esperan a las escrituras del sync. |
| Sync de árboles — `TenantTreeRepository.ts`, `LocalVersionStore.ts` (21-nov-2026) | El alcance del inventario (AsyncStorage) se leía dentro de la transacción de la fase 1: el hilo quedaba libre con BEGIN IMMEDIATE abierto y un guardado del usuario en ese instante fallaba con "cannot start a transaction within a transaction" o sus escrituras caían dentro de la transacción del sync. Contra un backend anterior a v14 (producción sigue en `main`, mayo 2026) cada arranque programaba otra descarga completa del tenant. | `getInventoryTenantIds` se lee antes de abrir la transacción (prueba: la bitácora de sentencias no muestra lecturas de almacenamiento entre BEGIN y COMMIT). La descarga completa por backend antiguo se programa una sola vez por versión del contrato (marca `@arbolec:sync_contract:trees_legacy`) y otra única vez cuando el backend empieza a enviar el campo. |
| Registro — `duplicateCoordinateService.ts` | El guard de punto ocupado traía todos los árboles vivos del tenant con JOIN + GROUP BY y comparaba la coordenada en JavaScript en cada toque de "Registrar". | Coordenadas por subconsulta escalar y filtro `BETWEEN ± 1e-6°` en SQL (`LIMIT 20`): solo llegan a JavaScript los candidatos del punto. |
| Inicio — `InicioScreen.tsx`, `mapService.ts`, `StatsDonutSection.tsx` | El `MapView` de Mapbox se montaba oculto en el acordeón colapsado (estilo 3D + todos los puntos) en el primer render; la consulta del dashboard hacía `GROUP BY` de 11 columnas con JOIN a `tb_caracteristica` (árbol temporal); animaciones de las donas de 1 s por el hilo JS. | El mapa se monta la primera vez que se abre el acordeón; coordenadas por subconsultas escalares sobre el índice (idArbol, meta, habilitado): la mitad de tiempo con 20 000 árboles en `node:sqlite` (196 → 96 ms); animaciones de 650 ms con escalonado corto. |

La invalidación de versiones se confirma **antes** de escribir los contratos: no se supone que
`multiSet` sea atómico en todas las plataformas. Si falla esa primera escritura, los contratos
permanecen pendientes y la migración puede reintentarse. No se añadió una caché en memoria
de versiones que pudiera quedar desactualizada al cambiar de tenant.

Las reducciones de operaciones anteriores se comprueban por código y pruebas con adaptadores.
No se midieron porcentajes de FPS, batería, memoria o tiempos de respuesta en dispositivos.
El cálculo del dashboard sigue siendo O(n), con menos recorridos y arreglos temporales.

## Validación reproducible

Desde la raíz del proyecto:

```powershell
npm run test:optimization
npm run test:security
npx tsc --noEmit
npx expo-doctor
```

- Optimización: **28 pruebas aprobadas**. Cubren envíos simultáneos, reintentos manuales,
  desconexión, errores de red/BD, contexto de tenant, migraciones completas/parciales y fallos
  al guardar versiones. Comprueban mensajes P2P completos, indicadores del dashboard con
  10.000 registros y el arranque/rollback sobre SQLite en memoria.
- Seguridad: **30 pruebas aprobadas** y verificación de los cinco archivos parcheados.
- TypeScript: sin errores.
- Expo Doctor: **21/21 comprobaciones aprobadas**.
- Empaquetado de producción de Metro/Hermes: **Android e iOS aprobados**,
  con 2.456 y 2.459 módulos respectivamente y 60 recursos. Se exportó a una carpeta temporal
  con un token ficticio de Mapbox; no se modificó `.env`.

Las pruebas nuevas viven en `scripts/optimization/`. Ejecutan los módulos TypeScript reales
con adaptadores nativos simulados; las de SQLite utilizan `node:sqlite` sobre `:memory:`.
Requieren Node con ese módulo disponible (el entorno validado usa Node 22.16.0, que emite
una advertencia de API experimental). No se abre ni modifica la base de datos del usuario.

Queda pendiente la validación física de registro/edición, reconexión, sesión P2P entre varios
teléfonos, cámara, GPS, Mapbox y exportación/compartición. El empaquetado comprueba que
Metro resuelve y transforma los módulos; no sustituye una compilación nativa ni esas pruebas.

## Correcciones a la guía anterior

El estado de seguridad se documenta en [Mejoras de seguridad](MEJORAS_SEGURIDAD_DEPENDENCIAS.md).
Un override de `uuid` no garantiza cero vulnerabilidades y borrar la caché o el lockfile no
soluciona los avisos restantes.

No se afirma que todos los componentes usen `React.memo` ni que todos los filtros con índices tengan
automáticamente complejidad O(log n).
