# Centralización de Endpoints de API

Para mejorar la escalabilidad y mantenibilidad del proyecto, se han centralizado todos los endpoints de la API del backend en un único archivo de configuración.

## Archivo de Configuración

El archivo se encuentra en `src/config/apiConfig.ts`.

Este archivo exporta un objeto `API_CONFIG` que contiene todos los endpoints organizados por módulos.

### Estructura

```typescript
import { API_CONFIG } from '@config/apiConfig'; // O la ruta relativa correspondiente

// Ejemplo de uso
const loginUrl = API_CONFIG.AUTH.LOGIN;
const userUrl = API_CONFIG.AUTH.USER(123);
```

## Módulos Disponibles

### Authentication (AUTH)
- `LOGIN`: Endpoint para iniciar sesión.
- `VERIFY`: Endpoint para verificar el token.
- `USER(id)`: Función para obtener el endpoint de un usuario específico.

### Metadata & Catalogs (METADATA)
- `FEATURES`: Meta-características.
- `CATEGORIES`: Categorías.
- `CATEGORY_TYPES`: Tipos de categorías.
- `CATEGORY_TYPES_BY_CAT(id)`: Tipos de categorías por ID de categoría.

### Taxonomy (TAXONOMY)
- `FAMILY`: Familias.
- `FAMILY_REGISTER`: Registro de familias.
- `SPECIE`: Especies.
- `SPECIE_REGISTER`: Registro de especies.
- `SPECIE_BY_FAMILY(id)`: Especies filtradas por familia.
- `PSEUDONYM`: Pseudónimos (nombres comunes).
- `PSEUDONYM_REGISTER`: Registro de un pseudónimo.
- `PSEUDONYM_REGISTER_BATCH`: Registro masivo de pseudónimos.

### Geography (GEO)
- `PARISH`: Parroquias.
- `SITE`: Sitios.
- `SITE_REGISTER`: Registro de sitios.
- `SITE_UPDATE(id)`: Actualización de sitios (sección).

### Trees & Features (TREE)
- `REGISTER`: Registro de árboles (V1).
- `UPDATE(id)`: Actualización de árboles.
- `IS_VALID(id)`: Validación de códigos de árboles.
- `FEATURE_GET(id)`: Obtención de características de un árbol.
- `FEATURE_CREATE(treeId)`: Creación de características.
- `FEATURE_UPDATE(treeId)`: Actualización de características.
- `INCONVENIENCE_UPDATE(treeId)`: Actualización de inconvenientes.
- `LOCATIONS`: Obtención de ubicaciones de árboles.

### Public Reports (REPORTS)
- `DATA`: Datos para reportes públicos.

## Ventajas

1.  **Mantenibilidad**: Si la URL del backend cambia, solo se necesita actualizar un archivo.
2.  **Consistencia**: Se evita tener URLs hardcodeadas dispersas por todo el código.
3.  **Organización**: Los endpoints están agrupados lógicamente, lo que facilita encontrar y reutilizar las rutas.

## Cómo agregar nuevos endpoints

1.  Abra `src/config/apiConfig.ts`.
2.  Identifique el módulo correspondiente o cree uno nuevo si es necesario.
3.  Agregue la constante con la ruta completa (usando `BASE_URL`).
4.  Si la ruta requiere parámetros, use una función flecha.

Ejemplo:
```typescript
  // ...
  NEW_MODULE: {
    GET_ITEM: `${BASE_URL}/new-module/item`,
    GET_BY_ID: (id: string) => `${BASE_URL}/new-module/item/${id}`,
  },
  // ...
```
