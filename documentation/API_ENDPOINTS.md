# Endpoints de la API

> Actualizado el 19 de octubre de 2026 contra `src/config/apiConfig.ts`.

Todos los endpoints del backend se definen en `src/config/apiConfig.ts` (`API_CONFIG`). No se
escriben URLs en otros archivos.

```typescript
import { API_CONFIG } from '@config/apiConfig';

const url = API_CONFIG.TREE.PHOTO_LIST(treeId);
```

## URL base

`API_CONFIG.BASE_URL` se calcula a partir de `BASE_URL` (`@env`) con `resolveBaseUrl`:

- Quita la barra final.
- En desarrollo, si apunta a `localhost`/`127.0.0.1`:
  - Android: la conserva (funciona con `adb reverse`, ver `npm run android:dev`).
  - iOS/otros: la reemplaza por la IP del host de Metro.

`react-native-dotenv` inlinea `.env` al empaquetar: un APK conserva la URL con la que se generó.

## Módulos

| Módulo | Claves |
|---|---|
| `AUTH` | `LOGIN`, `VERIFY`, `USER(id)`, `ACTIVATE_TENANT`, `MY_TENANTS`, `SET_PRIMARY_TENANT(tenantId)`, `PUBLIC_TOKEN` |
| `METADATA` | `FEATURES`, `CATEGORIES`, `CATEGORY_TYPES`, `CATEGORY_TYPES_BY_CAT(id)` |
| `TAXONOMY` | `FAMILY`, `FAMILY_REGISTER`, `SPECIE`, `SPECIE_REGISTER`, `SPECIE_BY_FAMILY(id)`, `PSEUDONYM`, `PSEUDONYM_REGISTER`, `PSEUDONYM_REGISTER_BATCH` |
| `GEO` | `SITE`, `COUNTRIES`, `CANTONS_WITH_TENANTS`, `CANTON_BOUNDARY(slug)`, `SITE_REGISTER_GEO`, `SITE_REGISTER`, `SITE_UPDATE(id)` |
| `TENANT` | `BOUNDARY(slug)` |
| `TREE` | `REGISTER_COMPLETE` (alta unificada), `UPDATE(id)`, `DISABLE(id)`, `ENABLE(id)`, `IS_VALID(id)`, `PREVIEW_GOOGLE_CODE`, `MY_COUNT`, `TENANT_LOCATIONS` (sync de árboles), `FEATURE_GET(id)`, `FEATURE_CREATE(treeId)`, `FEATURE_UPDATE(treeId)`, `INCONVENIENCE_UPDATE(treeId)`, `PHOTO_UPLOAD(treeId)`, `PHOTO_LIST(treeId)`, `PHOTO_DELETE(photoId)`, `PHOTO_SET_PRINCIPAL(photoId)`, `RESOLVE(identifier)` (público: código, plus code o UUID → `{found, tree}`; el 409 también trae `found`), `REGISTER` y `LOCATIONS` (legado) |
| `CITIZEN_REPORTS` | `PROBLEM_CATALOG` y `CREATE` (públicos), `MY_ASSIGNED`, `DETAIL(id)`, `STATUS(id)` (sesión), `LIST`, `ASSIGN(id)`, `DISCARD(id)` (admin). Ver `REPORTES_CIUDADANOS.md` |
| `USER_TENANTS` | `LIST_BY_TENANT(tenantId)` (admin: usuarios asignables del tenant) |
| `REPORTS` | `DATA` (`/public-reports/data`, público; la lista de árboles ya no lo usa) |
| `PUBLIC_EVENTS` | `FEEDBACK` |
| `CATALOGS` | `ZONE_TYPES`, `SITE_TYPES` |
| `SYNC` | `MANIFEST`, `PUSH_TOKEN`, `SITE_TENANTS`, `SITE_SECTIONS` |

Los recursos de catálogo del sync (`/family`, `/specie`, `/pseudonym`, `/site`, `/category`,
`/category-type`, `/tree/tenant-locations`) aceptan `?since=<fecha>` para traer solo cambios.

`TREE.LOCATIONS` (`/feature/locations`) es un endpoint web/legado: el móvil no debe usarlo para el
mapa ni la preparación offline.

## Agregar un endpoint

1. Ubicar el módulo (o crear uno nuevo) en `apiConfig.ts`.
2. Construir la ruta con `API_BASE_URL`; si lleva parámetros, usar una función flecha
   (`encodeURIComponent` para slugs).
3. Llamarlo con `apiFetch` (`src/utils/apiUtils.ts`) para heredar el manejo de `ApiError`
   (`getAuthHeaders()` con sesión, `PUBLIC_JSON_HEADERS` para endpoints públicos).
4. Subidas de archivos (multipart con `{ uri, name, type }`): **`postMultipart`**
   (`src/utils/multipartUpload.ts`, XMLHttpRequest) y nunca `fetch`, que en Expo es `expo/fetch` y
   rechaza esos archivos (`Unsupported FormDataPart implementation`). Sin `Content-Type` manual.
