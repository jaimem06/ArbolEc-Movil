/* eslint-disable react-native/no-inline-styles */
import React from 'react';
import { View, Text, Image, ScrollView, StyleSheet, ViewStyle } from 'react-native';
import { globalTextStyles, colors, spacing, borderRadius, shadows } from '@styles/theme';
import { RegisterTreeForm } from '../types';
import { MaterialIcons } from '@expo/vector-icons';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

interface StepReviewProps {
  form: RegisterTreeForm;
}

const InfoRow = ({ label, value, isTablet }: { label: string; value: string | undefined, isTablet?: boolean }) => (
  <View style={[styles.infoRow, isTablet && { width: '50%', paddingRight: spacing.md }]}>
    <Text style={[styles.label, isTablet && { fontSize: 20, fontWeight: 'bold' }]}>{label}:</Text>
    <Text style={[styles.value, isTablet && { fontSize: 20 }]}>{value || ''}</Text>
  </View>
);

const SectionHeader = ({ title, icon, isTablet }: { title: string; icon: keyof typeof MaterialIcons.glyphMap; isTablet?: boolean }) => (
  <View style={styles.sectionHeader}>
    <View style={[styles.iconContainer, isTablet && { width: 50, height: 50 }]}>
      <MaterialIcons name={icon} size={isTablet ? 30 : 18} color={colors.primary.green} />
    </View>
    <Text style={[styles.sectionTitle, isTablet && { fontSize: 22 }]}>{title}</Text>
  </View>
);

export default function StepReview({ form }: StepReviewProps) {
  const { isTablet } = useScreenDimensions();
  const gridStyle: ViewStyle = {
    flexDirection: isTablet ? 'row' : 'column',
    flexWrap: isTablet ? 'wrap' : 'nowrap',
  };

  return (
    <View style={{ flex: 1, gap: spacing.lg }}>
      <View style={styles.headerContainer}>
        <View style={[styles.warningContainer, isTablet && styles.warningContainerTablet]}>
          <SectionHeader title='' icon="info-outline" isTablet={isTablet} />
          <Text style={[globalTextStyles.bodySmall, isTablet ? { fontSize: 26, textAlign: 'justify', color: colors.text.white, flex: 1, padding: spacing.sm } : { textAlign: 'justify', color: colors.text.white, flex: 1, padding: spacing.sm }]}>
            Por favor antes de enviar revisar que todos los datos sean correctos para hacer el registro del arbol.
          </Text>
        </View>
      </View>

      <View style={styles.cardContainer}>
        <View style={styles.glassBackground} />
        <View style={styles.cardContent}>

          {/* Fotografías */}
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

          {/* Ubicación */}
          <View style={styles.sectionContainer}>
            <SectionHeader title="Ubicación" icon="location-on" isTablet={isTablet} />
            <View style={gridStyle}>
              <InfoRow label="Parroquia" value={form.parroquia} isTablet={isTablet} />
              <InfoRow label="Sector/Sitio" value={form.sitio} isTablet={isTablet} />
              <InfoRow label="Tipo de Sitio" value={form.tipoSitio} isTablet={isTablet} />
              <InfoRow label="Latitud" value={form.lat} isTablet={isTablet} />
              <InfoRow label="Longitud" value={form.lng} isTablet={isTablet} />
              <InfoRow label="Altitud" value={form.altitud ? `${form.altitud} msnm` : ''} isTablet={isTablet} />
            </View>
            <View style={styles.divider} />
          </View>

          {/* Información General */}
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

          {/* Medidas */}
          <View style={styles.sectionContainer}>
            <SectionHeader title="Medidas" icon="straighten" isTablet={isTablet} />
            <View style={gridStyle}>
              <InfoRow label="Altura Total" value={form.alturaTotal ? `${form.alturaTotal} m` : ''} isTablet={isTablet} />
              <InfoRow label="Altura Comercial" value={form.alturaComercial ? `${form.alturaComercial} m` : ''} isTablet={isTablet} />
              <InfoRow label="Diámetro" value={form.diametro ? `${form.diametro} cm` : ''} isTablet={isTablet} />
              <InfoRow label="Follaje" value={form.follaje} isTablet={isTablet} />
              <InfoRow label="Rectitud" value={form.rectitud} isTablet={isTablet} />
              <InfoRow label="Espacio Crecimiento" value={form.espacioCrec} isTablet={isTablet} />
            </View>
            <View style={styles.divider} />
          </View>

          {/* Estado Fitosanitario */}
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
              <InfoRow label="Enfermedades" value={form.enfermedades} isTablet={isTablet} />
              <InfoRow label="Tipo Enfermedad" value={form.tipoEnfermedad} isTablet={isTablet} />
              <InfoRow label="Plagas" value={form.plagas} isTablet={isTablet} />
            </View>
            <View style={styles.divider} />
          </View>

          {/* Riesgos */}
          <View style={styles.sectionContainer}>
            <SectionHeader title="Riesgos" icon="warning" isTablet={isTablet} />
            <View style={gridStyle}>
              <InfoRow label="Caída de ramas" value={form.riesgos?.caida} isTablet={isTablet} />
              <InfoRow label="Interf. Construcciones" value={form.riesgos?.construcciones} isTablet={isTablet} />
              <InfoRow label="Interf. Circulación" value={form.riesgos?.circulacion} isTablet={isTablet} />
              <InfoRow label="Interf. Redes Aéreas" value={form.riesgos?.redesAereas} isTablet={isTablet} />
              <InfoRow label="Daño Raíces" value={form.riesgos?.danoRaices} isTablet={isTablet} />
            </View>
          </View>
        </View>
      </View>
    </View >
  );
}

const styles = StyleSheet.create({
  cardContainer: {
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
    marginVertical: spacing.sm,
    borderWidth: 1.5,
    borderColor: 'rgba(160, 230, 126, 0.4)',
    shadowColor: colors.primary.dark,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 6,
  },
  glassBackground: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.primary.dark,
    opacity: 0.80,
  },
  cardContent: {
    padding: spacing.md,
    position: 'relative',
    zIndex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  sectionContainer: {
    marginBottom: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  iconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  sectionTitle: {
    ...globalTextStyles.heading3,
    color: colors.primary.green,
    fontSize: 16,
    fontWeight: '700',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  label: {
    ...globalTextStyles.bodyMedium,
    color: colors.text.secondary,
    flex: 1,
  },
  value: {
    ...globalTextStyles.bodyMedium,
    color: colors.text.primary,
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
  },
  headerContainer: {
    marginBottom: spacing.xs,
    alignItems: 'center',
  },
  warningContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary.medium,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginTop: spacing.sm,
  },
  warningContainerTablet: {
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
    marginVertical: spacing.sm,
    borderWidth: 1.5,
    borderColor: 'rgba(160, 230, 126, 0.4)',
    shadowColor: colors.primary.dark,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 6,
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
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    marginTop: spacing.sm,
  },
});
