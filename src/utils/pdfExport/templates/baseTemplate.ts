/**
 * Template base para generar PDFs
 * Estructura HTML reutilizable para diferentes tipos de reportes
 */
import { PDF_BASE_STYLES } from '../pdfStyles';
import { PdfExportConfig, PdfSection, PdfRow } from '../types';

const formatDate = (date: Date): string => {
  return date.toLocaleDateString('es-EC', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const renderRow = (row: PdfRow): string => {
  const valueClass = row.value ? '' : 'empty';
  const displayValue = row.value || 'No especificado';
  
  return `
    <div class="data-row">
      <span class="data-label">${row.label}</span>
      <span class="data-value ${valueClass}">${displayValue}</span>
    </div>
  `;
};

const renderSection = (section: PdfSection): string => {
  const rows = section.rows.map(renderRow).join('');
  
  return `
    <div class="pdf-section">
      <div class="section-header">
        <h2>${section.title}</h2>
      </div>
      <div class="section-content">
        <div class="data-grid">
          ${rows}
        </div>
      </div>
    </div>
  `;
};

const renderHeaderImages = (images?: string[]): string => {
  if (!images || images.length === 0) return '';
  
  const maxImages = Math.min(images.length, 4); // Máximo 4 imágenes
  const imagesToRender = images.slice(0, maxImages);
  
  const imagesHtml = imagesToRender
    .map(img => `<img src="${img}" alt="Foto del árbol" class="header-image" />`)
    .join('');
  
  return `
    <div class="header-images" data-count="${maxImages}">
      ${imagesHtml}
    </div>
  `;
};

export const generateBaseTemplate = (config: PdfExportConfig): string => {
  const date = config.generatedDate || new Date();
  const sections = config.sections.map(renderSection).join('');
  const headerImages = renderHeaderImages(config.images);
  
  return `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${config.title}</title>
      <style>${PDF_BASE_STYLES}</style>
    </head>
    <body>
      <div class="pdf-container">
        <div class="disclaimer-banner">
          DOCUMENTO NO OFICIAL - Solo para fines informativos
        </div>
        
        <div class="pdf-header">
          <div class="header-info">
            <h1>${config.title}</h1>
            ${config.subtitle ? `<div class="subtitle">${config.subtitle}</div>` : ''}
            ${config.registeredBy ? `<div class="registered-by">Registrado por: ${config.registeredBy}</div>` : ''}
            <div class="date">Generado: ${formatDate(date)}</div>
          </div>
          ${headerImages}
        </div>
        
        <div class="pdf-content">
          ${sections}
        </div>
        
        <div class="pdf-footer">
          <div class="logo-text">ArbolEC</div>
          <span class="separator">|</span>
          ${config.footer || 'Sistema de Registro de Árboles Urbanos - Ecuador'}
        </div>
      </div>
    </body>
    </html>
  `;
};
