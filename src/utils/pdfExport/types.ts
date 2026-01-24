/**
 * Tipos para el sistema de exportación a PDF
 * Sistema escalable para diferentes tipos de reportes
 */

export interface PdfSection {
  title: string;
  icon?: string;
  rows: PdfRow[];
}

export interface PdfRow {
  label: string;
  value: string | undefined;
}

export interface PdfExportConfig {
  title: string;
  subtitle?: string;
  sections: PdfSection[];
  footer?: string;
  generatedDate: Date;
  registeredBy?: string;
  images?: string[]; // Base64 or URL images
  logoBase64?: string; // Logo en Base64 para el footer
  headerLogoBase64?: string; // Logo en Base64 para el header
}

export interface PdfGenerationResult {
  success: boolean;
  uri?: string;
  error?: string;
}

export type PdfTemplateFunction = (config: PdfExportConfig) => string;
