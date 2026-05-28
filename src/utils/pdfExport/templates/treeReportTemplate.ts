/**
 * Template específico para el reporte de registro de árbol
 * Convierte el formulario de registro a formato PDF
 */
import { RegisterTreeForm } from '@modules/drawer/presentation/screens/RegisterTree/types';
import { PdfExportConfig, PdfSection } from '../types';
import { generateBaseTemplate } from './baseTemplate';
import { imagesToBase64, getLogoBase64, getHeaderLogoBase64 } from '../imageUtils';

const normalizePdfValue = (value: unknown): string | undefined => {
  if (value === null || value === undefined) return undefined;
  const normalized = String(value).trim();
  return normalized ? normalized : undefined;
};

const withUnit = (value: unknown, unit: string): string | undefined => {
  const normalized = normalizePdfValue(value);
  return normalized ? `${normalized}${unit}` : undefined;
};

const normalizePdfImages = (uris?: unknown[] | null): string[] =>
  Array.isArray(uris)
    ? uris.map(normalizePdfValue).filter((uri): uri is string => Boolean(uri))
    : [];

/**
 * Convierte el formulario de registro de árbol a configuración de PDF
 */
export const buildTreeReportConfig = (form: RegisterTreeForm): PdfExportConfig => {
  const sections: PdfSection[] = [
    // Sección: Ubicación
    {
      title: 'Ubicación',
      rows: [
        { label: 'Sitio', value: normalizePdfValue(form.sitio) },
        { label: 'Referencia', value: normalizePdfValue(form.referencia_ubicacion) },
        { label: 'Eje Verde', value: normalizePdfValue(form.ejeVerde) },
        { label: 'Emplazamiento', value: normalizePdfValue(form.emplazamiento) },
        { label: 'Latitud', value: normalizePdfValue(form.lat) },
        { label: 'Longitud', value: normalizePdfValue(form.lng) },
        { label: 'Altitud', value: withUnit(form.altitud, ' msnm') },
      ],
    },
    // Sección: Información General
    {
      title: 'Información General',
      rows: [
        { label: 'Especie', value: normalizePdfValue(form.especie) },
        { label: 'Familia', value: normalizePdfValue(form.familia) },
        { label: 'Nombre Común', value: normalizePdfValue(form.nombreComun) },
        { label: 'Estado Actual', value: normalizePdfValue(form.estadoActual) },
        { label: 'Estado Registro', value: normalizePdfValue(form.estadoRegistro) },
        { label: 'Colector', value: normalizePdfValue(form.colector) },
        { label: 'Comentarios', value: normalizePdfValue(form.comentario) },
      ],
    },
    // Sección: Medidas
    {
      title: 'Medidas',
      rows: [
        { label: 'Altura Total', value: withUnit(form.alturaTotal, ' m') },
        { label: 'Altura Comercial', value: withUnit(form.alturaComercial, ' m') },
        { label: 'Circunferencia Fuste', value: withUnit(form.circunferencia, ' cm') },
        { label: 'Diámetro', value: withUnit(form.diametro, ' cm') },
        { label: 'Bifurcaciones raíz', value: normalizePdfValue(form.bifurcaciones) },
        { label: 'Inclinación Fuste', value: withUnit(form.inclArbol, ' grados') },
        { label: 'Compensación Inclinación', value: withUnit(form.compInclArbol, ' m') },
        { label: 'Copa N-S', value: withUnit(form.copaNS, ' m') },
        { label: 'Copa E-O', value: withUnit(form.copaEO, ' m') },
        { label: 'Follaje', value: withUnit(form.follaje, '%') },
        { label: 'Madurez', value: normalizePdfValue(form.madurez) },
        { label: 'Floración', value: normalizePdfValue(form.floracion) },
        { label: 'Fructificación', value: normalizePdfValue(form.fructificacion) },
        { label: 'Rectitud', value: normalizePdfValue(form.rectitud) },
        { label: 'Espacio Crecimiento', value: normalizePdfValue(form.espacioCrec) },
      ],
    },
    // Sección: Estado Fitosanitario
    {
      title: 'Estado Fitosanitario',
      rows: [
        { label: 'Raíz', value: normalizePdfValue(form.fitosanitario?.raiz) },
        { label: 'Fuste', value: normalizePdfValue(form.fitosanitario?.fuste) },
        { label: 'Corteza', value: normalizePdfValue(form.fitosanitario?.corteza) },
        { label: 'Ramas', value: normalizePdfValue(form.fitosanitario?.ramas) },
        { label: 'Hojas', value: normalizePdfValue(form.fitosanitario?.hojas) },
        { label: 'Copa', value: normalizePdfValue(form.fitosanitario?.copa) },
        { label: 'Cima', value: normalizePdfValue(form.fitosanitario?.cima) },
      ],
    },
    // Sección: Enfermedades y Plagas
    {
      title: 'Enfermedades y Plagas',
      rows: [
        { label: 'Enfermedades', value: normalizePdfValue(form.enfermedades) },
        { label: 'Tipo Enfermedad', value: normalizePdfValue(form.tipoEnfermedad) },
        { label: 'Ubicación Enfermedades', value: normalizePdfValue(form.ubicEnfermedades) },
        { label: 'Plagas', value: normalizePdfValue(form.plagas) },
        { label: 'Ubicación Plagas', value: normalizePdfValue(form.ubicPlagas) },
      ],
    },
    // Sección: Problemas Físicos
    {
      title: 'Problemas Físicos',
      rows: [
        { label: 'Problemas Físicos', value: normalizePdfValue(form.problemasFisicos) },
      ],
    },
    // Sección: Riesgos Potenciales
    {
      title: 'Riesgos Potenciales',
      rows: [
        { label: 'Caída de Ramas', value: normalizePdfValue(form.riesgos?.caida) },
        { label: 'Afect. Construcciones', value: normalizePdfValue(form.riesgos?.construcciones) },
        { label: 'Interf. Circulación', value: normalizePdfValue(form.riesgos?.circulacion) },
        { label: 'Interf. Redes Aéreas', value: normalizePdfValue(form.riesgos?.redesAereas) },
        { label: 'Daño por Raíces', value: normalizePdfValue(form.riesgos?.danoRaices) },
        { label: 'Otros Riesgos', value: normalizePdfValue(form.riesgos?.otros) },
      ],
    },
    // Sección: Evaluación de Riesgos
    {
      title: 'Evaluación de Riesgos',
      rows: [
        { label: 'Nivel de Riesgos', value: normalizePdfValue(form.nivelRiesgoGeneral) },
        { label: 'Prioridad de Atención', value: normalizePdfValue(form.prioridadAtencion) },
      ],
    },
    // Sección: Acciones Recomendadas
    {
      title: 'Acciones Recomendadas',
      rows: [
        { label: 'Acciones', value: normalizePdfValue(form.acciones) },
      ],
    },
  ];

  // Filtrar secciones vacías (todas las filas sin valor)
  const filteredSections = sections.filter(section => 
    section.rows.some(row => Boolean(row.value))
  );

  return {
    title: 'Registro de Árbol',
    subtitle: normalizePdfValue(form.nombreComun) || normalizePdfValue(form.especie) || 'Sin identificar',
    sections: filteredSections,
    footer: 'Plataforma para el registro, monitoreo, salud, riesgos y servicios ambientales de los árboles urbanos - Ecuador',
    generatedDate: new Date(),
    registeredBy: normalizePdfValue(form.colector),
    images: normalizePdfImages(form.photoUris),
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
