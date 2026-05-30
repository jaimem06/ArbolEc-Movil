---
description: Analiza cambios, muestra resumen y ejecuta el commit tras confirmación. Opcional: /commit fix en login
allowed-tools:
- Bash
- Bash(git status:*)
- Bash(git diff:*)
- Bash(git add:*)
- Bash(git commit:*)
---

Ejecuta en orden:

1. `git status` para ver archivos modificados y sin stagear
2. `git diff` para ver cambios unstaged
3. `git diff --staged` para ver cambios staged

Contexto adicional proporcionado por el usuario: "$ARGUMENTS"

- Si está vacío, determina el tipo y mensaje solo a partir de los cambios reales.
- Si contiene un tipo (`fix`, `refactor`, etc.), úsalo como tipo del commit.
- Si contiene descripción o contexto, incorpóralo al mensaje.
- Si contiene un ticket o referencia (ej: ARBOL-42), agrégalo al final del mensaje.

Con base en los cambios y el contexto:

- Revisa si hay archivos sensibles (.env, credenciales, binarios innecesarios) — si los encuentras, pregunta si desea incluirlos antes de continuar.
- Determina qué archivos deben incluirse en el commit.
- Elige o respeta el tipo: `feat:`, `fix:`, `refactor:`, `improvement:`, `chore:`, `docs:`, `test:`
- Redacta un mensaje claro, en español, que describa el QUÉ y el PORQUÉ si no es obvio.

Muestra al usuario el resumen con este formato y espera confirmación:

📦 Archivos: `archivo1.js`, `archivo2.js`
💬 Commit: `feat(auth): descripción del cambio`

¿Confirmas? (s/n)

Si el usuario confirma, ejecuta:

- `git add <archivos específicos>`
- `git commit -m "<mensaje>"`

Si el usuario cancela, no ejecutes nada.

Reglas:

- Nunca uses `git add -A` ni `git add .` — lista archivos específicos
- Sin texto adicional antes ni después del resumen ni tras ejecutar
