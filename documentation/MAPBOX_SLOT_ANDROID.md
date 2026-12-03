# Corrección de `slot` al cambiar el estilo del mapa en Android

## Problema

Con React Native 0.86.3 y `@rnmapbox/maps` 10.3.1, cambiar del mapa 3D/Standard al
estilo de calles quitaba la propiedad `slot="top"` de las capas compartidas del mapa.
Fabric entrega ese cambio como un `Dynamic` nulo. Los setters Android de Mapbox
llamaban directamente a `slot.asString()`, pero `DynamicFromObject.asString()` de
la versión instalada de React Native lanza `ClassCastException` para un valor nulo.

El error aparecía en `RNMBXFillLayerManager.setSlot`, y el mismo código estaba presente
en otros tipos de capas usados para límites, líneas, etiquetas y marcadores.

## Cambio

El parche existente `patches/@rnmapbox+maps+10.3.1.patch` ahora incluye:

```kotlin
layer.setSlot(if (slot.isNull) null else slot.asString())
```

Se aplica a los nueve managers que implementan este setter y a su plantilla de generación.
El receptor `RNMBXLayer.setSlot` ya acepta `String?`. Los valores válidos se conservan;
solo se evita convertir `null` a texto. Los tipos incorrectos siguen rechazándose.
Se conservan los cambios anteriores de compatibilidad incluidos en el mismo parche.

No se cambian los estilos disponibles, la cámara, el inventario, los límites, las mediciones
ni los criterios para usar `slot="top"` en estilos Standard/3D.

## Instalación y comprobación

`npm ci` aplica el parche mediante el `postinstall` existente. Para comprobar una instalación:

```powershell
npm run postinstall
npm run test:mapbox
npm test
```

`test:mapbox` necesita Java 17 y los JAR del compilador Kotlin en la caché de Gradle
(`GRADLE_USER_HOME` o `~/.gradle`). El entorno usado para esta comprobación tiene Kotlin 1.9.24.
El script compila los cuerpos reales de los diez setters —nueve managers y la plantilla—
junto con `Dynamic.kt` y `DynamicFromObject.kt` de React Native instalado. Usa una capa
simulada para comprobar el valor recibido, sin cargar Android ni el SDK gráfico de Mapbox.

La prueba reproduce el fallo de la conversión anterior, comprueba ocho transiciones por
setter (`null`, `top`, `null`, `null`, `middle`, `bottom`, `top`, `null`) y verifica el rechazo
de números, booleanos y objetos. Genera sus clases en una carpeta temporal y la elimina
al finalizar. No modifica la base de datos ni los módulos instalados durante la prueba.

Comprobaciones realizadas: prueba Kotlin aprobada; `postinstall` aplica los tres parches
del proyecto; `npm test` aprueba 30 pruebas de seguridad, 28 de optimización y TypeScript.
También se comprobó que el parche guardado corresponde a los archivos instalados.
No se generó ni instaló un APK como parte de esta corrección.

## Recompilación necesaria

**La corrección cambia Kotlin: hace falta generar e instalar otro APK/development build.**
Una recarga de Metro o una actualización OTA de JavaScript no modifica el binario instalado.
Según el flujo de desarrollo, usar `npm run android` con el SDK Android configurado, o
`npm run build:development` / `npm run build:preview` para generar el APK con EAS e instalarlo.

En el teléfono, verificar los cambios repetidos 3D → Calle → Satélite → 3D tanto en la
vista del dashboard como en el mapa completo, comprobando límites, árboles, etiquetas,
ubicación y mediciones. La prueba JVM no sustituye esa validación en un dispositivo.

## Referencias

- [Contrato de la propiedad opcional `slot` de FillLayer](https://rnmapbox.github.io/docs/components/FillLayer).
- [Propiedades opcionales bajo Fabric](https://github.com/rnmapbox/maps/wiki/FabricOptionalProp).
- [Orden de capas y slots de Mapbox](https://docs.mapbox.com/android/maps/guides/styles/work-with-layers/).
