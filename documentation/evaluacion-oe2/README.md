# Evaluación del OE2 en entorno simulado

Resultados de la evaluación de la calidad de los datos del inventario colaborativo (OE2 del TIC). El script ejecuta el código real de la app con la red, el reloj y el servidor simulados.

## Cómo reproducir

```bash
node scripts/evaluation/oe2-experiment.cjs      # unos 3,5 min; escribe resultados.json y arboles.csv aquí
node scripts/evaluation/grace-rejoin-check.cjs  # caso aislado: reunión tras más de 90 s sin el líder
```

Variables de entorno:

| Variable | Qué controla | Valor por defecto |
|---|---|---|
| `OE2_SEEDS` | Sesiones por configuración, en A y B | 20 |
| `OE2_SENS_SEEDS` | Sesiones por configuración, en la sensibilidad | 10 |
| `OE2_TREES` | Árboles por sesión | 6 |
| `OE2_OUT` | Carpeta de salida | Esta carpeta |

El resultado es determinista: la misma revisión y las mismas semillas dan los mismos valores.

## Qué se simula

- **Captura colaborativa.** `CollabManager` y `collabSession`, en modo un árbol a la vez. Cada integrante usa un teléfono simulado (`scripts/optimization/collab-harness.cjs`). Hay dos configuraciones:
  - C3: líder y dos colaboradores.
  - C2: líder y un colaborador con los dos roles.
- **Persistencia.** `saveLocalTree` guarda en SQLite (`node:sqlite`), con el esquema que crea la migración runtime.
- **Sincronización.** `syncLocalTree` envía a un servidor de ensayo con el contrato de `register-complete` y la idempotencia por `clientRequestId`. Lo provee `storage-harness.cjs`.
  - Se inyectan fallos: 20 % de errores 503 y 10 % de respuestas perdidas.
  - Cada envío tiene como máximo 5 intentos.
- **Condiciones.**
  - A: sin cortes.
  - B: un colaborador pierde la red 30 s.
  - Sensibilidad: cortes de 10, 60, 90, 120 y 180 s.
  - Ablación: servidor sin idempotencia.

## Hallazgo y corrección

**Defecto (commit 5b10da7).** Con cortes de 90 s o más, que es la gracia `WORKER_GRACE_MS`, la sesión del colaborador se cierra. Al volver a unirse, el `JOIN_ACK` sobrescribía su sección y se perdía lo que escribió sin red (`resetSession` borraba roles y candados, así que ningún campo se reconocía como propio). `grace-rejoin-check.cjs` lo reproduce. Valores de referencia con cortes de 90, 120 y 180 s: 119 de 120 árboles como borrador, 73 % de obligatorios en la base local y 0,83 % de trazabilidad.

**Corrección (`src/modules/collab/collabSession.ts`).** Al cerrarse la sesión sin red (gracia vencida o salida manual desconectado) se recuerda la sección propia, el árbol en curso (`roundId`) y, en Pipeline, la copia de la cola. Si el colaborador vuelve a unirse al mismo líder (misma ip:puerto), el `JOIN_ACK` se procesa como una reconexión: conserva lo escrito sin red (solo los campos con valor, para que un formulario nuevo no borre lo que el líder ya tenía), reenvía la sección completa y el líder sigue aceptando únicamente los campos del rol de ese colaborador. Si el líder ya pasó a otro árbol, lo pendiente se descarta con aviso, como antes. No cambian el bloqueo por rol, la idempotencia por `clientRequestId` ni `WORKER_GRACE_MS`. Prueba automatizada: `scripts/optimization/collab-grace-rejoin.test.cjs`.

**Resultados tras la corrección** (misma revisión del script, mismas semillas):

| Corte | Borradores | Obligatorios en base local | Obligatorios en servidor | Trazabilidad |
|---|---|---|---|---|
| 90 s | 119 → 0 de 120 | 73,25 % → 100 % | 0,83 % → 100 % | 0,83 % → 100 % |
| 120 s | 119 → 1 de 120 | 73 % → 99,98 % | 0,83 % → 99,17 % | 0,83 % → 99,17 % |
| 180 s | 119 → 66 de 120 | 73 % → 89,23 % | 0,83 % → 45 % | 0,83 % → 45 % |

Con 180 s el límite ya no es la app sino el procedimiento: el corte termina entre los 200 y 300 s del árbol y el líder guarda a más tardar 120 s después de que todos terminaron (`LEADER_WAIT_MS`), así que en cerca de la mitad de los árboles el colaborador vuelve cuando el árbol ya se guardó como borrador por tiempo agotado; lo que escribió sin red queda en su teléfono y la app le avisa que el líder pasó al siguiente árbol.
