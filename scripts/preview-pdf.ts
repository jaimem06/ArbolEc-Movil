/**
 * Script para previsualizar el PDF en el navegador
 * 
 * Uso:
 * 1. Ejecutar: npx ts-node scripts/preview-pdf.ts
 * 2. Abrir el archivo generado: preview-pdf.html en el navegador
 * 
 * O simplemente abrir preview-pdf.html después de ejecutar el script
 */

import * as fs from 'fs';
import * as path from 'path';

// Importar los estilos y template directamente (copia del código)
const PDF_COLORS = {
  primary: {
    dark: '#1E3B4F',
    green: '#A0E67E',
    medium: '#304D63',
    light: '#2C495F',
    white: '#FFFFFF',
  },
  text: {
    primary: '#333333',
    secondary: '#666666',
    light: '#999999',
  },
  background: {
    light: '#F8FAFB',
    card: '#FFFFFF',
    accent: 'rgba(160, 230, 126, 0.1)',
  },
  border: {
    light: '#E0E0E0',
    accent: 'rgba(160, 230, 126, 0.3)',
  },
};

const PDF_BASE_STYLES = `
  @page {
    size: A4;
    margin: 10mm;
  }
  
  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }
  
  body {
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
    font-size: 9px;
    line-height: 1.3;
    color: ${PDF_COLORS.text.primary};
    background-color: #f0f0f0;
    padding: 20px;
    display: flex;
    justify-content: center;
  }
  
  .pdf-container {
    width: 210mm;
    min-height: 297mm;
    max-height: 297mm;
    margin: 0 auto;
    background: ${PDF_COLORS.background.card};
    border-radius: 8px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.15);
    overflow: hidden;
    border: 1px solid ${PDF_COLORS.border.light};
  }
  
  .disclaimer-banner {
    background: linear-gradient(135deg, #FF6B6B 0%, #EE5A5A 100%);
    color: white;
    padding: 6px 12px;
    text-align: center;
    font-size: 8px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  
  .disclaimer-banner .icon {
    margin-right: 4px;
  }
  
  .pdf-header {
    background: linear-gradient(135deg, ${PDF_COLORS.primary.dark} 0%, ${PDF_COLORS.primary.medium} 100%);
    color: ${PDF_COLORS.primary.white};
    padding: 12px 16px;
    text-align: center;
  }
  
  .pdf-header h1 {
    font-size: 16px;
    font-weight: 700;
    margin-bottom: 2px;
    letter-spacing: -0.3px;
  }
  
  .pdf-header .subtitle {
    font-size: 11px;
    opacity: 0.9;
    color: ${PDF_COLORS.primary.green};
  }
  
  .pdf-header .date {
    font-size: 8px;
    opacity: 0.7;
    margin-top: 4px;
  }
  
  .pdf-header .registered-by {
    font-size: 9px;
    opacity: 0.85;
    margin-top: 2px;
    color: ${PDF_COLORS.primary.green};
  }
  
  .pdf-content {
    padding: 8px 12px;
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
  }
  
  .pdf-section {
    border: 1px solid ${PDF_COLORS.border.light};
    border-radius: 6px;
    overflow: hidden;
    break-inside: avoid;
  }
  
  .pdf-section.full-width {
    grid-column: span 2;
  }
  
  .section-header {
    background: ${PDF_COLORS.background.accent};
    padding: 6px 10px;
    border-bottom: 1px solid ${PDF_COLORS.border.accent};
    display: flex;
    align-items: center;
    gap: 6px;
  }
  
  .section-header h2 {
    font-size: 10px;
    font-weight: 600;
    color: ${PDF_COLORS.primary.dark};
    margin: 0;
  }
  
  .section-icon {
    width: 16px;
    height: 16px;
    background: ${PDF_COLORS.primary.green};
    border-radius: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
  }
  
  .section-content {
    padding: 6px 10px;
  }
  
  .data-grid {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  
  .data-row {
    display: flex;
    justify-content: space-between;
    padding: 2px 0;
    border-bottom: 1px dashed ${PDF_COLORS.border.light};
  }
  
  .data-row:last-child {
    border-bottom: none;
  }
  
  .data-label {
    font-size: 8px;
    color: ${PDF_COLORS.text.secondary};
    font-weight: 500;
  }
  
  .data-value {
    font-size: 8px;
    color: ${PDF_COLORS.text.primary};
    font-weight: 600;
    text-align: right;
    max-width: 60%;
    word-break: break-word;
  }
  
  .data-value.empty {
    color: ${PDF_COLORS.text.light};
    font-style: italic;
    font-size: 7px;
  }
  
  .pdf-footer {
    background: ${PDF_COLORS.primary.dark};
    color: ${PDF_COLORS.primary.white};
    padding: 8px 16px;
    text-align: center;
    font-size: 8px;
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 8px;
  }
  
  .pdf-footer .logo-text {
    color: ${PDF_COLORS.primary.green};
    font-weight: 700;
    font-size: 10px;
  }
`;

