/**
 * Servicio principal para generación y exportación de PDFs
 * Utiliza expo-print y expo-sharing para máxima compatibilidad
 */
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { PdfGenerationResult, PdfExportConfig } from './types';
import { generateBaseTemplate } from './templates/baseTemplate';

/**
 * Genera un PDF a partir de HTML en formato A4
 */
export const generatePdfFromHtml = async (html: string): Promise<PdfGenerationResult> => {
  try {
    const { uri } = await Print.printToFileAsync({
      html,
      base64: false,
      width: 595,  // A4 width in points (210mm)
      height: 842, // A4 height in points (297mm)
    });
    
    return { success: true, uri };
  } catch (error) {
    console.error('Error generating PDF:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Error al generar PDF' 
    };
  }
};

/**
 * Genera un PDF desde una configuración
 */
export const generatePdfFromConfig = async (config: PdfExportConfig): Promise<PdfGenerationResult> => {
  const html = generateBaseTemplate(config);
  return generatePdfFromHtml(html);
};

/**
 * Comparte un archivo PDF
 */
export const sharePdf = async (uri: string, dialogTitle?: string): Promise<boolean> => {
  try {
    const isAvailable = await Sharing.isAvailableAsync();
    
    if (!isAvailable) {
      console.warn('Sharing is not available on this device');
      return false;
    }
    
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: dialogTitle || 'Compartir PDF',
      UTI: 'com.adobe.pdf',
    });
    
    return true;
  } catch (error) {
    console.error('Error sharing PDF:', error);
    return false;
  }
};

/**
 * Genera y comparte un PDF en un solo paso
 */
export const generateAndSharePdf = async (
  html: string, 
  dialogTitle?: string
): Promise<PdfGenerationResult> => {
  const result = await generatePdfFromHtml(html);
  
  if (result.success && result.uri) {
    const shared = await sharePdf(result.uri, dialogTitle);
    if (!shared) {
      return { ...result, success: false, error: 'No se pudo compartir el PDF' };
    }
  }
  
  return result;
};

/**
 * Imprime un PDF directamente
 */
export const printPdf = async (html: string): Promise<boolean> => {
  try {
    await Print.printAsync({ html });
    return true;
  } catch (error) {
    console.error('Error printing PDF:', error);
    return false;
  }
};
