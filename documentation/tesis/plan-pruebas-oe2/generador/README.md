# Generador del plan de pruebas OE2

Genera `../Plan_Pruebas_Inventario_Colaborativo_OE2_ArbolEC_v0.1.docx`. No forma parte de la app ni de sus dependencias.

- `contenido_casos.cjs`: casos de prueba (S1–S6 y PRE-01).
- `generar_plan_pruebas_oe2.cjs`: secciones, anexos y armado del Word (librería `docx` v9).
- `actualizar_indice_word.ps1`: abre el documento en Word (COM), actualiza el índice y guarda; con `-PdfPath` exporta un PDF para revisión.

```powershell
npm install --prefix C:\temp\docxgen docx@9          # fuera del proyecto
$env:NODE_PATH = 'C:\temp\docxgen\node_modules'
node generar_plan_pruebas_oe2.cjs
powershell -ExecutionPolicy Bypass -File actualizar_indice_word.ps1
```

Regenerar sobrescribe el `.docx`: si ya se editó a mano en Word, editar el Word directamente o trasladar los cambios al generador.
