# Estrategia de Obtención de Datos "Local-First"

Este documento explica la metodología implementada para priorizar la carga de datos desde la base de datos local (SQLite) antes de consultar el servidor remoto (API).

## 1. Concepto General

El objetivo es mejorar la experiencia del usuario ofreciendo una interfaz rápida y funcional incluso sin conexión a internet. La lógica sigue este flujo:

1.  **Intento Local**: La aplicación consulta primero la base de datos SQLite interna.
2.  **Verificación**: Si la consulta local devuelve datos válidos, se usan inmediatamente y se detiene el proceso.
3.  **Fallback (Respaldo) a Servidor**: Si la base de datos local está vacía, no tiene los datos específicos, o falla, la aplicación procede a realizar una petición HTTP a la API del servidor.
4.  **Respaldo Final (Caché)**: En algunos componentes (como el Mapa), si la API también falla (ej. sin internet), se intenta cargar una última versión guardada en `AsyncStorage`.

## 2. Patrón de Implementación

Este patrón se implementa en la capa de **Servicios** (`src/utils/` o `src/modules/.../data/`).

### Estructura del Código

```typescript
export async function obtenerDatos() {
  try {
    // 1. Intentar obtener datos locales
    const datosLocales = await funcionParaLeerSQLite();

    // 2. Si existen datos, retornarlos y salir
    if (datosLocales && datosLocales.length > 0) {
      console.log('✔ Usando datos locales');
      return datosLocales;
    }

    console.log('⚠️ Datos locales no encontrados, consultando API...');

    // 3. Si no hay datos locales, consultar API
    const respuesta = await fetch('https://api.ejemplo.com/datos');
    const datosRemotos = await respuesta.json();

    return datosRemotos;

  } catch (error) {
    // Manejo de errores robusto
    console.error('Error:', error);
    return null;
  }
}
```

## 3. Ejemplos Reales en el Proyecto

### A. Servicio de Mapas (`src/utils/mapService.ts`)

En este archivo, la función `fetchTreeDetailById` orquesta la decisión:

1.  Llama a `fetchLocalTreeDetailById(id)`.
    *   Esta función ejecuta un `JOIN` complejo en SQLite para armar el objeto de detalle del árbol.
2.  Si `fetchLocalTreeDetailById` devuelve un objeto, se retorna inmediatamente.
3.  Si devuelve `null`, se procede a hacer el `fetch` a `${BASE_URL}/feature/${id}`.

**Código Clave:**

```typescript
export async function fetchTreeDetailById(id: string) {
  try {
    // 1. Intento Local
    console.log('✉︎ Fetching tree detail locally for:', id);
    const localDetail = await fetchLocalTreeDetailById(id);
    
    if (localDetail) {
      console.log('✔ Local tree detail found');
      return localDetail;
    }

    // 2. Fallback a API
    console.log('⚠️ Local detail not found, falling back to API');
    const response = await fetch(`${BASE_URL}/feature/${id}`);
    // ... procesamiento de respuesta API
```

### B. Componente de Mapa (`src/components/MapComponent/MapComponent.tsx`)

El componente de UI también participa en la estrategia para la carga inicial de puntos:

1.  Al montar (`useEffect`), llama a `fetchLocalTreeLocations()`.
2.  Si recibe una lista de árboles, actualiza el estado `setTrees(localTrees)` y termina la carga.
3.  Si la lista está vacía, verifica la conexión a internet (`NetInfo`).
4.  Si hay internet, llama a `fetchTrees()` (API).
5.  Si no hay internet o falla la API, intenta cargar desde `AsyncStorage`.

## 4. Beneficios

*   **Latencia Cero**: Los datos aparecen instantáneamente si ya están en el dispositivo.
*   **Resiliencia**: La app no se "rompe" si el servidor se cae o el usuario entra en un túnel sin señal.
*   **Ahorro de Datos**: Se reduce el consumo del plan de datos del usuario al evitar descargas redundantes.
