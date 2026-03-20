import React, { useMemo, useState } from 'react';
import { View, Text, Image, ScrollView, StyleSheet, ViewStyle, TouchableOpacity, ActivityIndicator } from 'react-native';
import { showAlert } from '@components/Alerts';
import { globalTextStyles, colors, spacing, borderRadius, shadows } from '@styles/theme';
import { RegisterTreeForm } from '../types';
import { MaterialIcons } from '@expo/vector-icons';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import { generateTreeReportHtml, generateAndSharePdf } from '@utils/pdfExport';

interface StepReviewProps {
  form: RegisterTreeForm;
}

type ReviewField = {
  key: string;
  label: string;
  value: string;
  required?: boolean;
};

type ReviewSection = {
  id: string;
  title: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  fields: ReviewField[];
};

const getDynamicItemWidth = (contentLength: number, isTablet?: boolean) => {
  if (contentLength > 56) return '100%';
  if (contentLength > 30) return isTablet ? '48%' : '100%';
  return isTablet ? '31.8%' : '48.5%';
};

const toSafeText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  return String(value).trim();
};

const isEmptyValue = (value: string) => value.trim() === '';

const InfoRow = ({ label, value, isTablet, isMissing }: { label: string; value: string | undefined, isTablet?: boolean; isMissing?: boolean }) => {
  const safeValue = value?.trim() ? value : '—';
  const contentLength = `${label}${safeValue}`.length;
  const dynamicWidth = getDynamicItemWidth(contentLength, isTablet);
  const isLongContent = contentLength > 56;

  return (
    <View
      style={[
        styles.infoRow,
        { width: dynamicWidth },
        isTablet && styles.infoRowTablet,
        isMissing && styles.infoRowMissing,
      ]}
    >
      <Text style={[styles.label, isTablet && styles.labelTablet]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.value, isTablet && styles.valueTablet]} numberOfLines={isLongContent ? undefined : 2}>
        {safeValue}
      </Text>
    </View>
  );
};

const SectionHeader = ({
  title,
  icon,
  isTablet,
  isEven,
}: {
  title: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  isTablet?: boolean;
  isEven: boolean;
}) => (
  <View
    style={[
      styles.sectionHeader,
      isEven ? styles.sectionHeaderEven : styles.sectionHeaderOdd,
    ]}
  >
    <View style={[styles.iconContainer, isTablet && { width: 50, height: 50 }]}>
      <MaterialIcons name={icon} size={isTablet ? 26 : 18} color={colors.primary.dark} />
    </View>
    <View style={{ flex: 1 }}>
      <Text
        style={[
          styles.sectionTitle,
          isTablet && { fontSize: 20 },
          { color: colors.primary.dark },
        ]}
        numberOfLines={1}
      >
        {title}
      </Text>
    </View>
  </View>
);

