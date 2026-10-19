# Abre el plan en Microsoft Word (automatización COM), actualiza el índice y los campos, y guarda.
# Opcional: -PdfPath <ruta> exporta además un PDF para revisión visual.
# Uso: powershell -ExecutionPolicy Bypass -File actualizar_indice_word.ps1 [-PdfPath C:\ruta\plan.pdf]
param(
  [string]$Docx = (Join-Path $PSScriptRoot '..\Plan_Pruebas_Inventario_Colaborativo_OE2_ArbolEC_v0.1.docx'),
  [string]$PdfPath = ''
)

$path = (Resolve-Path $Docx).Path
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
  $doc = $word.Documents.Open($path)
  foreach ($toc in $doc.TablesOfContents) { $toc.Update() }
  [void]$doc.Fields.Update()
  # Segunda pasada: el índice ocupa páginas y desplaza los números de página.
  foreach ($toc in $doc.TablesOfContents) { $toc.Update() }
  $doc.Save()
  if ($PdfPath) {
    $doc.ExportAsFixedFormat($PdfPath, 17)  # 17 = wdExportFormatPDF
    Write-Output "PDF: $PdfPath"
  }
  Write-Output ("Páginas: " + $doc.ComputeStatistics(2))  # 2 = wdStatisticPages
  $doc.Close()
} finally {
  $word.Quit()
}