// Datos de ejemplo para previsualización
const SAMPLE_DATA = {
  // Ubicación
  parroquia: 'El Sagrario',
  tipoSitio: 'Parque Urbano',
  sitio: 'Parque La Carolina',
  seccion: 'Sector Norte',
  acronimo: 'LC-001',
  lat: '-0.182532',
  lng: '-78.484832',
  altitud: '2850',
  
  // Información General
  familia: 'Myrtaceae',
  especie: 'Eucalyptus globulus',
  nombreComun: 'Eucalipto',
  estadoActual: 'Vivo',
  estadoRegistro: 'No verificado',
  colector: 'Juan Carlos Pérez',
  comentario: 'Árbol en buen estado general',
  
  // Medidas
  alturaTotal: '25.5',
  alturaComercial: '18.2',
  circunferencia: '185',
  diametro: '58.9',
  copaNS: '12.4',
  copaEO: '11.8',
  follaje: '85',
  madurez: 'Adulto',
  floracion: 'Sin floración',
  fructificacion: 'Con frutos',
  rectitud: 'Recto',
  espacioCrec: 'Adecuado',
  
  // Fitosanitario
  fitosanitario: {
    raiz: 'Bueno',
    fuste: 'Regular',
    corteza: 'Bueno',
    ramas: 'Bueno',
    hojas: 'Regular',
    copa: 'Bueno',
    cima: 'Bueno',
  },
  
  // Enfermedades
  enfermedades: 'Manchas foliares',
  tipoEnfermedad: 'Fungica',
  ubicEnfermedades: 'Hojas',
  plagas: 'Ninguna detectada',
  ubicPlagas: '',
  
  // Problemas
  problemasFisicos: 'Rama caída menor',
  
  // Riesgos
  riesgos: {
    caida: 'Bajo',
    construcciones: 'Ninguno',
    circulacion: 'Bajo',
    redesAereas: 'Medio',
    danoRaices: 'Bajo',
    otros: '',
  },
  
  // Acciones
  acciones: 'Poda de mantenimiento, Monitoreo periódico',
};

