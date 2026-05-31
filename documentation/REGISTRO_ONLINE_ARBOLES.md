# Registro Online de Árboles - Documentación Técnica

## Resumen

Este documento describe el flujo de registro de árboles en el servidor desde la aplicación móvil Árbol Ec. El sistema utiliza un enfoque multi-paso que registra secuencialmente el sitio, el árbol, y sus características en diferentes endpoints del backend.

## Arquitectura del Flujo

```mermaid
flowchart TD
    A[Usuario completa formulario] --> B[handleRegister]
    B --> C{¿Hay conexión?}
    C -->|No| D[saveLocalTree - SQLite]
    C -->|Sí| E[submitFullRegistration]
    E --> F[Obtener Token]
    E --> F1[Validar Admin (Parroquias)]
    F --> G[Obtener Metadatos]
    G --> H[Paso 1: Registrar Sitio]
    H --> I[Paso 2: Registrar Árbol (incluye treeVerified)]
    I --> J{¿Nombre común nuevo?}
    J -->|Sí| K[Paso 3: Registrar Pseudónimo]
    J -->|No| L[Skip Paso 3]
    K --> M[Paso 4: Registrar Features (Individual)]
    M --> N[Paso 5: Registrar Inconveniences (Batch)]
    N --> O[✅ Registro Exitoso]
```

## Archivos Principales

| Archivo | Propósito |
|---------|-----------|
| [RegisterTreeScreen.tsx](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/drawer/presentation/screens/RegisterTree/RegisterTreeScreen.tsx) | Pantalla principal y coordinación del registro |
| [registerService.ts](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/drawer/presentation/screens/RegisterTree/data/registerService.ts) | Orquestador del flujo de registro con API |
| [selectService.ts](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/drawer/presentation/screens/RegisterTree/data/selectService.ts) | Obtención de datos para selectores y gestión de parroquias |
| [secureStorage.ts](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/auth/data/secureStorage.ts) | Gestión del token de autenticación |
| [localTreeService.ts](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/drawer/presentation/screens/RegisterTree/data/localTreeService.ts) | Guardado local en SQLite (offline) y sincronización |
| [types.ts](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/drawer/presentation/screens/RegisterTree/types.ts) | Definición de tipos del formulario |

## Configuración de la API

### Base URL

La URL base se obtiene de las variables de entorno (`@env`):

```typescript
import { BASE_URL } from '@env';
// BASE_URL = "https://arbolec.unl.edu.ec/app2"
```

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

> **Nota:** Estos endpoints retornan arrays vacíos si fallan para permitir que el registro continúe parcialmente.

### 2. Registro de Sitio (y Parroquia)

**Endpoint:** `POST /site/register-site`

**Restricción de Parroquias:**
La creación de nuevas parroquias (`POST /parish`) está restringida exclusivamente a usuarios **Administradores**. Los usuarios normales solo pueden seleccionar parroquias existentes.

**Request Body (Sitio):**
```json
{
  "sitio": "Nombre del sitio",
  "seccion": "Sección del sitio",
  "tipoSitio": "Campus UNL | Parque | etc.",
  "idParroquia": 4,
  "acronimoSitio": "ABC.DEF.1"
}
```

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
  "treeVerified": true, 
  "alive": true
}
```

> **Campo `treeVerified`:** Se envía `true` o `false` directamente en este paso, basado en si el usuario seleccionó "Verificado" o "No verificado" (estadoRegistro). Se eliminó el uso de un endpoint separado para esto.

### 4. Registro de Pseudónimos (Opcional)

Solo se ejecuta si el nombre común es nuevo.

**Endpoint:** `POST /pseudonym/register-pseudonym-batch`

### 5. Registro de Características (Features)

**Endpoint:** `POST /feature/create-feature/:treeId`

**Lógica:**
- Se itera sobre cada característica con valor.
- Se hace una llamada individual por característica (Endpoint de creación, NO actualización).
- Formato: `{ id: id_mc, value: "valor" }`.

**Mapeo de campos:**
`lat`, `lng`, `altitud`, `cap` (circunferencia), `dap` (diámetro), `ht` (altura total), `hc` (altura comercial), `copaNS`, `copaEW`, `fusteRectitud`, `espaciamiento`, `follaje`, `madurez`, `floracion`, `fructificacion`.

### 6. Registro de Inconvenientes (Inconveniences)

**Endpoint:** `POST /inconvenience/update-inconvenience/:treeId`

La lógica de mapeo es compleja y maneja 3 tipos de datos:

**1. Enum Fields (Fitosanitario, Riesgos):**
- Se busca coincidencia exacta entre la `key` del campo y el valor seleccionado en `categoryTypes`.
- Ejemplo: `calidadRaiz="Regular"` -> `id_ctgT=...`

**2. Multi-Select Fields (Enfermedades, Plagas, Acciones, Ubicaciones):**
- **Filtrado por prefijo de Key:** Para evitar colisiones (ej: "Copa" existe como calidad y ubicación), se filtra por prefijo.
- Se separan los valores por comas (csv) y se busca `descripcion` + `keyPrefix`.

| Campo | Prefijo Key |
|-------|-------------|
| `enfermedades` | `enf` |
| `ubicEnfermedades` | `enfUbic` |
| `plagas` | `plg` |
| `ubicPlagas` | `plgUbic` |
| `problemasFisicos` | `prob` |
| `acciones` | `recom` |

**3. Free Text Fields (Otros):**
- IDs específicos (86-92) para valores que NO están en el catálogo.

**Request Body (Batch):**
```json
{
  "calidadRaiz_2": { "categorytype": 2, "value": "", "beforeValue": null },
  "enfUbicCopa_36": { "categorytype": 36, "value": "", "beforeValue": null },
  "enfermOtra": { "categorytype": 86, "value": "Texto libre...", "beforeValue": null }
}
```

## Sincronización Offline (`MyRecordsScreen`)

La lógica de sincronización local (`localTreeService.ts`) ahora refleja exactamente la lógica del registro online:
1. Almacena todos los campos, incluyendo multi-selects (`ubicEnfermedades`, `acciones`, etc.) en JSON local.
2. Al sincronizar, reconstruye el objeto `formData` completo, mapeando los campos JSON a las propiedades correctas.
3. Llama a `submitFullRegistration` para procesar el registro con las mismas reglas de negocio.

## Depuración y Logs

Para producción, se ha limpiado el código de logs verbose. Solo se mantiene un log estándar por petición HTTP:
`LOG [API Request] Method: POST URL: ...`

## Historial de Cambios Recientes (Feb 2026)

1.  **Parroquia:** Creación restringida a Administradores.
2.  **Tree Verify:** Integrado en el paso de creación del árbol (`treeVerified`), eliminando endpoint extra.
3.  **Features:** Uso correcto de `/create-feature` (individual) en lugar de `/update-feature` (batch).
4.  **Inconvenientes:**
    *   Corrección lógica multi-select con prefijos de keys (evita mapeos erróneos como "Copa" -> "Calidad Copa" en lugar de "Ubicación Copa").
    *   Soporte completo para texto libre y enums.
5.  **Sincronización:** Actualización de `localTreeService` para incluir campos faltantes (`ubicEnfermedades`, `plagas`, `acciones`) y usar tipos correctos.
6.  **Optimización:** Limpieza de código y logs para producción.
