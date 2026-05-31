/**
 * Sistema de exportación a PDF
 * 
 * Uso básico:
 * ```typescript
 * import { generateAndSharePdf, generateTreeReportHtml } from '@utils/pdfExport';
 * 
 * const html = await generateTreeReportHtml(treeForm);
 * await generateAndSharePdf(html, 'Exportar Registro');
 * ```
 * 
 * Para crear nuevos templates:
 * 1. Crear archivo en templates/
 * 2. Usar buildConfig similar a treeReportTemplate
 * 3. Exportar desde templates/index.ts
 */

// Servicio principal
export { 
  generatePdfFromHtml, 
  generatePdfFromConfig,
  sharePdf, 
  generateAndSharePdf,
  printPdf 
} from './pdfService';

// Templates
export { 
  generateBaseTemplate,
  generateTreeReportHtml, 
  buildTreeReportConfig 
} from './templates';

// Tipos
export type { 
  PdfSection, 
  PdfRow, 
  PdfExportConfig, 
  PdfGenerationResult,
  PdfTemplateFunction 
} from './types';

// Estilos (para personalización avanzada)
export { PDF_COLORS, PDF_BASE_STYLES } from './pdfStyles';

// Utilidades de imágenes
export { imageToBase64, imagesToBase64 } from './imageUtils';
