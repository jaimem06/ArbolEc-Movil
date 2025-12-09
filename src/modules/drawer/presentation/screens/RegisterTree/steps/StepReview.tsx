import React from 'react';
import { View, Text, Image, ScrollView, StyleSheet } from 'react-native';
import SectionCard from '../components/SectionCard';
import { globalTextStyles, colors, spacing } from '@styles/theme';
import { RegisterTreeForm } from '../types';

interface StepReviewProps {
  form: RegisterTreeForm;
}

const InfoRow = ({ label, value }: { label: string; value: string | undefined }) => (
  <View style={styles.infoRow}>
    <Text style={styles.label}>{label}:</Text>
    <Text style={styles.value}>{value || ''}</Text>
  </View>
);

export default function StepReview({ form }: StepReviewProps) {
  return (
    <View style={{ flex: 1, gap: spacing.lg }}>
      <View style={styles.headerContainer}>
        <Text style={[globalTextStyles.heading3, { color: colors.primary.green, textAlign: 'center' }]}>
          Resumen del Registro
        </Text>
        <Text style={[globalTextStyles.bodySmall, { textAlign: 'center', marginTop: spacing.xs, color: colors.text.secondary }]}>
          Por favor revisa que todos los datos sean correctos antes de enviar el reporte.
        </Text>
      </View>

      {/* Fotografías */}
      {(form.photoUris && form.photoUris.length > 0) && (
        <SectionCard title="Fotografías" icon="camera-alt">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
            {form.photoUris.map((uri, index) => (
              <Image key={index} source={{ uri }} style={styles.thumbnail} />
            ))}
          </ScrollView>
        </SectionCard>
      )}

      {/* Ubicación */}
      <SectionCard title="Ubicación" icon="location-on">
        <InfoRow label="Parroquia" value={form.parroquia} />
        <InfoRow label="Sector/Sitio" value={form.sitio} />
        <InfoRow label="Tipo de Sitio" value={form.tipoSitio} />
        <InfoRow label="Latitud" value={form.lat} />
        <InfoRow label="Longitud" value={form.lng} />
        <InfoRow label="Altitud" value={form.altitud ? `${form.altitud} msnm` : ''} />
      </SectionCard>

      {/* Información General */}
      <SectionCard title="Información General" icon="nature">
        <InfoRow label="Familia" value={form.familia} />
        <InfoRow label="Especie" value={form.especie} />
        <InfoRow label="Nombre Común" value={form.nombreComun} />
        <InfoRow label="Estado Actual" value={form.estadoActual} />
        <InfoRow label="Estado Registro" value={form.estadoRegistro} />
        <InfoRow label="Colector" value={form.colector} />
        <InfoRow label="Comentarios" value={form.comentario} />
      </SectionCard>

      {/* Medidas */}
      <SectionCard title="Medidas" icon="straighten">
        <InfoRow label="Altura Total" value={form.alturaTotal ? `${form.alturaTotal} m` : ''} />
        <InfoRow label="Altura Comercial" value={form.alturaComercial ? `${form.alturaComercial} m` : ''} />
        <InfoRow label="Diámetro" value={form.diametro ? `${form.diametro} cm` : ''} />
        <InfoRow label="Follaje" value={form.follaje} />
        <InfoRow label="Rectitud" value={form.rectitud} />
        <InfoRow label="Espacio Crecimiento" value={form.espacioCrec} />
      </SectionCard>

      {/* Estado Fitosanitario */}
      <SectionCard title="Estado Fitosanitario" icon="health-and-safety">
        <InfoRow label="Raíz" value={form.fitosanitario?.raiz} />
        <InfoRow label="Fuste" value={form.fitosanitario?.fuste} />
        <InfoRow label="Corteza" value={form.fitosanitario?.corteza} />
        <InfoRow label="Ramas" value={form.fitosanitario?.ramas} />
        <InfoRow label="Hojas" value={form.fitosanitario?.hojas} />
        <InfoRow label="Copa" value={form.fitosanitario?.copa} />
        <InfoRow label="Cima" value={form.fitosanitario?.cima} />
        <InfoRow label="Enfermedades" value={form.enfermedades} />
        <InfoRow label="Tipo Enfermedad" value={form.tipoEnfermedad} />
        <InfoRow label="Plagas" value={form.plagas} />
      </SectionCard>

      {/* Riesgos */}
      <SectionCard title="Riesgos" icon="warning">
        <InfoRow label="Caída de ramas" value={form.riesgos?.caida} />
        <InfoRow label="Interf. Construcciones" value={form.riesgos?.construcciones} />
        <InfoRow label="Interf. Circulación" value={form.riesgos?.circulacion} />
        <InfoRow label="Interf. Redes Aéreas" value={form.riesgos?.redesAereas} />
        <InfoRow label="Daño Raíces" value={form.riesgos?.danoRaices} />
      </SectionCard>
    </View>
  );
}

const styles = StyleSheet.create({
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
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
  },
  thumbnail: {
    width: 80,
    height: 80,
    borderRadius: spacing.sm,
    borderWidth: 1,
    borderColor: colors.primary.green,
  },
});
