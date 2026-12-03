# Investigación: crash de Worklets al abrir editores de foto (Registrar Árbol)

> **Estado (actualizado 2026-10-18): RESUELTO por el camino 1 de este documento.** Los editores de
> recorte (`CropEditorModal`) y visor (`PhotoViewerModal`) en `src/components/photoEditing/` se
> reescribieron con `react-native-gesture-handler` (`Gesture.Pan/Pinch/Tap` con `.runOnJS(true)`) y
> **sin reanimated**; el editor de pin vive en
> `RegisterTree/components/PhotoMarkerEditorModal.tsx` y tampoco usa reanimated. Los modales se montan
> bajo demanda. Ver el registro en `PARIDAD_SOURCE_AUDIT.md` ("Fix crash Worklets"). Desde entonces el
> proyecto migró a Expo 57 / RN 0.86.3 / Reanimated 4.5.1 / Worklets 0.10.1, así que los datos de
> entorno de abajo son históricos. Regla vigente: no reintroducir reanimated en estos editores.
>
> El resto del documento conserva la investigación original.
>
> **Fecha última sesión de investigación:** 2026-07-14. **Rama:** `epic/app-migration`. **Dispositivo de prueba:** `R58R257M1SB` (Samsung SM-A715F / A71).

## Síntoma

Al navegar a **Registrar Árbol** y abrir un editor de foto (recorte / pin / visor), la app lanza:

```
ERROR  [Worklets] Tried to synchronously call a non-worklet function `addListener` on the UI thread.
WARN   [Worklets] Tried to modify key `value` of an object which has been already passed to a worklet.  (x14)
ERROR  [TypeError: cannot add a new property]
```

Del log (`.expo/dev/logs/start.log`): **no es al arrancar**, es en la **navegación/montaje** (ráfaga acotada de 14 warnings + 1 fatal). El stack del red-box menciona `valueUnpacker`.

## ⚠️ Hipótesis DESCARTADA (era mi "fix" anterior, commit `a09133a`)

Quitar `react-native-worklets-core` (dep huérfana) **NO arregló el crash**. El commit `a09133a` sigue siendo válido como higiene (worklets-core era huérfano de verdad; montar los modales bajo demanda es buena práctica), **pero no era la causa**. Verificado: el binario reconstruido crashea idéntico.

## Lo que se descartó con evidencia (NO repetir)

| Hipótesis | Cómo se verificó | Resultado |
|---|---|---|
| **Doble runtime nativo** (worklets-core) | `unzip -l app-debug.apk \| grep -i worklet` → solo `libreanimated.so` + `libworklets.so`. `strings libappmodules.so \| grep -i worklets-core` → **vacío** | Binario limpio, un solo runtime |
| **Versiones incompatibles** | `expo/bundledNativeModules.json` vs instalado: reanimated 4.3.1, worklets 0.8.3, screens 4.25.2, gesture-handler 2.31.2, keyboard-controller 1.21.6, RN 0.85.3 — **todas certificadas SDK 56** | Sin mismatch |
| **Babel doble transform** | `babel-preset-expo` auto-añade `react-native-worklets/plugin` **y** `babel.config.js` añade `react-native-reanimated/plugin` (re-exporta el mismo). Se transformó un worklet real con ambas configs → salida **byte-idéntica**, `__workletHash:1`. Babel deduplica | Inofensivo (quitar la línea manual es limpieza, no fix) |
| **JS duplicado** | `npm ls react-native-reanimated react-native-worklets` → todo **deduped**, una copia | Sin duplicado |
| **New Architecture off** | `android/gradle.properties`: `newArchEnabled=true`, `hermesEnabled=true` | Correcto (reanimated 4 lo requiere) |
| **Nativo stale** | `libappmodules.so` recompilado Jul-14 15:30 **sin** worklets-core; `libworklets.so`/`libreanimated.so` son Jun-24 pero misma versión (0.8.3/4.3.1) | Binario correcto; rebuild no cambiaría nada |
| **Nuestro código** | Leídos los 3 modales: `useSharedValue` usado de forma textbook-correcta, sin capturar objetos planos en worklets | Limpio |

## Mecanismo real (leído en la fuente de worklets)

- `react-native-worklets/lib/module/memory/valueUnpacker.native.js:44-52`: cuando un valor serializado es `category === 'RemoteFunction'` y se invoca **síncronamente en el UI thread**, lanza `"non-worklet function on the UI thread"`.
- `serializable.native.js`: un objeto se reconoce como shared value/shareable por `__serializableRef` (línea ~573) o `__synchronizableRef`. Si **no** los tiene, cae al camino genérico de objeto (`_createSerializable`), sus métodos (incl. `addListener`) se vuelven RemoteFunctions, y en DEV `freezeObjectInDev` congela el objeto → warnings "modify key `value`".
- Reanimated crea un **mapper** en `useAnimatedStyle`/`useDerivedValue` que llama `.addListener` sobre sus shared values de entrada. Si un shared value llegó **mis-serializado como objeto plano**, su `addListener` es RemoteFunction → **crash**.

