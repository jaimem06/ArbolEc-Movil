/**
 * Template específico para el reporte de registro de árbol
 * Convierte el formulario de registro a formato PDF
 */
import { RegisterTreeForm } from '@modules/drawer/presentation/screens/RegisterTree/types';
import { PdfExportConfig, PdfSection } from '../types';
import { generateBaseTemplate } from './baseTemplate';
import { imagesToBase64, getLogoBase64, getHeaderLogoBase64 } from '../imageUtils';

// Normalizadores del source: sin ellos, un valor null/espacios pintaba filas vacías o "null".
const normalizePdfValue = (value: unknown): string | undefined => {
  if (value === null || value === undefined) return undefined;
  const normalized = String(value).trim();
  return normalized ? normalized : undefined;
};

const withUnit = (value: unknown, unit: string): string | undefined => {
  const normalized = normalizePdfValue(value);
  return normalized ? `${normalized}${unit}` : undefined;
};

/**
 * Convierte el formulario de registro de árbol a configuración de PDF
 */
export const buildTreeReportConfig = (form: RegisterTreeForm): PdfExportConfig => {
  const sections: PdfSection[] = [
    // Sección: Ubicación — los TRES campos (decisión de usuario): Eje Verde y Emplazamiento del
    // source + la Prioridad que el base ya mostraba.
    {
      title: 'Ubicación',
      rows: [
        { label: 'Sitio', value: normalizePdfValue(form.sitio) },
        { label: 'Referencia', value: normalizePdfValue(form.referencia_ubicacion) },
        { label: 'Eje Verde', value: normalizePdfValue(form.ejeVerde) },
        { label: 'Emplazamiento', value: normalizePdfValue(form.emplazamiento) },
        { label: 'Prioridad', value: normalizePdfValue(form.prioridadAtencion) },
        { label: 'Latitud', value: normalizePdfValue(form.lat) },
        { label: 'Longitud', value: normalizePdfValue(form.lng) },
        { label: 'Altitud', value: withUnit(form.altitud, ' msnm') },
      ],
    },
    // Sección: Información General
    {
      title: 'Información General',
      rows: [
        { label: 'Familia', value: form.familia },
        { label: 'Especie', value: form.especie },
        { label: 'Nombre Común', value: form.nombreComun },
        { label: 'Estado Actual', value: form.estadoActual },
        { label: 'Estado Registro', value: form.estadoRegistro },
        { label: 'Colector', value: form.colector },
        { label: 'Comentarios', value: form.comentario },
      ],
    },
    // Sección: Medidas
    {
      title: 'Medidas',
      rows: [
        { label: 'Altura Total', value: form.alturaTotal ? `${form.alturaTotal} m` : undefined },
        { label: 'Altura Comercial', value: form.alturaComercial ? `${form.alturaComercial} m` : undefined },
        { label: 'Circunferencia Fuste', value: form.circunferencia ? `${form.circunferencia} cm` : undefined },
        { label: 'Diámetro', value: form.diametro ? `${form.diametro} cm` : undefined },
        { label: 'Copa N-S', value: form.copaNS ? `${form.copaNS} m` : undefined },
        { label: 'Copa E-O', value: form.copaEO ? `${form.copaEO} m` : undefined },
        { label: 'Follaje', value: form.follaje ? `${form.follaje}%` : undefined },
        { label: 'Madurez', value: form.madurez },
        { label: 'Floración', value: form.floracion },
        { label: 'Fructificación', value: form.fructificacion },
        { label: 'Rectitud', value: form.rectitud },
        { label: 'Espacio Crecimiento', value: form.espacioCrec },
      ],
    },
    // Sección: Estado Fitosanitario
    {
      title: 'Estado Fitosanitario',
      rows: [
        { label: 'Raíz', value: form.fitosanitario?.raiz },
        { label: 'Fuste', value: form.fitosanitario?.fuste },
        { label: 'Corteza', value: form.fitosanitario?.corteza },
        { label: 'Ramas', value: form.fitosanitario?.ramas },
        { label: 'Hojas', value: form.fitosanitario?.hojas },
        { label: 'Copa', value: form.fitosanitario?.copa },
        { label: 'Cima', value: form.fitosanitario?.cima },
      ],
    },
    // Sección: Enfermedades y Plagas
    {
      title: 'Enfermedades y Plagas',
      rows: [
        { label: 'Enfermedades', value: form.enfermedades },
        { label: 'Tipo Enfermedad', value: form.tipoEnfermedad },
        { label: 'Ubicación Enfermedades', value: form.ubicEnfermedades },
        { label: 'Plagas', value: form.plagas },
        { label: 'Ubicación Plagas', value: form.ubicPlagas },
      ],
    },
    // Sección: Problemas Físicos
    {
      title: 'Problemas Físicos',
      rows: [
        { label: 'Problemas Físicos', value: form.problemasFisicos },
      ],
    },
    // Sección: Riesgos Potenciales
    {
      title: 'Riesgos Potenciales',
      rows: [
        { label: 'Caída de Ramas', value: form.riesgos?.caida },
        { label: 'Afect. Construcciones', value: form.riesgos?.construcciones },
        { label: 'Interf. Circulación', value: form.riesgos?.circulacion },
        { label: 'Interf. Redes Aéreas', value: form.riesgos?.redesAereas },
        { label: 'Daño por Raíces', value: form.riesgos?.danoRaices },
        { label: 'Otros Riesgos', value: form.riesgos?.otros },
      ],
    },
    // Sección: Acciones Recomendadas
    {
      title: 'Acciones Recomendadas',
      rows: [
        { label: 'Acciones', value: form.acciones },
      ],
    },
  ];

  // Filtrar secciones vacías (todas las filas sin valor)
  const filteredSections = sections.filter(section => 
    section.rows.some(row => row.value && row.value.trim() !== '')
  );

  return {
    title: 'Registro de Árbol',
    subtitle: form.nombreComun || form.especie || 'Sin identificar',
    sections: filteredSections,
    footer: 'Plataforma para el registro, monitoreo, salud, riesgos y servicios ambientales de los árboles urbanos - Ecuador',
    generatedDate: new Date(),
    registeredBy: form.colector,
    images: form.photoUris || [],
  };
};

/**
 * Genera el HTML del reporte de árbol
 * Convierte las imágenes locales a Base64 para inclusión en el PDF
 */
export const generateTreeReportHtml = async (form: RegisterTreeForm): Promise<string> => {
  const config = buildTreeReportConfig(form);
  
  // Convertir imágenes locales a Base64 para que funcionen en el PDF
  if (config.images && config.images.length > 0) {
    config.images = await imagesToBase64(config.images);
  }
  
  // Cargar los logos de Árbol Ec en Base64
  const [logoBase64, headerLogoBase64] = await Promise.all([
    getLogoBase64(),
    getHeaderLogoBase64()
  ]);
  
  if (logoBase64) {
    config.logoBase64 = logoBase64;
  }
  
  if (headerLogoBase64) {
    config.headerLogoBase64 = headerLogoBase64;
  }
  
  return generateBaseTemplate(config);
};
