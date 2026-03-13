import React, { useState } from 'react';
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

const getDynamicItemWidth = (contentLength: number, isTablet?: boolean) => {
  if (contentLength > 56) return '100%';
  if (contentLength > 30) return isTablet ? '48%' : '100%';
  return isTablet ? '31.8%' : '48.5%';
};

const InfoRow = ({ label, value, isTablet }: { label: string; value: string | undefined, isTablet?: boolean }) => {
  const safeValue = value?.trim() ? value : '—';
  const contentLength = `${label}${safeValue}`.length;
  const dynamicWidth = getDynamicItemWidth(contentLength, isTablet);
  const isLongContent = contentLength > 56;

  return (
    <View style={[styles.infoRow, { width: dynamicWidth }, isTablet && styles.infoRowTablet]}>
      <Text style={[styles.label, isTablet && styles.labelTablet]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.value, isTablet && styles.valueTablet]} numberOfLines={isLongContent ? undefined : 2}>
        {safeValue}
      </Text>
    </View>
  );
};

const SectionHeader = ({ title, icon, isTablet }: { title: string; icon: keyof typeof MaterialIcons.glyphMap; isTablet?: boolean }) => (
  <View style={styles.sectionHeader}>
    <View style={[styles.iconContainer, isTablet && { width: 50, height: 50 }]}>
      <MaterialIcons name={icon} size={isTablet ? 30 : 18} color={colors.text.dark} />
    </View>
    <Text style={[styles.sectionTitle, isTablet && { fontSize: 22 }]} numberOfLines={1}>{title}</Text>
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
          {(form.photoUris && form.photoUris.length > 0) && (
            <View style={styles.sectionContainer}>
              <SectionHeader title="Fotografías" icon="camera-alt" isTablet={isTablet} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md, paddingVertical: spacing.sm }}>
                {form.photoUris.map((uri, index) => (
                  <Image key={index} source={{ uri }} style={styles.thumbnail} />
                ))}
              </ScrollView>
              <View style={styles.divider} />
            </View>
          )}
          <View style={styles.sectionContainer}>
            <SectionHeader title="Ubicación" icon="location-on" isTablet={isTablet} />
            <View style={gridStyle}>
              <InfoRow label="Parroquia" value={form.parroquia} isTablet={isTablet} />
              <InfoRow label="Tipo de Sitio" value={form.tipoSitio} isTablet={isTablet} />
              <InfoRow label="Sector/Sitio" value={form.sitio} isTablet={isTablet} />
              <InfoRow label="Sección" value={form.seccion} isTablet={isTablet} />
              <InfoRow label="Código de Árbol" value={form.acronimo} isTablet={isTablet} />
              <InfoRow label="Latitud" value={form.lat} isTablet={isTablet} />
              <InfoRow label="Longitud" value={form.lng} isTablet={isTablet} />
              <InfoRow label="Altitud" value={form.altitud ? `${form.altitud} msnm` : ''} isTablet={isTablet} />
            </View>
            <View style={styles.divider} />
          </View>
          <View style={styles.sectionContainer}>
            <SectionHeader title="Información General" icon="nature" isTablet={isTablet} />
            <View style={gridStyle}>
              <InfoRow label="Familia" value={form.familia} isTablet={isTablet} />
              <InfoRow label="Especie" value={form.especie} isTablet={isTablet} />
              <InfoRow label="Nombre Común" value={form.nombreComun} isTablet={isTablet} />
              <InfoRow label="Estado Actual" value={form.estadoActual} isTablet={isTablet} />
              <InfoRow label="Estado Registro" value={form.estadoRegistro} isTablet={isTablet} />
              <InfoRow label="Colector" value={form.colector} isTablet={isTablet} />
              <InfoRow label="Comentarios" value={form.comentario} isTablet={isTablet} />
            </View>
            <View style={styles.divider} />
          </View>
          <View style={styles.sectionContainer}>
            <SectionHeader title="Medidas" icon="straighten" isTablet={isTablet} />
            <View style={gridStyle}>
              <InfoRow label="Altura Total" value={form.alturaTotal ? `${form.alturaTotal} m` : ''} isTablet={isTablet} />
              <InfoRow label="Altura Comercial" value={form.alturaComercial ? `${form.alturaComercial} m` : ''} isTablet={isTablet} />
              <InfoRow label="Circunferencia Fuste" value={form.circunferencia ? `${form.circunferencia} cm` : ''} isTablet={isTablet} />
              <InfoRow label="Diámetro" value={form.diametro ? `${form.diametro} cm` : ''} isTablet={isTablet} />
              <InfoRow label="Copa N-S" value={form.copaNS ? `${form.copaNS} m` : ''} isTablet={isTablet} />
              <InfoRow label="Copa E-O" value={form.copaEO ? `${form.copaEO} m` : ''} isTablet={isTablet} />
              <InfoRow label="Follaje" value={form.follaje ? `${form.follaje}%` : ''} isTablet={isTablet} />
              <InfoRow label="Madurez" value={form.madurez} isTablet={isTablet} />
              <InfoRow label="Floración" value={form.floracion} isTablet={isTablet} />
              <InfoRow label="Fructificación" value={form.fructificacion} isTablet={isTablet} />
              <InfoRow label="Rectitud" value={form.rectitud} isTablet={isTablet} />
              <InfoRow label="Espacio Crecimiento" value={form.espacioCrec} isTablet={isTablet} />
            </View>
            <View style={styles.divider} />
          </View>
          <View style={styles.sectionContainer}>
            <SectionHeader title="Estado Fitosanitario" icon="health-and-safety" isTablet={isTablet} />
            <View style={gridStyle}>
              <InfoRow label="Raíz" value={form.fitosanitario?.raiz} isTablet={isTablet} />
              <InfoRow label="Fuste" value={form.fitosanitario?.fuste} isTablet={isTablet} />
              <InfoRow label="Corteza" value={form.fitosanitario?.corteza} isTablet={isTablet} />
              <InfoRow label="Ramas" value={form.fitosanitario?.ramas} isTablet={isTablet} />
              <InfoRow label="Hojas" value={form.fitosanitario?.hojas} isTablet={isTablet} />
              <InfoRow label="Copa" value={form.fitosanitario?.copa} isTablet={isTablet} />
              <InfoRow label="Cima" value={form.fitosanitario?.cima} isTablet={isTablet} />
            </View>
            <View style={styles.divider} />
          </View>
          <View style={styles.sectionContainer}>
            <SectionHeader title="Enfermedades y Plagas" icon="bug-report" isTablet={isTablet} />
            <View style={gridStyle}>
              <InfoRow label="Enfermedades" value={form.enfermedades} isTablet={isTablet} />
              <InfoRow label="Tipo Enfermedad" value={form.tipoEnfermedad} isTablet={isTablet} />
              <InfoRow label="Ubicación Enfermedades" value={form.ubicEnfermedades} isTablet={isTablet} />
              <InfoRow label="Plagas" value={form.plagas} isTablet={isTablet} />
              <InfoRow label="Ubicación Plagas" value={form.ubicPlagas} isTablet={isTablet} />
            </View>
            <View style={styles.divider} />
          </View>
          <View style={styles.sectionContainer}>
            <SectionHeader title="Problemas Físicos" icon="report-problem" isTablet={isTablet} />
            <View style={gridStyle}>
              <InfoRow label="Problemas Físicos" value={form.problemasFisicos} isTablet={isTablet} />
            </View>
            <View style={styles.divider} />
          </View>
          <View style={styles.sectionContainer}>
            <SectionHeader title="Riesgos Potenciales" icon="warning" isTablet={isTablet} />
            <View style={gridStyle}>
              <InfoRow label="Caída de ramas" value={form.riesgos?.caida} isTablet={isTablet} />
              <InfoRow label="Afect. Construcciones" value={form.riesgos?.construcciones} isTablet={isTablet} />
              <InfoRow label="Interf. Circulación" value={form.riesgos?.circulacion} isTablet={isTablet} />
              <InfoRow label="Interf. Redes Aéreas" value={form.riesgos?.redesAereas} isTablet={isTablet} />
              <InfoRow label="Daño por Raíces" value={form.riesgos?.danoRaices} isTablet={isTablet} />
              <InfoRow label="Otros Riesgos" value={form.riesgos?.otros} isTablet={isTablet} />
            </View>
            <View style={styles.divider} />
          </View>
          <View style={styles.sectionContainer}>
            <SectionHeader title="Acciones Recomendadas" icon="build" isTablet={isTablet} />
            <View style={gridStyle}>
              <InfoRow label="Acciones" value={form.acciones} isTablet={isTablet} />
            </View>
          </View>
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
    marginBottom: spacing.sm,
    width: '100%',
    backgroundColor: colors.primary.green,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
  },
  iconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  sectionTitle: {
    ...globalTextStyles.heading3,
    color: colors.text.dark,
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
  },
  infoRow: {
    backgroundColor: colors.secondary.lightOverlay,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 1,
    gap: spacing.xs,
    minHeight: 50,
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