# Mapa: Implementación y Funcionamiento

Este documento resume lo implementado en el módulo de mapa y explica cómo funciona cada parte (online/offline), incluyendo la descarga de mapas, la visualización de límites de Loja y la integración entre pantallas/componentes.

## 1. Objetivo General

Se consolidó una arquitectura de mapa con estas metas:

1. Mantener visualización en estilo satelital.
2. Soportar uso offline con descarga de pack del área de Loja.
3. Unificar límites/centro/bounds del GeoJSON para evitar lógica duplicada.
4. Mostrar límites y etiquetas de parroquias en el mapa principal y en el modal de ubicación.
5. Dejar el código listo para producción (sin paneles ni logs de depuración).

---

## 2. Arquitectura de Archivos (Mapa)

### Configuración geográfica unificada
- **Archivo:** `src/utils/lojaGeoConfig.ts`
- **Responsabilidad:** ser la fuente única de verdad para:
  - `LOJA_GEOJSON` (geojson local de Loja)
  - `getGeoJsonBounds()` (bounds para descarga offline)
  - `getGeoJsonCenter()` (centro inicial del mapa)
  - `LOJA_BOUNDARY_LAYER_STYLES` (estilos fill/line/label para límites)

### Servicio de mapa offline
- **Archivo:** `src/utils/offlineMapService.ts`
- **Responsabilidad:** crear, validar y eliminar packs offline de Mapbox.
- **Exporta:**
  - `OFFLINE_MAP_CONFIG`
    - `STYLE_URL`
    - `MIN_ZOOM`
    - `MAX_ZOOM`
    - `VERSION`
  - `OfflineMapService.downloadMap(...)`
  - `OfflineMapService.checkPackExists(...)`
  - `OfflineMapService.deletePack(...)`

### Render principal del mapa
- **Archivo:** `src/components/MapComponent/MapComponent.tsx`
- **Responsabilidad:**
  - Renderizar MapView + cámara
  - Cargar y mostrar árboles
  - Mostrar ubicación del usuario
  - Mostrar límites/etiquetas de Loja
  - Aplicar control de zoom para consistencia offline

### Pantalla de mapa principal
- **Archivo:** `src/modules/map/presentation/screens/MapScreen.tsx`
- **Responsabilidad:**
  - Orquestar estilo de mapa y preset de iluminación
  - Detectar conectividad
  - Verificar existencia de pack offline
  - Forzar estilo offline cuando no hay internet y existe pack
  - Restaurar estilo preferido al reconectar

### Modal de selección de ubicación
- **Archivo:** `src/modules/drawer/presentation/screens/RegisterTree/components/MapModal.tsx`
- **Responsabilidad:**
  - Permitir seleccionar coordenadas de forma precisa
  - Mostrar límites + etiquetas de Loja en el modal
  - Usar configuración unificada de estilo/zoom

### Paso de registro con mini mapa
- **Archivo:** `src/modules/drawer/presentation/screens/RegisterTree/steps/1_StepLocation/StepLocation.tsx`
- **Responsabilidad:**
  - Gestionar la descarga del mapa offline
  - Mostrar estado y progreso de descarga
  - Mostrar mini mapa de vista previa para la ubicación seleccionada

### Utilidad de georreferencia por parroquia
- **Archivo:** `src/utils/geoUtils.ts`
- **Responsabilidad:** determinar parroquia por coordenadas usando `LOJA_GEOJSON` unificado.

---

## 3. Cómo Funciona Cada Parte

## 3.1 Configuración geográfica (`lojaGeoConfig.ts`)

### `LOJA_GEOJSON`
Carga el GeoJSON local (`src/assets/geo/loja.geojson`) y lo expone para que toda la app use el mismo dataset.

### `getGeoJsonBounds(geojson, padding)`
Calcula los extremos geográficos (noreste/suroeste) recorriendo todos los polígonos y multipolígonos.

- Se usa para definir el área exacta de descarga offline.
- Incluye `padding` para asegurar cobertura de bordes.

### `getGeoJsonCenter(geojson)`
Calcula el centro del área para inicializar cámara/mapa de forma consistente.

### `LOJA_BOUNDARY_LAYER_STYLES`
Define estilos visuales de capas de límites:
- `fill`: relleno suave del polígono
- `line`: borde del límite
- `label`: nombre de parroquia (propiedad `NOMBRE`)

Con esto, tanto `MapComponent` como `MapModal` comparten exactamente la misma visualización base de límites.

---

## 3.2 Descarga offline (`offlineMapService.ts`)

### `OFFLINE_MAP_CONFIG`
Centraliza parámetros clave para evitar inconsistencias entre pantallas:
- `STYLE_URL`: estilo satelital usado en descarga y render
- `MIN_ZOOM` / `MAX_ZOOM`: rango permitido para visualización en mapa
- `OFFLINE_MIN_ZOOM` / `OFFLINE_MAX_ZOOM`: rango descargado en el pack offline
- `VERSION`: control de versión de configuración