// Función para generar el HTML
function generatePreviewHtml(): string {
  const formatDate = (date: Date): string => {
    return date.toLocaleDateString('es-EC', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderRow = (label: string, value: string | undefined): string => {
    const valueClass = value ? '' : 'empty';
    const displayValue = value || 'No especificado';
    return `
      <div class="data-row">
        <span class="data-label">${label}</span>
        <span class="data-value ${valueClass}">${displayValue}</span>
      </div>
    `;
  };

  const renderSection = (title: string, icon: string, rows: string): string => {
    return `
      <div class="pdf-section">
        <div class="section-header">
          <div class="section-icon">${icon}</div>
          <h2>${title}</h2>
        </div>
        <div class="section-content">
          <div class="data-grid">
            ${rows}
          </div>
        </div>
      </div>
    `;
  };

  const d = SAMPLE_DATA;

  const ubicacionRows = [
    renderRow('Parroquia', d.parroquia),
    renderRow('Tipo de Sitio', d.tipoSitio),
    renderRow('Sector/Sitio', d.sitio),
    renderRow('Sección', d.seccion),
    renderRow('Código', d.acronimo),
    renderRow('Latitud', d.lat),
    renderRow('Longitud', d.lng),
    renderRow('Altitud', d.altitud ? `${d.altitud} msnm` : ''),
  ].join('');

  const infoGeneralRows = [
    renderRow('Familia', d.familia),
    renderRow('Especie', d.especie),
    renderRow('Nombre Común', d.nombreComun),
    renderRow('Estado Actual', d.estadoActual),
    renderRow('Estado Registro', d.estadoRegistro),
    renderRow('Colector', d.colector),
    renderRow('Comentarios', d.comentario),
  ].join('');

  const medidasRows = [
    renderRow('Altura Total', d.alturaTotal ? `${d.alturaTotal} m` : ''),
    renderRow('Altura Comercial', d.alturaComercial ? `${d.alturaComercial} m` : ''),
    renderRow('Circunferencia', d.circunferencia ? `${d.circunferencia} cm` : ''),
    renderRow('Diámetro', d.diametro ? `${d.diametro} cm` : ''),
    renderRow('Copa N-S', d.copaNS ? `${d.copaNS} m` : ''),
    renderRow('Copa E-O', d.copaEO ? `${d.copaEO} m` : ''),
    renderRow('Follaje', d.follaje ? `${d.follaje}%` : ''),
    renderRow('Madurez', d.madurez),
    renderRow('Floración', d.floracion),
    renderRow('Fructificación', d.fructificacion),
    renderRow('Rectitud', d.rectitud),
    renderRow('Espacio Crec.', d.espacioCrec),
  ].join('');

  const fitosanitarioRows = [
    renderRow('Raíz', d.fitosanitario.raiz),
    renderRow('Fuste', d.fitosanitario.fuste),
    renderRow('Corteza', d.fitosanitario.corteza),
    renderRow('Ramas', d.fitosanitario.ramas),
    renderRow('Hojas', d.fitosanitario.hojas),
    renderRow('Copa', d.fitosanitario.copa),
    renderRow('Cima', d.fitosanitario.cima),
  ].join('');

  const enfermedadesRows = [
    renderRow('Enfermedades', d.enfermedades),
    renderRow('Tipo', d.tipoEnfermedad),
    renderRow('Ubicación Enf.', d.ubicEnfermedades),
    renderRow('Plagas', d.plagas),
    renderRow('Ubicación Plagas', d.ubicPlagas),
  ].join('');

  const problemasRows = [
    renderRow('Problemas Físicos', d.problemasFisicos),
  ].join('');

  const riesgosRows = [
    renderRow('Caída', d.riesgos.caida),
    renderRow('Construcciones', d.riesgos.construcciones),
    renderRow('Circulación', d.riesgos.circulacion),
    renderRow('Redes Aéreas', d.riesgos.redesAereas),
    renderRow('Daño Raíces', d.riesgos.danoRaices),
    renderRow('Otros', d.riesgos.otros),
  ].join('');

  const accionesRows = [
    renderRow('Acciones', d.acciones),
  ].join('');

  return `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Preview PDF - Registro de Árbol</title>
      <style>${PDF_BASE_STYLES}</style>
    </head>
    <body>
      <div class="pdf-container">
        <div class="disclaimer-banner">
          <span class="icon">⚠️</span>
          DOCUMENTO NO OFICIAL - Solo para fines informativos
        </div>
        
        <div class="pdf-header">
          <h1>Registro de Árbol</h1>
          <div class="subtitle">${d.nombreComun}</div>
          <div class="registered-by">Registrado por: ${d.colector}</div>
          <div class="date">Generado: ${formatDate(new Date())}</div>
        </div>
        
        <div class="pdf-content">
          ${renderSection('Ubicación', '📍', ubicacionRows)}
          ${renderSection('Información General', '🌳', infoGeneralRows)}
          ${renderSection('Medidas', '📏', medidasRows)}
          ${renderSection('Estado Fitosanitario', '🏥', fitosanitarioRows)}
          ${renderSection('Enfermedades y Plagas', '🐛', enfermedadesRows)}
          ${renderSection('Problemas Físicos', '⚠️', problemasRows)}
          ${renderSection('Riesgos Potenciales', '🚨', riesgosRows)}
          ${renderSection('Acciones Recomendadas', '🔧', accionesRows)}
        </div>
        
        <div class="pdf-footer">
          <div class="logo-text">🌲 Árbol Ec</div>
          Sistema de Registro de Árboles Urbanos - Ecuador
        </div>
      </div>
    </body>
    </html>
  `;
}

// Generar y guardar el archivo
const html = generatePreviewHtml();
const outputPath = path.join(__dirname, '..', 'preview-pdf.html');
fs.writeFileSync(outputPath, html, 'utf-8');

console.log('✅ Preview generado exitosamente!');
console.log(`📄 Archivo: ${outputPath}`);
console.log('\n👉 Abre el archivo preview-pdf.html en tu navegador para ver el resultado.');
console.log('   Puedes usar Live Server en VS Code para ver cambios en tiempo real.');
