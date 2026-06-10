# Mapa de Almacenamiento — ArbolEc Móvil (Offline-First)

> Documento de referencia del modelo de almacenamiento local de la app móvil.
> Pensado también como insumo para infografía: cada sección incluye datos
> concretos (tablas, claves, propósito y scope por tenant).

**Última actualización:** 2026-06-06
**Fuentes en código:**
- SQLite/Drizzle: [config.ts](../src/modules/database/config.ts), [src/db/schema/](../src/db/schema/)
- AsyncStorage: [storage.ts](../src/utils/storage.ts)
- Token: [secureStorage.ts](../src/modules/auth/data/secureStorage.ts)
- Mapas offline: [offlineMapService.ts](../src/utils/offlineMapService.ts)

---

## 1. Idea central (para titular de infografía)

> **No hay "varias bases de datos". Hay UNA base de datos relacional (SQLite)
> y 4 capas de almacenamiento que la rodean.** El modo offline-first es la
> coordinación de esas 5 piezas, no una sola.

---

## 2. Las 5 capas de almacenamiento

```
┌─────────────────────────────────────────────────────────────────┐
│                        APP ARBOLEC MÓVIL                          │
│                                                                   │
│   ┌──────────────────────────────────────────────────────────┐  │
│   │  1. SQLite  ·  arbolec.db  ·  (Drizzle ORM)               │  │
│   │     FUENTE DE VERDAD DE DOMINIO · 1 sola conexión         │  │
│   │     ┌────────────────┐  ┌────────────────┐               │  │
│   │     │ Espejo servidor│  │ Borradores      │               │  │
│   │     │ (catálogos +   │  │ locales (cola   │               │  │
│   │     │  árboles sync) │  │ de pendientes)  │               │  │
│   │     └────────────────┘  └────────────────┘               │  │
│   └──────────────────────────────────────────────────────────┘  │
│                                                                   │
│   ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│   │ 2.AsyncStorage│  │ 3.SecureStore│  │ 4. Mapbox Offline    │  │
│   │  prefs/flags  │  │  token (*)   │  │    Packs (tiles)     │  │
│   └──────────────┘  └──────────────┘  └──────────────────────┘  │
│                                                                   │
│   ┌──────────────────────────────────────────────────────────┐  │
│   │  5. Expo FileSystem  ·  fotos / media en disco            │  │
│   └──────────────────────────────────────────────────────────┘  │
│                                                                   │
│   - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -  │
│   RED / API REST  (opcional: solo login, activar tenant, sync)   │
└─────────────────────────────────────────────────────────────────┘

(*) SecureStorage hoy es un wrapper sobre AsyncStorage, NO usa
    almacenamiento seguro real (ver §6, deuda técnica).
```

| # | Capa | Tecnología | Qué guarda | ¿Crítico offline? |
|---|---|---|---|---|
| 1 | **SQLite** | `expo-sqlite` + Drizzle | Datos de dominio: catálogos, árboles, borradores | **Sí, núcleo** |
| 2 | **AsyncStorage** | `@react-native-async-storage` | Preferencias, flags, tenant seleccionado, metadata | Sí (selección/estado) |
| 3 | **SecureStorage** | wrapper → AsyncStorage | Token JWT de sesión | Sí (sesión) |
| 4 | **Mapbox Offline Packs** | `@rnmapbox/maps` | Tiles del mapa por tenant | Sí (mapa en campo) |
| 5 | **Expo FileSystem** | `expo-file-system` | Fotos/media de árboles | Sí (evidencia) |

---

## 3. Capa 1 — SQLite (`arbolec.db`)

