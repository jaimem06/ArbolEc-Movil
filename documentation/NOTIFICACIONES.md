# Presentación de notificaciones ArbolEC

## Icono

`assets/notification-icon.png` es la variante monocromática del emblema de ArbolEC para notificaciones Android: PNG de 96 × 96, blanco con transparencia y sin el texto del logo. Se preparó con la habilidad imagegen a partir del logo y se normalizó al formato nativo. El icono de inicio de la aplicación conserva el logo original.

El plugin `expo-notifications` usa esta variante y el color azul `#1E3B4F`. El sistema operativo controla la tarjeta y puede variar su apariencia según el teléfono y el tema. El icono pequeño de Android se muestra como una silueta, no como un logo a todo color. En iOS, el sistema utiliza el icono de la aplicación.

## Canales y contenido

Se conservan los identificadores `catalog-updates` y `citizen-reports`, sus niveles de importancia y la navegación al reporte. Se añaden nombres con ArbolEC, descripciones y color de luz verde. Los ajustes elegidos por el usuario en Android siguen siendo administrados por el sistema; no se recrean los canales para forzarlos.

En la configuración de canales Android se omite `sound` para utilizar el sonido del sistema. En esta versión nativa de Expo, indicar `sound: 'default'` en un canal intenta buscar un archivo personalizado llamado `default` y registra un error. Esto es distinto del mensaje push del backend, donde `sound: 'default'` es válido. No se añade ningún archivo de audio ni se eliminan canales existentes.

Los servicios del backend local usan títulos breves, el número del reporte y la prioridad en el cuerpo. Las actualizaciones presentan nombres legibles de los catálogos y especifican su canal Android. Los subtítulos contextualizan el aviso en iOS. No se envían imágenes remotas ni datos de contacto del ciudadano como parte de esta presentación.

Ejemplos:

- **Reporte n.º 42 asignado** — Prioridad alta. Abre el reporte para revisar el árbol.
- **Nuevo reporte ciudadano** — Árbol L-100: hay una incidencia pendiente de revisión.
- **Catálogo actualizado** — Especies: hay datos nuevos disponibles.

## Aplicar los cambios

El nuevo icono requiere compilar e instalar una nueva versión nativa; una recarga de JavaScript o una actualización OTA no incorpora recursos Android nuevos. En este proyecto está disponible `npm run build:preview` para generar la compilación mediante EAS. No se inició una compilación remota.

Los textos nuevos requieren ejecutar/desplegar el backend actualizado. Los avisos ya entregados conservan su contenido anterior. No se enviaron notificaciones a usuarios reales durante las pruebas.

## Validación

25 pruebas del móvil (icono, generación real de recursos por el plugin Expo, registro y navegación push), 4 del backend con adaptadores aislados y TypeScript sin errores. La comprobación del icono cubre los cinco tamaños de Android, píxeles blancos, márgenes transparentes y contenido no vacío. Falta comprobar una notificación real en una compilación instalada.

Referencia: [requisitos de iconos de Expo](https://docs.expo.dev/push-notifications/faq/).
