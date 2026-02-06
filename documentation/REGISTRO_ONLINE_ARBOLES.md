# Registro Online de Árboles - Documentación Técnica

## Resumen

Este documento describe el flujo de registro de árboles en el servidor desde la aplicación móvil ArbolEC. El sistema utiliza un enfoque multi-paso que registra secuencialmente el sitio, el árbol, y sus características en diferentes endpoints del backend.

## Arquitectura del Flujo

```mermaid
flowchart TD
    A[Usuario completa formulario] --> B[handleRegister]
    B --> C{¿Hay conexión?}
    C -->|No| D[saveLocalTree - SQLite]
    C -->|Sí| E[submitFullRegistration]
    E --> F[Obtener Token]
    F --> G[Obtener Metadatos]
    G --> H[Paso 1: Registrar Sitio]
    H --> I[Paso 2: Registrar Árbol]
    I --> J{¿Nombre común nuevo?}
    J -->|Sí| K[Paso 3: Registrar Pseudónimo]
    J -->|No| L[Skip Paso 3]
    K --> M[Pasos 4-5: Features + Inconveniences]
    L --> M
    M --> N[✅ Registro Exitoso]
```

## Archivos Principales

| Archivo | Propósito |
|---------|-----------|
| [RegisterTreeScreen.tsx](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/drawer/presentation/screens/RegisterTree/RegisterTreeScreen.tsx) | Pantalla principal y coordinación del registro |
| [registerService.ts](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/drawer/presentation/screens/RegisterTree/data/registerService.ts) | Orquestador del flujo de registro con API |
| [selectService.ts](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/drawer/presentation/screens/RegisterTree/data/selectService.ts) | Obtención de datos para selectores (familias, especies, sitios, etc.) |
| [secureStorage.ts](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/auth/data/secureStorage.ts) | Gestión del token de autenticación |
| [localTreeService.ts](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/drawer/presentation/screens/RegisterTree/data/localTreeService.ts) | Guardado local en SQLite (offline) |
| [types.ts](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/drawer/presentation/screens/RegisterTree/types.ts) | Definición de tipos del formulario |

## Configuración de la API

### Base URL

La URL base se obtiene de las variables de entorno (`@env`):

```typescript
import { BASE_URL } from '@env';
// BASE_URL = "https://arbolec.unl.edu.ec/app2"
```

> **IMPORTANTE:** Todos los endpoints deben usar rutas cortas SIN prefijos de módulo (ej: `/site/...`, NO `/geo/site/...`). La `BASE_URL` ya incluye el prefijo de la API.

### Patrón de Construcción de URLs

```typescript
const fullUrl = `${BASE_URL}${endpoint}`;
// Ejemplo: https://arbolec.unl.edu.ec/app2/site/register-site
```

## Endpoints del Backend

Base URL: `https://arbolec.unl.edu.ec/app2`

### 1. Obtención de Metadatos (Paralelo)

| Endpoint | Método | Propósito |
|----------|--------|-----------|
| `/meta-feature` | GET | Obtener definiciones de características (altitud, DAP, altura, etc.) |
| `/category-type` | GET | Obtener tipos de categorías para inconvenientes (fitosanitario, riesgos) |

> **Nota:** Estos endpoints tienen manejo de errores que retorna arrays vacíos si fallan, permitiendo que el registro continúe.

### 2. Registro de Sitio

**Endpoint:** `POST /site/register-site`

**Request Body:**
```json
{
  "sitio": "Nombre del sitio",
  "seccion": "Sección del sitio",
  "tipoSitio": "Campus UNL | Parque | etc.",
  "idParroquia": 4,
  "acronimoSitio": "ABC.DEF.1"
}
```

**Response:**
```json
{
  "message": "Acción realizada",
  "action": {
    "typeAction": "creation",
    "message": "Registro creado exitosamente!",
    "id": 212
  }
}
```

> **Nota:** El `id` del sitio se extrae de `response.action.id`

### 3. Registro de Árbol

**Endpoint:** `POST /tree/register-tree`