Nota: para trabajo de campo donde se deben identificar árboles desde vista satelital, el perfil por defecto descarga hasta `OFFLINE_MAX_ZOOM = 22`. No se recomienda bajar este valor como optimización principal porque sacrifica detalle visual; primero se debe reducir el área de descarga o separar la descarga por zona/sitio.

### `downloadMap(name, progressListener)`
Flujo:
1. Obtiene bounds desde `getGeoJsonBounds(LOJA_GEOJSON)`.
2. Construye opciones del pack (estilo, bounds, zoom).
3. Crea el pack con `MapboxGL.offlineManager.createPack`.
4. Reporta progreso (`percentage`) y estado (`status`) al caller.
5. Marca 100% al completar.

### `checkPackExists(name)`
Consulta packs locales y responde si el nombre existe.

### `deletePack(name)`
Elimina un pack descargado (útil para mantenimiento/re-descarga).

---

## 3.3 Componente de mapa reutilizable (`MapComponent.tsx`)

Funciones principales:

1. **Inicialización de cámara**
   - Usa `getGeoJsonCenter(LOJA_GEOJSON)` como punto inicial por defecto.
   - Permite `initialCenter` e `initialZoom` como override.

2. **Capa de límites de Loja**
   - Inserta `ShapeSource` con `LOJA_GEOJSON`.
   - Dibuja `FillLayer`, `LineLayer` y `SymbolLayer` con estilos unificados.

3. **Árboles y detalle**
   - Carga árboles (si `loadTrees` está habilitado).
   - Permite seleccionar árbol para abrir detalle (`TreeDetailBottomSheet`).

4. **Ubicación de usuario y seguimiento**
   - Recibe coordenadas de usuario y puede centrar/flyTo según props.

5. **Control de zoom**
   - Soporta `minZoomLevel` y `maxZoomLevel`.
   - En `onMapIdle`, si zoom supera el máximo permitido, reajusta cámara.

---

## 3.4 Pantalla principal del mapa (`MapScreen.tsx`)

Orquesta el comportamiento online/offline de estilo:

1. Inicializa con estilo de `OFFLINE_MAP_CONFIG.STYLE_URL`.
2. Revisa conectividad con `NetInfo`.
3. Verifica si existe pack (`OfflineMapService.checkPackExists`).
4. Si **no hay internet** y **sí hay pack**, fuerza estilo offline.
5. Al reconectar, restaura el estilo preferido del usuario.

Esto evita quedar en un estilo no disponible sin conexión.

---

## 3.5 Modal de selección (`MapModal.tsx`)

1. Usa estilo y zoom desde `OFFLINE_MAP_CONFIG`.
2. Muestra límites + nombres con `LOJA_GEOJSON` y estilos compartidos.
3. Actualiza centro seleccionado en `onMapIdle`.
4. Aplica tope de zoom de visualización; la descarga offline usa el rango definido para trabajo de campo.

Resultado: selección de punto más precisa y contextualizada por parroquias/límites.

---

## 3.6 Registro de árbol (paso ubicación) (`StepLocation.tsx`)

1. Verifica al montar si existe el pack `Loja_Offline`.
2. Permite descargar el mapa offline llamando `downloadMap(...)`.
3. Presenta progreso/estado de descarga.
4. Renderiza mini mapa con estilo/zoom alineados al config offline.

Esto deja al usuario preparado para trabajar en campo incluso con conectividad limitada.

---

## 4. Flujo End-to-End (Resumen)

1. Usuario entra a registro de árbol o pantalla de mapa.
2. App verifica disponibilidad de pack offline y conectividad.
3. Si aplica, descarga pack para toda el área definida por GeoJSON de Loja.
4. El mapa se renderiza con estilo satelital y límites/etiquetas unificadas.
5. En ausencia de red, `MapScreen` fuerza estilo offline si el pack existe.
6. Al volver la red, se restaura el estilo preferido.

---

## 5. Estado Actual (Producción)

- Se eliminó la instrumentación temporal de depuración (botones/paneles/logs dedicados a diagnóstico).
- Se mantuvo la funcionalidad final de operación offline y visualización de límites.
- La configuración está centralizada para facilitar mantenimiento y evitar drift entre pantallas.

---

## 6. Beneficios Técnicos Obtenidos

1. **Consistencia visual y funcional** entre mapa principal, modal y mini mapa.
2. **Menor duplicación** al centralizar geojson, estilos y cálculo de bounds/centro.
3. **Mayor robustez offline** con fallback controlado por conectividad + existencia de pack.
4. **Mantenibilidad**: cambios futuros en límites/estilos/zoom se hacen en un solo punto.

---

## 7. Recomendaciones de Mantenimiento

1. Si cambia el GeoJSON de Loja, actualizar el archivo fuente y validar etiquetas `NOMBRE`.
2. Si se ajusta cobertura/zoom offline/estilo, incrementar `OFFLINE_MAP_CONFIG.VERSION` para no reutilizar packs con otra calidad.
3. Mantener `MapComponent` como componente reutilizable sin lógica de negocio específica de pantalla.
4. Validar periódicamente el flujo offline real en dispositivo (descarga, sin internet, render, reconexión).