export default function StepReview({ form }: StepReviewProps) {
  const { isTablet } = useScreenDimensions();
  const [isExporting, setIsExporting] = useState(false);

  const gridStyle: ViewStyle = {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    alignItems: 'flex-start',
  };

  const sections = useMemo<ReviewSection[]>(() => ([
    {
      id: 'step-1',
      title: 'Paso 1 · Ubicación Geográfica',
      icon: 'location-on',
      fields: [
        { key: 'lat', label: 'Latitud', value: toSafeText(form.lat), required: true },
        { key: 'lng', label: 'Longitud', value: toSafeText(form.lng), required: true },
        { key: 'altitud', label: 'Altitud', value: toSafeText(form.altitud), required: false },
        { key: 'sitio', label: 'Sitio', value: toSafeText(form.sitio), required: true },
        { key: 'referencia_ubicacion', label: 'Referencia', value: toSafeText(form.referencia_ubicacion), required: false },
        { key: 'prioridadAtencion', label: 'Prioridad', value: toSafeText(form.prioridadAtencion), required: false },
      ],
    },
    {
      id: 'step-2',
      title: 'Paso 2 · Información General',
      icon: 'nature',
      fields: [
        { key: 'familia', label: 'Familia', value: toSafeText(form.familia), required: true },
        { key: 'especie', label: 'Especie', value: toSafeText(form.especie), required: true },
        { key: 'nombreComun', label: 'Nombre Común', value: toSafeText(form.nombreComun), required: true },
        { key: 'estadoActual', label: 'Estado Actual', value: toSafeText(form.estadoActual), required: false },
        { key: 'estadoRegistro', label: 'Estado Registro', value: toSafeText(form.estadoRegistro), required: false },
        { key: 'colector', label: 'Colector', value: toSafeText(form.colector), required: true },
        { key: 'comentario', label: 'Comentarios', value: toSafeText(form.comentario), required: false },
        { key: 'photoCount', label: 'Fotos Cargadas', value: String((form.photoUris || []).length), required: false },
      ],
    },
    {
      id: 'step-3',
      title: 'Paso 3 · Mediciones Avanzadas',
      icon: 'straighten',
      fields: [
        { key: 'alturaTotal', label: 'Altura Total', value: toSafeText(form.alturaTotal), required: true },
        { key: 'alturaComercial', label: 'Altura Comercial', value: toSafeText(form.alturaComercial), required: true },
        { key: 'circunferencia', label: 'Circunferencia', value: toSafeText(form.circunferencia), required: true },
        { key: 'diametro', label: 'Diámetro', value: toSafeText(form.diametro), required: true },
        { key: 'copaNS', label: 'Copa N-S', value: toSafeText(form.copaNS), required: true },
        { key: 'copaEO', label: 'Copa E-O', value: toSafeText(form.copaEO), required: true },
        { key: 'follaje', label: 'Follaje', value: toSafeText(form.follaje), required: true },
        { key: 'fitosanitario.copa', label: 'Estado de Copa', value: toSafeText(form.fitosanitario?.copa), required: true },
        { key: 'madurez', label: 'Madurez', value: toSafeText(form.madurez), required: true },
        { key: 'floracion', label: 'Floración', value: toSafeText(form.floracion), required: true },
        { key: 'fructificacion', label: 'Fructificación', value: toSafeText(form.fructificacion), required: true },
        { key: 'rectitud', label: 'Rectitud', value: toSafeText(form.rectitud), required: true },
        { key: 'espacioCrec', label: 'Espacio de Crecimiento', value: toSafeText(form.espacioCrec), required: true },
      ],
    },
    {
      id: 'step-4',
      title: 'Paso 4 · Estado Fitosanitario',
      icon: 'health-and-safety',
      fields: [
        { key: 'fito.raiz', label: 'Raíz', value: toSafeText(form.fitosanitario?.raiz), required: false },
        { key: 'fito.fuste', label: 'Fuste', value: toSafeText(form.fitosanitario?.fuste), required: false },
        { key: 'fito.corteza', label: 'Corteza', value: toSafeText(form.fitosanitario?.corteza), required: false },
        { key: 'fito.ramas', label: 'Ramas', value: toSafeText(form.fitosanitario?.ramas), required: false },
        { key: 'fito.hojas', label: 'Hojas', value: toSafeText(form.fitosanitario?.hojas), required: false },
        { key: 'fito.cima', label: 'Cima', value: toSafeText(form.fitosanitario?.cima), required: false },
        { key: 'fito.copa', label: 'Copa', value: toSafeText(form.fitosanitario?.copa), required: false },
        { key: 'enfermedades', label: 'Enfermedades', value: toSafeText(form.enfermedades), required: false },
        { key: 'ubicEnfermedades', label: 'Ubicación Enfermedades', value: toSafeText(form.ubicEnfermedades), required: false },
        { key: 'plagas', label: 'Plagas', value: toSafeText(form.plagas), required: false },
        { key: 'ubicPlagas', label: 'Ubicación Plagas', value: toSafeText(form.ubicPlagas), required: false },
      ],
    },
    {
      id: 'step-5',
      title: 'Paso 5 · Riesgos del Árbol',
      icon: 'warning',
      fields: [
        { key: 'problemasFisicos', label: 'Problemas Físicos', value: toSafeText(form.problemasFisicos), required: false },
        { key: 'riesgos.caida', label: 'Riesgo de Caída', value: toSafeText(form.riesgos?.caida), required: false },
        { key: 'riesgos.construcciones', label: 'Afectación Construcciones', value: toSafeText(form.riesgos?.construcciones), required: false },
        { key: 'riesgos.circulacion', label: 'Interf. Circulación', value: toSafeText(form.riesgos?.circulacion), required: false },
        { key: 'riesgos.redesAereas', label: 'Interf. Redes Aéreas', value: toSafeText(form.riesgos?.redesAereas), required: false },
        { key: 'riesgos.danoRaices', label: 'Daño por Raíces', value: toSafeText(form.riesgos?.danoRaices), required: false },
        { key: 'riesgos.otros', label: 'Otros Riesgos', value: toSafeText(form.riesgos?.otros), required: false },
        { key: 'acciones', label: 'Acciones Recomendadas', value: toSafeText(form.acciones), required: false },
      ],
    },
  ]), [form]);

  const analysis = useMemo(() => {
    const sectionMissingCount: Record<string, number> = {};
    let totalMissingRequired = 0;

    sections.forEach((section) => {
      const missingRequired = section.fields.filter((field) => field.required && isEmptyValue(field.value));
      if (missingRequired.length > 0) {
        totalMissingRequired += missingRequired.length;
      }

      sectionMissingCount[section.id] = missingRequired.length;
    });

    return {
      totalMissingRequired,
      sectionMissingCount,
    };
  }, [sections]);

  const handleExportPdf = async () => {
    try {
      setIsExporting(true);
      const html = await generateTreeReportHtml(form);
      const result = await generateAndSharePdf(html, 'Exportar Registro de Árbol');

      if (!result.success) {
        showAlert({ title: 'Error', message: result.error || 'No se pudo generar el PDF', variant: 'error' });
      }
    } catch (error) {
      showAlert({ title: 'Error', message: 'Ocurrió un error al exportar el PDF', variant: 'error' });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerContainer}>
        <View style={[styles.warningContainer, isTablet && styles.warningContainerTablet]}>
          <View style={styles.titleBanner}>
            <Text style={[styles.reviewTitle, isTablet && styles.reviewTitleTablet]}>
              PANTALLA DE REVISIÓN DE DATOS
            </Text>
            <Text style={[styles.reviewSubtitle, isTablet && styles.reviewSubtitleTablet]}>
              Verifica la información antes de guardar o exportar
            </Text>
          </View>

          <View style={styles.warningDivider} />

          <View style={styles.validationRow}>
            <View style={styles.validationItem}>
              <MaterialIcons name="error-outline" size={isTablet ? 22 : 18} color={colors.status.error} />
              <Text style={[styles.validationText, isTablet && styles.validationTextTablet]}>
                Faltantes obligatorios: {analysis.totalMissingRequired}
              </Text>
            </View>
          </View>

          <View style={styles.warningDivider} />

          <View style={[styles.exportSection, isTablet && styles.exportSectionTablet]}>
            <Text style={[styles.exportHint, isTablet && styles.exportHintTablet]}>
              Puedes guardar una copia del registro:
            </Text>
            <TouchableOpacity
              onPress={handleExportPdf}
              disabled={isExporting}
              activeOpacity={0.7}
              style={[
                styles.exportButton,
                isExporting && styles.exportButtonDisabled,
                isTablet && styles.exportButtonTablet
              ]}
            >
              {isExporting ? (
                <ActivityIndicator size={isTablet ? 'large' : 'small'} color={colors.primary.green} />
              ) : (
                <MaterialIcons name="picture-as-pdf" size={isTablet ? 24 : 16} color={colors.primary.medium} />
              )}
              <Text style={[styles.exportButtonText, isTablet && styles.exportButtonTextTablet]}>
                {isExporting ? 'Exportando...' : 'Exportar PDF'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <View style={styles.cardContainer}>
        <View style={styles.glassBackground} />
        <View style={styles.cardContent}>
          {sections.map((section, index) => {
            const missingCount = analysis.sectionMissingCount[section.id] || 0;
            const isEven = index % 2 === 0;

            return (
              <View key={section.id} style={styles.sectionContainer}>
                <SectionHeader
                  title={section.title}
                  icon={section.icon}
                  isTablet={isTablet}
                  isEven={isEven}
                />

                <View style={[styles.sectionBody, isEven ? styles.sectionBodyEven : styles.sectionBodyOdd]}>
                  <View style={gridStyle}>
                    {section.fields.map((field) => {
                      const displayValue = field.key === 'altitud' && field.value ? `${field.value} msnm` : field.value;
                      return (
                        <InfoRow
                          key={field.key}
                          label={field.label}
                          value={displayValue}
                          isTablet={isTablet}
                          isMissing={!!field.required && isEmptyValue(field.value)}
                        />
                      );
                    })}
                  </View>

                  {section.id === 'step-2' && (form.photoUris || []).length > 0 && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: spacing.md, paddingVertical: spacing.sm }}
                    >
                      {(form.photoUris || []).map((uri, photoIndex) => (
                        <Image key={`${uri}-${photoIndex}`} source={{ uri }} style={styles.thumbnail} />
                      ))}
                    </ScrollView>
                  )}

                  <View style={styles.sectionMissingFooter}>
                    <MaterialIcons
                      name={missingCount > 0 ? 'error-outline' : 'check-circle-outline'}
                      size={isTablet ? 20 : 16}
                      color={missingCount > 0 ? colors.status.error : colors.status.success}
                    />
                    <Text
                      style={[
                        styles.sectionMissingFooterText,
                        isTablet && { fontSize: 14 },
                        { color: missingCount > 0 ? colors.status.error : colors.text.dark },
                      ]}
                    >
                      Campos faltantes: {missingCount}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </View >
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: spacing.lg,
    paddingHorizontal: spacing.sm,
  },
  cardContainer: {
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
    marginVertical: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.primary.light,
    ...shadows.sm,
  },
  glassBackground: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.primary.white,
    opacity: 1,
  },
  cardContent: {
    padding: spacing.md,
    position: 'relative',
    zIndex: 1,
    backgroundColor: colors.primary.white,
  },
  sectionContainer: {
    marginBottom: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
    width: '100%',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.sm,
  },
  sectionHeaderEven: {
    backgroundColor: colors.primary.green,
  },
  sectionHeaderOdd: {
    backgroundColor: colors.primary.green,
  },
  sectionBody: {
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.sm,
    borderRadius: borderRadius.sm,
  },
  sectionBodyEven: {
    backgroundColor: colors.primary.light + 'CC',
  },
  sectionBodyOdd: {
    backgroundColor: colors.primary.medium + 'CC',
  },
  iconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  sectionTitle: {
    ...globalTextStyles.heading3,
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
  },
  sectionMissingFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border.medium,
  },
  sectionMissingFooterText: {
    ...globalTextStyles.bodySmall,
    fontWeight: '700',
  },
  infoRow: {
    backgroundColor: colors.secondary.lightOverlay,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 1,
    gap: spacing.xs,
    minHeight: 50,
  },
  infoRowMissing: {
    borderWidth: 1,
    borderColor: colors.status.error,
    backgroundColor: colors.status.errorLight,
  },
  infoRowTablet: {
    minHeight: 58,
    paddingVertical: spacing.xs + 1,
    gap: spacing.xs,
  },
  label: {
    ...globalTextStyles.bodySmall,
    color: colors.text.medium,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  labelTablet: {
    fontSize: 16,
  },
  value: {
    ...globalTextStyles.bodyMedium,
    color: colors.text.dark,
    fontWeight: '600',
    textAlign: 'left',
  },
  valueTablet: {
    fontSize: 22,
    lineHeight: 24,
  },
  headerContainer: {
    marginBottom: spacing.xs,
    alignItems: 'center',
  },
  warningContainer: {
    flexDirection: 'column',
    backgroundColor: colors.primary.white,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.primary.light,
    width: '100%',
    ...shadows.sm,
  },
  titleBanner: {
    backgroundColor: colors.primary.green,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  reviewTitle: {
    ...globalTextStyles.heading2,
    color: colors.text.dark,
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 18,
    marginBottom: spacing.xs,
  },
  reviewTitleTablet: {
    fontSize: 28,
  },
  reviewSubtitle: {
    ...globalTextStyles.bodySmall,
    color: colors.primary.medium,
    textAlign: 'center',
    fontWeight: '600',
  },
  reviewSubtitleTablet: {
    fontSize: 20,
  },
  warningContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  warningDivider: {
    height: 1,
    backgroundColor: colors.primary.light,
    marginVertical: spacing.xs,
  },
  validationRow: {
    flexDirection: 'row',
    gap: spacing.md,
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  validationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  validationText: {
    ...globalTextStyles.bodySmall,
    color: colors.text.dark,
    fontWeight: '700',
  },
  validationTextTablet: {
    fontSize: 18,
  },
  exportSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  exportSectionTablet: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  exportHint: {
    ...globalTextStyles.bodySmall,
    color: colors.text.medium,
    flex: 1,
  },
  exportHintTablet: {
    fontSize: 20,
  },
  warningContainerTablet: {
    width: '100%',
    borderRadius: borderRadius.sm,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1.5,
    borderColor: colors.primary.light,
    ...shadows.md,
  },
  thumbnail: {
    width: 80,
    height: 80,
    borderRadius: spacing.sm,
    borderWidth: 1,
    borderColor: colors.primary.green,
  },
  divider: {
    height: 1,
    backgroundColor: colors.primary.light,
    marginTop: spacing.sm,
  },
  exportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.primary.dark,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    gap: spacing.xs,
  },
  exportButtonDisabled: {
    opacity: 0.7,
  },
  exportButtonTablet: {
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md,
    gap: spacing.sm,
  },
  exportButtonText: {
    ...globalTextStyles.button,
    color: colors.primary.medium,
    fontWeight: '600',
    fontSize: 12,
  },
  exportButtonTextTablet: {
    fontSize: 20,
  },
});