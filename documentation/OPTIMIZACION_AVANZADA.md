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
| Arranque — `SeedService.ts` | `COUNT(*)` para saber si había algún árbol. | `SELECT 1 ... LIMIT 1`; mantiene la siembra cuando la tabla está vacía o no existe y su transacción/rollback. |
| Contexto — `SyncProvider.tsx` | Un objeto de contexto nuevo en cada render del proveedor. | `useMemo` conserva la referencia mientras no cambie el estado o las acciones expuestas. |
| Animaciones — `OptionSelectModal.tsx`, `TreeQueueBar.tsx` | Los bucles no se detenían explícitamente al desmontar o cambiar la cola. | Se detiene cada bucle en la limpieza del efecto. La advertencia de cola deja de animarse cuando el modo pipeline está oculto. |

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

**No eliminar ni mover `src/assets/bd/data_sqlite.sql` sin adaptar y probar la inicialización.**
`SeedService.ts` lo carga cuando falta la tabla o está vacía, y la inicialización puede necesitarlo
tras detectar esquemas antiguos. Tampoco se afirma que todos los componentes usen `React.memo`
ni que todos los filtros con índices tengan automáticamente complejidad O(log n).
