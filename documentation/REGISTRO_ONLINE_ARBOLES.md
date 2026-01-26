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
| [secureStorage.ts](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/auth/data/secureStorage.ts) | Gestión del token de autenticación |
| [localTreeService.ts](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/drawer/presentation/screens/RegisterTree/data/localTreeService.ts) | Guardado local en SQLite (offline) |
| [types.ts](file:///c:/Users/D4v1D/Desktop/Pasantias/proyecto-arboles/src/modules/drawer/presentation/screens/RegisterTree/types.ts) | Definición de tipos del formulario |

## Endpoints del Backend

Base URL: `https://arbolec.unl.edu.ec/app2`

### 1. Obtención de Metadatos (Paralelo)

| Endpoint | Método | Propósito |
|----------|--------|-----------|
| `/meta-feature` | GET | Obtener definiciones de características (altitud, DAP, altura, etc.) |
| `/category-type` | GET | Obtener tipos de categorías para inconvenientes (fitosanitario, riesgos) |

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

Solo se ejecuta si el nombre común es nuevo (`nombreComunId` no existe).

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

**Endpoint:** `POST /feature/update-feature/{treeId}`

**Request Body:**
```json
{
  "altitud": { "id": 1, "value": "2112", "verified": null },
  "longX": { "id": 2, "value": "-79.2043185", "verified": null },
  "cap": { "id": 4, "value": "3", "verified": null },
  "dap": { "id": 5, "value": "5", "verified": null },
  "ht": { "id": 6, "value": "3", "verified": null },
  "hc": { "id": 7, "value": "5", "verified": null },
  "copaNS": { "id": 8, "value": "6", "verified": null },
  "copaEW": { "id": 9, "value": "9", "verified": null },
  "follaje": { "id": 10, "value": "5", "verified": null },
  "madurez": { "id": 11, "value": "Viejo", "verified": null },
  "floracion": { "id": 12, "value": "En floración", "verified": null },
  "fructificacion": { "id": 13, "value": "En fructificación", "verified": null },
  "fusteRectitud": { "id": 14, "value": "Muy inclinado", "verified": null },
  "espaciamiento": { "id": 15, "value": "Moderado", "verified": null }
}
```

**Mapeo de campos del formulario a claves de la API:**

| Campo Formulario | Clave API |
|------------------|-----------|
| `lat` | `latY` |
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
```

El token se obtiene del almacenamiento local usando `SecureStorage.getToken()`, que internamente usa AsyncStorage con la clave `'userToken'`.

## Flujo de Errores

```mermaid
flowchart TD
    A[Error en API] --> B{¿Qué tipo?}
    B -->|401/403| C[Token inválido - Relogin]
    B -->|400| D[Campos obligatorios faltantes]
    B -->|Network Error| E[Guardar localmente]
    E --> F[Sincronizar después]
```

### Manejo de Errores en el Código

1. **Sin token:** Se lanza error "Token de autenticación no encontrado"
2. **Error de API:** Se guarda localmente y se muestra alerta al usuario
3. **Sin conexión:** Se guarda directamente en SQLite local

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
   - `=== INICIO DE REGISTRO DE ÁRBOL ===`
   - `[API]` para llamadas HTTP
   - `Paso X:` para cada etapa del registro
   - `=== FIN DE REGISTRO DE ÁRBOL ===`

## Ejemplo de Registro Exitoso

```
LOG  === submitFullRegistration INICIO ===
LOG  Paso 0: Obteniendo metadatos...
LOG  MetaFeatures count: 15
LOG  CategoryTypes count: 94
LOG  Paso 1: Registrando sitio...
LOG  Site ID obtenido: 212
LOG  Paso 2: Registrando árbol...
LOG  Tree ID obtenido: 115d3fa6-3697-456b-8d0e-04e9bf2918d9
LOG  Paso 3: Skip - Nombre común ya existe
LOG  Paso 4 y 5: Registrando features e inconveniences...
LOG  === submitFullRegistration FIN - ÉXITO ===
LOG  Resultado del registro: Árbol 115d3fa6-... registrado exitosamente.
```

## Sincronización Offline

Los árboles guardados localmente (cuando no hay conexión) se almacenan en la tabla `tb_arbol_local` de SQLite. La sincronización futura debe:

1. Leer registros pendientes de `tb_arbol_local`
2. Llamar a `submitFullRegistration` para cada uno
3. Eliminar de la tabla local si el registro fue exitoso

---

*Documento generado: 2026-01-26*