**Request Body:**
```json
{
  "acronym": "ABC.DEF.1",
  "recorded": "Nombre del colector",
  "specieId": 131,
  "siteId": 212,
  "commit": "Comentarios opcionales",
  "photo": null,
  "treeVerified": false,
  "alive": true
}
```

**Response:**
```json
{
  "action": "created",
  "tree": "115d3fa6-3697-456b-8d0e-04e9bf2918d9"
}
```

> **Nota:** El `tree` es el UUID del árbol creado, usado para los siguientes pasos.

### 4. Registro de Pseudónimos (Opcional)

Solo se ejecuta si el nombre común es nuevo (`nombreComunId` no existe o es `undefined`).

**Endpoint:** `POST /pseudonym/register-pseudonym-batch`

**Request Body:**
```json
{
  "data": [
    {
      "nombreComun": "Nombre común",
      "nombreCientifico": "Nombre científico"
    }
  ]
}
```

### 5. Registro de Características (Features)

**Endpoint:** `POST /feature/register-feature`

Se ejecuta UNA llamada por cada característica con valor. Las características se registran en paralelo usando `Promise.all`.

**Request Body (por característica):**
```json
{
  "treeId": "115d3fa6-3697-456b-8d0e-04e9bf2918d9",
  "tipo": "medicion",
  "valor": "altitud",
  "medida": 2112,
  "unidad": "",
  "metaFeatureId": 1
}
```

**Mapeo de campos del formulario a claves de la API:**

| Campo Formulario | Clave API |
|------------------|-----------|
| `lat` | `lat` |
| `lng` | `longX` |
| `altitud` | `altitud` |
| `circunferencia` | `cap` |
| `diametro` | `dap` |
| `alturaTotal` | `ht` |
| `alturaComercial` | `hc` |
| `copaNS` | `copaNS` |
| `copaEO` | `copaEW` |
| `rectitud` | `fusteRectitud` |
| `espacioCrec` | `espaciamiento` |
| `follaje` | `follaje` |
| `madurez` | `madurez` |
| `floracion` | `floracion` |
| `fructificacion` | `fructificacion` |

### 6. Registro de Inconvenientes

**Endpoint:** `POST /inconvenience/update-inconvenience/{treeId}`

**Request Body:**
```json
{
  "calidadRaiz": { "categorytype": 1, "value": "1" },
  "calidadFuste": { "categorytype": 4, "value": "1" },
  "rsgoCaida": { "categorytype": 60, "value": "1" }
}
```

> **Nota:** Este endpoint está envuelto en un `try-catch` que captura errores silenciosamente para no bloquear el registro si el servicio falla.

**Mapeo de campos del formulario a claves de la API:**

| Campo Formulario | Clave API |
|------------------|-----------|
| `fitosanitario.raiz` | `calidadRaiz` |
| `fitosanitario.fuste` | `calidadFuste` |
| `fitosanitario.corteza` | `calidadCorteza` |
| `fitosanitario.ramas` | `calidadRamas` |
| `fitosanitario.hojas` | `calidadHojas` |
| `fitosanitario.cima` | `calidadCima` |
| `fitosanitario.copa` | `calidadCopa` |
| `riesgos.caida` | `rsgoCaida` |
| `riesgos.construcciones` | `rsgoAfeccionConstr` |
| `riesgos.circulacion` | `rsgoInterfCirculacion` |
| `riesgos.redesAereas` | `rsgoRedesElectricas` |
| `riesgos.danoRaices` | `rsgoInfraestructura` |
| `enfermedades` | `enfermOtra` |
| `plagas` | `plgOtras` |
| `problemasFisicos` | `probFisicosOtros` |
| `riesgos.otros` | `riesgoOtros` |
| `acciones` | `recomOtros` |

## Autenticación

Todas las llamadas a la API requieren un token JWT en el header:

```
Authorization: Bearer <token>
Content-Type: application/json
```

El token se obtiene del almacenamiento local usando `SecureStorage.getToken()`, que internamente usa AsyncStorage con la clave `'userToken'`.