**Conclusión:** un shared value de los modales llega al mapper serializado como objeto plano (le falta `__serializableRef`). **No es dev-only** — el APK release también crashearía. Es la misma clase de bug que golpea a Skia 3.17.1 / reanimated-carousel / Tamagui al pasar a Expo 55+/reanimated 4 (issues [reanimated#7154](https://github.com/software-mansion/react-native-reanimated/issues/7154), [carousel#900](https://github.com/dohooo/react-native-reanimated-carousel/issues/900)). **Por qué pasa en ESTA app y no en un Expo 56 stock: aún sin determinar** — requiere el stack JS real.

## Archivos candidatos (únicos con reanimated en `src/`)

- `src/components/photoEditing/CropEditorModal.tsx` (recorte 3:4)
- `src/components/photoEditing/PhotoMarkerEditorModal.tsx` (pin)
- `src/components/photoEditing/PhotoViewerModal.tsx` (visor zoom/pan)
- Montados bajo demanda (gating `{cond && <Modal .../>}`) desde:
  - `RegisterTree/RegisterTreeScreen.tsx` (commit a09133a).
  - `MyRecordsScreen.tsx` (2026-07-17): antes los montaba SIEMPRE (solo togglaba `visible`), lo que corría sus
    mappers durante el picker externo (`pickFromGallery` → Activity pausa/reanuda) y disparaba
    `Tried to synchronously call a non-worklet function 'removeListener' on the UI thread`. Gatearlos eliminó
    ESE crash de acceso a galería, pero **abrir el editor de recorte/pin real sigue crasheando** (mismo bug de fondo).
- InicioScreen NO usa reanimated (línea 48: `// Removed react-native-reanimated`).
- Nota: existe `RegisterTree/components/PhotoMarkerEditorModal.tsx` (distinto del de `@components/photoEditing/`)
  que NO usa reanimated (0 ocurrencias) — no es sospechoso.

## Cómo retomar (paso decisivo: STACK REAL)

El dispositivo se desconectó antes de capturar el stack JS completo (lo único que nombra archivo:línea exacto). Con el celular conectado por USB:

```bash
export ANDROID_HOME=$HOME/Library/Android/sdk; export PATH="$ANDROID_HOME/platform-tools:$PATH"
adb devices                                   # confirmar que aparece
# Metro corriendo (npx expo start --dev-client) en otra terminal
adb logcat -c
adb shell am force-stop ec.arbolec.app
adb shell monkey -p ec.arbolec.app -c android.intent.category.LAUNCHER 1
# capturar (macOS NO tiene `timeout`; usar & + kill, o gtimeout de coreutils):
adb logcat > /tmp/lc.txt & LCPID=$!;  # ...navegar a Registrar Árbol + abrir editor de foto...  luego: kill $LCPID
grep -nE "worklet|valueUnpacker|addListener|\.tsx|ReactNativeJS" /tmp/lc.txt
```

El stack dirá si el shared value roto sale de **nuestros modales** o de una **librería** (screens/keyboard-controller/gesture-handler) durante la transición.

## Dos caminos de solución

1. **Reescribir los 3 modales sin reanimated** → `PanResponder` + `Animated` de RN, siguiendo el patrón que el proyecto YA adoptó (commit `49d8407`, SliderInput/OptionSelectModal usan PanResponder). Elimina worklets del flujo de registro y esquiva la clase de bug por completo. Cambio mediano; preservar comportamiento probado en campo (source usaba reanimated 3). **Recomendado si el stack confirma que el origen son los modales.**
2. **Capturar el stack primero** para confirmar archivo:línea y decidir si es librería (entonces el fix es otro: pinnear/actualizar esa lib).

## Datos de entorno

- Expo 56.0.11 · RN 0.85.3 · React 19.2.3 · New Arch ON · Hermes ON.
- APK debug actual: `android/app/build/outputs/apk/debug/app-debug.apk` (Jul-14 15:30).
- `.cxx` cache = 212 MB con refs stale a worklets-core (orphan, no linkeado — el `.so` referido ya no existe). Un rebuild 100% limpio purgaría `android/app/.cxx` pero mi evidencia dice que el binario ya está limpio (baja probabilidad de que sea el fix).
- Metro local suele quedar en pid vivo escuchando en 8081.
