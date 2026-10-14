# Mitigación de Vulnerabilidades de Seguridad

> Documento histórico. El estado actual y el procedimiento de instalación se describen en [Mejoras de seguridad de las dependencias](MEJORAS_SEGURIDAD_DEPENDENCIAS.md). Las instrucciones siguientes de eliminar el lockfile y esperar cero alertas altas están desactualizadas para la intervención documentada allí.

Este documento detalla las acciones tomadas para resolver las vulnerabilidades reportadas por `npm audit` y proporciona instrucciones para el mantenimiento continuo de la seguridad del proyecto sin comprometer la funcionalidad de la aplicación.

## Acciones Realizadas

1.  **Actualización de Drizzle ORM**: Se actualizó `drizzle-orm` de la versión `0.44.7` a `0.45.2`. Esta versión corrige vulnerabilidades de inyección SQL críticas sin introducir cambios que rompan la implementación actual del esquema.
2.  **Configuración de Overrides**: Se añadió una sección `"overrides"` en `package.json` para forzar versiones seguras de dependencias transitivas (como `ajv` y `esbuild`) que de otro modo requerirían actualizaciones "breaking" de Expo para ser resueltas.
3.  **Audit Fix Estándar**: El resto de las vulnerabilidades menores (`xmldom`, `brace-expansion`, etc.) se resuelven mediante el flujo de actualización estándar.

## Vulnerabilidades Ignoradas Intencionalmente

### El Caso de `uuid < 14.0.0`
Actualmente, `npm audit` reporta una vulnerabilidad moderada en la librería `uuid` requerida por el paquete `xcode`.
- **Por qué no se actualiza**: Esta dependencia está profundamente ligada a `@expo/config-plugins` y los plugins de configuración de Expo. Forzar su actualización rompería la integración del build de Expo.
- **Riesgo**: **Nulo para la aplicación final**. `xcode` es una herramienta que se utiliza exclusivamente en **tiempo de compilación** (build-time) en el entorno del desarrollador o en el CI. No se empaqueta en el código que corre en el dispositivo del usuario final y no procesa datos provenientes de atacantes externos. Es seguro ignorarla.

## Por qué NO usar `npm audit fix --force`
**ADVERTENCIA**: Nunca ejecutes `npm audit fix --force` en este proyecto.
Expo utiliza versiones específicas de sus dependencias para garantizar la estabilidad entre el código de React Native y el código nativo. El comando `--force` intentará instalar versiones "canary" (experimentales) de paquetes como `expo-dev-client`, lo cual causará errores de compilación y fallos inmediatos en la aplicación.

## Instrucciones para el Desarrollador

Si necesitas limpiar y refrescar el árbol de dependencias para asegurar que los parches se apliquen correctamente:

1.  **Limpiar archivos temporales**:
    ```bash
    rm -rf node_modules
    rm package-lock.json
    ```

2.  **Reinstalar dependencias**:
    ```bash
    npm install
    ```

3.  **Aplicar parches automáticos seguros**:
    ```bash
    npm audit fix
    ```

4.  **Verificar estado**:
    Ejecuta `npm audit`. Deberías ver 0 vulnerabilidades críticas/altas y solo la advertencia de `uuid` mencionada anteriormente.

---
*Este documento es parte de la estrategia de seguridad de ArbolEc-Movil.*