## Flujo de Errores

```mermaid
flowchart TD
    A[Error en API] --> B{¿Qué tipo?}
    B -->|401/403| C[Token inválido - Relogin]
    B -->|400| D[Campos obligatorios faltantes]
    B -->|404| E[Endpoint incorrecto - Revisar rutas]
    B -->|502| F[Servidor no disponible]
    B -->|Network Error| G[Guardar localmente]
    G --> H[Sincronizar después]
```

### Manejo de Errores en el Código

1. **Sin token:** Se lanza error "Token de autenticación no encontrado"
2. **Error de API:** Se guarda localmente y se muestra alerta al usuario
3. **Sin conexión:** Se guarda directamente en SQLite local
4. **Metadatos opcionales fallan:** Se continúa con arrays vacíos (Features/Inconveniences no se registran pero el árbol sí)

## Campos Obligatorios del Formulario

Antes de enviar al servidor, se validan estos campos:

- Familia, Especie, Nombre común
- Colector
- Latitud, Longitud
- Parroquia, Tipo de sitio, Sitio
- Altura total, Circunferencia, Diámetro
- Altura comercial, Copa N-S, Copa E-O
- Follaje, Madurez, Floración, Fructificación
- Rectitud, Espacio de crecimiento

## Depuración

El servicio incluye logs extensivos en consola. Para ver el flujo completo:

1. Abre la consola de Metro/Expo
2. Busca logs que empiezan con:
   - `[API Request] Method: ... URL: ...` para cada llamada HTTP
   - `[API Error] Status: ... URL: ...` para errores con detalles
   - `[Server Registration] Success! Tree ID: ...` al finalizar exitosamente

## Ejemplo de Registro Exitoso

```
LOG  [API Request] Method: GET URL: https://arbolec.unl.edu.ec/app2/meta-feature
LOG  [API Request] Method: GET URL: https://arbolec.unl.edu.ec/app2/category-type
LOG  [API Request] Method: POST URL: https://arbolec.unl.edu.ec/app2/site/register-site
LOG  [API Request] Method: POST URL: https://arbolec.unl.edu.ec/app2/tree/register-tree
LOG  [API Request] Method: POST URL: https://arbolec.unl.edu.ec/app2/pseudonym/register-pseudonym-batch
LOG  [API Request] Method: POST URL: https://arbolec.unl.edu.ec/app2/inconvenience/update-inconvenience/ba32aa63-bd96-4b1a-bf73-77ad035dfcf2
LOG  [Server Registration] Success! Tree ID: ba32aa63-bd96-4b1a-bf73-77ad035dfcf2
```

## Sincronización Offline

Los árboles guardados localmente (cuando no hay conexión) se almacenan en la tabla `tb_arbol_local` de SQLite. La sincronización futura:

1. Lee registros pendientes de `tb_arbol_local` donde `isSynced = false`
2. Llama a `submitFullRegistration` para cada uno
3. Actualiza `isSynced = true` y guarda `serverId` si el registro fue exitoso
4. Si falla, mantiene el registro local para reintentar después

## Historial de Correcciones

### 2026-02-04: Corrección de Endpoints 404/502

**Problema:** Los endpoints usaban rutas largas con prefijos de módulo (`/geo/site/...`, `/trees/tree/...`, `/taxonomy/pseudonym/...`) que causaban errores 404/502.

**Solución:** Se revirtieron a rutas cortas consistentes con `selectService.ts`:
- `/geo/site/register-site` → `/site/register-site`
- `/trees/tree/register-tree` → `/tree/register-tree`
- `/taxonomy/pseudonym/register-pseudonym-batch` → `/pseudonym/register-pseudonym-batch`
- `/trees/feature` → `/meta-feature`
- `/trees/feature/register-feature` → `/feature/register-feature`
- `/trees/inconvenience/update-inconvenience/` → `/inconvenience/update-inconvenience/`

**Lección:** Siempre usar rutas cortas ya que `BASE_URL` incluye el prefijo de la API (`/app2`).

---

*Documento actualizado: 2026-02-04*
