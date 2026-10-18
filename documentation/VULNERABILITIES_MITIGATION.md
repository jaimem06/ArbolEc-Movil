# Mitigación de Vulnerabilidades de Seguridad (histórico)

> **Documento reemplazado.** El estado vigente de dependencias, parches y procedimiento de instalación
> está en [MEJORAS_SEGURIDAD_DEPENDENCIAS.md](MEJORAS_SEGURIDAD_DEPENDENCIAS.md). Este archivo se
> conserva solo como registro de la primera intervención.
>
> **No seguir las instrucciones antiguas de borrar `package-lock.json` ni de ejecutar `npm audit fix`.**
> El lockfile fija las versiones a las que corresponden los parches de `patches/` (`braces`,
> `node-forge`, `@rnmapbox/maps`), y `postinstall` verifica sus hashes; regenerarlo puede romper la
> instalación o retirar parches. Para reinstalar usar `npm ci` y después `npm run test:security`.

## Acciones de la primera intervención

1. **Drizzle ORM**: actualización de `0.44.7` a `0.45.2`, que corrige vulnerabilidades de inyección SQL
   sin cambios incompatibles en el esquema.
2. **Overrides** en `package.json` para dependencias transitivas que de otro modo requerían
   actualizaciones incompatibles de Expo. Los overrides vigentes son los de `package.json`.

## `uuid` en herramientas de compilación

`npm audit` reportaba `uuid` como dependencia de `xcode` (vía `@expo/config-plugins`). Es una
herramienta de compilación que no se empaqueta en la app; su riesgo para el usuario final se
consideró nulo. Hoy `package.json` incluye un override de `uuid`; un override no garantiza por sí
solo que `npm audit` quede limpio.

## Nunca usar `npm audit fix --force`

Expo exige versiones concretas de sus dependencias nativas. `--force` (y `--legacy-peer-deps`)
puede instalar versiones incompatibles de módulos como Reanimated o `expo-dev-client` y romper la
compilación.