- **Una sola base de datos, una sola conexión** (singleton `expoDb` / `db`),
  abierta en [config.ts:9-12](../src/modules/database/config.ts#L9-L12).
- Se inicializa copiando un asset semilla (`assets/arbolec.db`) si no existe o
  está corrupto, y se reabre tras la copia ([config.ts:354-388](../src/modules/database/config.ts#L354-L388)).
- `PRAGMA foreign_keys = ON` activo.
- Migraciones runtime idempotentes (`ALTER TABLE ... ADD COLUMN`, índices
  `IF NOT EXISTS`) que protegen instalaciones existentes.

Dentro de la única DB conviven **tres grupos lógicos de tablas**:

### 3.A — Espejo del servidor (lectura offline / datos que bajan en sync)

| Tabla | Dominio |
|---|---|
| `tb_familia` | Catálogo taxonómico — familias |
| `tb_especie` | Catálogo taxonómico — especies |
| `tb_pseudonimo` | Nombres comunes |
| `tb_categoria`, `tb_tipo_categoria` | Categorías / tipos |
| `tb_meta_caracteristica` | Definición de mediciones |
| `tb_provincia`, `tb_canton`, `tb_parroquia` | Geografía |
| `tb_tenant`, `tb_canton_tenant` | Tenants y su geografía |
| `tb_sitio`, `tb_tipo_sitio`, `tb_tipo_zona`, `tb_sitio_tenant`, `tb_sitio_seccion` | Sitios y secciones por tenant |
| `tb_usuario` | Usuarios |
| `tb_arbol` | Árboles ya sincronizados |
| `tb_caracteristica` | Mediciones de árboles sync |
| `tb_inconveniente` | Inconvenientes de árboles sync |
| `tb_tree_photos` | Índice de fotos por árbol (filename/url/order) |

### 3.B — Borradores locales (cola de pendientes — generados sin internet)

| Tabla | Rol | Campos clave |
|---|---|---|
| `tb_arbol_local` | Árbol registrado en campo | `syncStatus`, `sincronizado`, `remoteTreeId`, `tenantId` |
| `tb_sitio_local` | Sitio local asociado al borrador | `idArbol`, `acronimoSitio` |
| `tb_caracteristica_local` | Mediciones (JSON en `contenido`) | `idArbol`, `contenido` |
| `tb_inconveniente_local` | Inconvenientes (JSON en `contenido`) | `idArbol`, `contenido` |

> Estados de sync en `tb_arbol_local.syncStatus`: `pending_full` (todo pendiente),
> `pending_photos` (árbol ya en backend, faltan fotos), etc.
> **Estos registros son la "cola offline": no deben perderse en login, logout
> ni cambio de tenant.**

### 3.C — Snapshot de tenant y caches con scope

| Tabla | Rol |
|---|---|
| `tb_user_tenant_local` | Tenants asignados al usuario (center/bounds/boundary/mapVersion por tenant) |
| `tb_public_tree_location_cache` | Cache de ubicaciones públicas (QR), con `cacheScope` por tenant |

---

## 4. Capa 2 — AsyncStorage (clave-valor liviano)

Definido en [storage.ts:3-18](../src/utils/storage.ts#L3-L18). **Solo valores pequeños**,
nunca payloads grandes (regla: no guardar `boundary_geojson` completo aquí).

| Clave | Contenido |
|---|---|
| `userToken` | Token JWT (compartido con SecureStorage) |
| `userData` | Datos básicos del usuario |
| `offlineMap_lastDownloaded` | Versión del mapa offline descargado |
| `selectedTenantId` | Tenant seleccionado (id) |
| `selectedTenant` | Tenant seleccionado (objeto) |
| `selectedCountry`, `selectedCanton` | Selección geográfica de inicio |
| `selectedTenantFilter` | Filtro de tenant en listados |
| `tenantPreparationMeta` / `tenantPreparationMeta:<id>` | Metadata de preparación offline por tenant |
| `isPublicMode` | Flag de modo público (QR) |
| `eventId`, `eventStartDate`, `eventEndDate` | Datos del evento activo |

---

## 5. Capas 3, 4 y 5

### Capa 3 — SecureStorage (token de sesión)
- API: `getToken` / `setToken` / `removeToken` ([secureStorage.ts](../src/modules/auth/data/secureStorage.ts)).
- **⚠️ Implementación actual usa AsyncStorage, NO `expo-secure-store`.** El
  nombre sugiere almacenamiento cifrado, pero hoy el token vive en texto plano
  en AsyncStorage (misma clave `userToken`). Ver §6.

### Capa 4 — Mapbox Offline Packs (tiles del mapa)
- Store nativo propio de `@rnmapbox`, gestionado por `offlineManager`
  ([offlineMapService.ts:64-202](../src/utils/offlineMapService.ts#L64-L202)).
- Funciones: `getPacks`, `createPack`, `deletePack`.
- **Es independiente de SQLite**; un pack por tenant (bounds/center/zoom).
- Versión registrada en AsyncStorage (`offlineMap_lastDownloaded`).

### Capa 5 — Expo FileSystem (fotos/media)
- Las **imágenes en sí** viven como archivos en disco (URIs); SQLite y la API
  solo guardan **referencias** (`tb_tree_photos.filename/url`, `foto`,
  `syncedPhotoUris` en borradores).
- Subida diferida vía endpoints `/tree-photos/*` ([apiConfig.ts:112-114](../src/config/apiConfig.ts#L112-L114)).

---

## 6. Multi-tenancy: scope por tenant (regla de oro)

> **Ningún dato debe cruzarse entre tenants.**

- El JWT puede traer `tenantId` activo tras `/auth/activate-tenant`.
- La selección local vive en AsyncStorage (`selectedTenantId`, `selectedTenant`).
- Antes de sincronizar o registrar: **el tenant del JWT debe coincidir con el
  tenant seleccionado local.**
- `tb_arbol`, `tb_arbol_local`, `tb_user_tenant_local`, caches de mapa y de
  ubicaciones llevan `tenantId` / scope explícito.

---

## 7. Flujo offline-first (resumen para infografía)

```
CAMPO SIN INTERNET                          CON INTERNET
──────────────────                          ────────────
1. Leer catálogos    ← SQLite (espejo)      Sync baja catálogos/árboles
2. Ver mapa          ← Mapbox packs         Descarga pack del tenant
3. Registrar árbol   → SQLite (_local)      Push de cola → backend
4. Tomar fotos       → FileSystem           Sube /tree-photos
5. Estado/preferencia↔ AsyncStorage         Login / activar tenant
6. Token sesión      ← SecureStorage(*)     /auth/login
```

La red es **opcional**: solo se necesita para login inicial, activar tenant y
sincronizar (bajar catálogos / subir la cola de pendientes). Todo el trabajo de
campo ocurre contra las 5 capas locales.

---

## 8. Deuda técnica / riesgos a vigilar

1. **SecureStorage no es seguro:** el token va a AsyncStorage en texto plano.
   El CLAUDE.md lo describe como "preferido para tokens sensibles", pero la
   implementación real no cumple eso. Migrar a `expo-secure-store` si se quiere
   cumplir el contrato.
2. **Riesgo de cruce de tenant entre capas:** SQLite y AsyncStorage guardan
   selección/datos por separado; cualquier desincronización puede mezclar
   tenants. Validar siempre JWT vs. selección local.
3. **Pérdida de cola offline:** `tb_*_local` no deben borrarse en login/logout/
   cambio de tenant sin plan explícito.
4. **Payloads grandes:** no persistir `boundary_geojson` completo en
   AsyncStorage; resolver desde SQLite o endpoint dedicado.
```
