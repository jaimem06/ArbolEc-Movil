import React, { memo, useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, LayoutAnimation, ScrollView } from 'react-native';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { borderRadius, spacing } from '@styles/theme';
import RemotePhoto from '@components/RemotePhoto/RemotePhoto';
import PhotoViewerModal from '@components/photoEditing/PhotoViewerModal';
import { treePhotoVariantUri } from '@utils/treePhotoUrl';
import type { TreeDataItem } from '../data/treeListService';
import type { TreeRecordDetailFields } from '../../RegisterTree/utils/mapFormToRecordFields';
import {
  LIST_COLORS,
  STATUS_META,
  formatFullDate,
  formatMeasure,
  formatRelativeDate,
  getCrownDiameter,
  getRiskColor,
  getSyncLabel,
} from './treeListUi';

interface TreeCardProps {
  item: TreeDataItem;
  /** Sin definir, la tarjeta no muestra el botón de editar (p. ej. modo prueba fuera de la sesión). */
  onEdit?: (item: TreeDataItem) => void;
  /** Montar la tarjeta ya desplegada (árbol pedido desde la ficha pública por QR). */
  autoExpand?: boolean;
}

/**
 * Tarjeta del inventario: identidad (nombre común/especie/familia), estado y ubicación arriba; las
 * medidas clave y la sanidad siempre visibles; el resto de atributos al expandir.
 * Memo con comparación por identidad del item: la lista reemplaza el objeto solo si cambia.
 */
function TreeCard({ item, onEdit, autoExpand = false }: TreeCardProps) {
  const [expanded, setExpanded] = useState(autoExpand);
  const status = STATUS_META[item.registrationStatus];
  const riskColor = getRiskColor(item.riskLevel);
  const crown = getCrownDiameter(item);
  const title = item.commonName || item.specieName || 'Especie no identificada';
  const showScientific = Boolean(item.commonName && item.specieName);

  const metrics = [
    { label: 'DAP', value: formatMeasure(item.dap, 'cm') },
    { label: 'Altura', value: formatMeasure(item.ht, 'm') },
    { label: 'Copa', value: formatMeasure(crown, 'm') },
  ];

  const toggle = useCallback(() => {
    LayoutAnimation.configureNext(LayoutAnimation.create(180, 'easeInEaseOut', 'opacity'));
    setExpanded((value) => !value);
  }, []);

  return (
    <View style={[styles.card, !item.alive && styles.cardDead]}>
      <TouchableOpacity activeOpacity={0.85} onPress={toggle} accessibilityRole="button"
        accessibilityLabel={`${title}, código ${item.code ?? 'sin código'}. ${expanded ? 'Contraer' : 'Ver detalles'}`}>
        <View style={styles.headerRow}>
          <View style={[styles.thumb, { borderColor: status.color }]}>
            {item.photoUri ? (
              // Variante `_th` (200 px): la miniatura no baja la foto completa. Con estado de carga
              // y de error (sin conexión) en lugar de un recuadro vacío.
              <RemotePhoto
                uri={item.photoUri}
                variant="th"
                compact
                style={styles.thumbImage}
                contentFit="cover"
                recyclingKey={item.id}
                backgroundColor="transparent"
                tone="light"
                transition={120}
              />
            ) : (
              <MaterialCommunityIcons name={item.alive ? 'tree' : 'tree-outline'} size={26} color={status.color} />
            )}
          </View>

          <View style={styles.identity}>
            <Text style={styles.title} numberOfLines={1}>{title}</Text>
            {showScientific ? (
              <Text style={styles.scientific} numberOfLines={1}>{item.specieName}</Text>
            ) : null}
            <Text style={styles.family} numberOfLines={1}>
              {item.familyName || 'Familia no registrada'}
            </Text>
          </View>

          <View style={[styles.statusPill, { backgroundColor: `${status.color}22`, borderColor: `${status.color}66` }]}>
            <MaterialIcons name={status.icon} size={12} color={status.color} />
            <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.codeChip}>
            <MaterialIcons name="tag" size={12} color={LIST_COLORS.accent} />
            <Text style={styles.codeText} numberOfLines={1}>{item.code || 'Sin código'}</Text>
          </View>
          <View style={styles.location}>
            <MaterialIcons name="place" size={13} color={LIST_COLORS.textMuted} />
            <Text style={styles.locationText} numberOfLines={1}>
              {[item.siteName, item.siteParish].filter(Boolean).join(' · ') || 'Sin ubicación'}
            </Text>
          </View>
        </View>

        <View style={styles.metrics}>
          {metrics.map((metric, index) => (
            <View key={metric.label} style={[styles.metric, index > 0 && styles.metricDivider]}>
              <Text style={[styles.metricValue, !metric.value && styles.metricEmpty]} numberOfLines={1}>
                {metric.value ?? '—'}
              </Text>
              <Text style={styles.metricLabel}>{metric.label}</Text>
            </View>
          ))}
          <View style={[styles.metric, styles.metricDivider]}>
            <Text style={[styles.metricValue, styles.metricText, !item.madurez && styles.metricEmpty]} numberOfLines={1}>
              {item.madurez || '—'}
            </Text>
            <Text style={styles.metricLabel}>Madurez</Text>
          </View>
        </View>

        <View style={styles.tagsRow}>
          {riskColor ? (
            <Tag icon="warning" label={`Riesgo ${item.riskLevel.toLowerCase()}`} color={riskColor} />
          ) : null}
          {item.diseaseCount > 0 ? (
            <Tag icon="coronavirus" label={`${item.diseaseCount} ${item.diseaseCount === 1 ? 'enfermedad' : 'enfermedades'}`} color={LIST_COLORS.danger} />
          ) : null}
          {item.pestCount > 0 ? (
            <Tag icon="bug-report" label={`${item.pestCount} ${item.pestCount === 1 ? 'plaga' : 'plagas'}`} color={LIST_COLORS.warning} />
          ) : null}
          {item.physicalCount > 0 ? (
            <Tag icon="healing" label={`${item.physicalCount} ${item.physicalCount === 1 ? 'daño físico' : 'daños físicos'}`} color={LIST_COLORS.info} />
          ) : null}
          {!item.alive ? <Tag icon="block" label="Muerto" color={LIST_COLORS.textMuted} /> : null}
          {!riskColor && !item.diseaseCount && !item.pestCount && !item.physicalCount && item.alive ? (
            <Tag icon="eco" label="Sin alertas registradas" color={LIST_COLORS.accent} subtle />
          ) : null}
        </View>

        <View style={styles.footer}>
          <View style={styles.footerInfo}>
            <MaterialIcons
              name={item.isLocal ? 'cloud-upload' : 'cloud-done'}
              size={14}
              color={item.isLocal ? LIST_COLORS.local : LIST_COLORS.textSubtle}
            />
            <Text style={[styles.footerText, item.isLocal && { color: LIST_COLORS.local }]} numberOfLines={1}>
              {getSyncLabel(item)} · {formatRelativeDate(item.dateLog)}
            </Text>
          </View>
          {onEdit ? (
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => onEdit(item)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Editar árbol"
            >
              <MaterialIcons name="edit" size={17} color={LIST_COLORS.accent} />
            </TouchableOpacity>
          ) : null}
          <View style={styles.expandButton}>
            <MaterialIcons name={expanded ? 'expand-less' : 'expand-more'} size={20} color={LIST_COLORS.textStrong} />
          </View>
        </View>
      </TouchableOpacity>

      {expanded ? <TreeCardDetails item={item} /> : null}
    </View>
  );
}

const Tag = ({ icon, label, color, subtle }: {
  icon: keyof typeof MaterialIcons.glyphMap; label: string; color: string; subtle?: boolean;
}) => (
  <View style={[styles.tag, { borderColor: `${color}55`, backgroundColor: subtle ? 'transparent' : `${color}1A` }]}>
    <MaterialIcons name={icon} size={11} color={color} />
    <Text style={[styles.tagText, { color }]}>{label}</Text>
  </View>
);

const withUnit = (value: string | undefined, unit: string): string | null =>
  value ? `${value} ${unit}` : null;

type DetailRowTuple = readonly [string, string | null | undefined];

/**
 * Secciones de "Ver detalles": las medidas del espejo (numéricas, ya formateadas) y, debajo, la
 * ficha que el teléfono tiene (`item.detail`): fenología, estado fitosanitario, sanidad, riesgos y
 * acciones. Las filas sin valor no se muestran; una sección sin filas tampoco.
 */
const DETAIL_SECTIONS = (item: TreeDataItem): { title: string; rows: DetailRowTuple[] }[] => {
  const d: TreeRecordDetailFields = item.detail ?? {};
  return [
    {
      title: 'Dendrometría',
      rows: [
        ['Circunferencia (CAP)', formatMeasure(item.cap, 'cm')],
        ['Altura comercial', formatMeasure(item.hc, 'm')],
        ['Copa N-S', formatMeasure(item.copaNS, 'm')],
        ['Copa E-O', formatMeasure(item.copaEW, 'm')],
        ['Bifurcaciones', item.bifurcaciones !== null ? String(item.bifurcaciones) : null],
        ['Inclinación', item.inclArbol !== null ? `${item.inclArbol}°` : null],
        ['Compensación inclinación', withUnit(d.compInclArbol, 'm')],
        ['Rectitud del fuste', item.fusteRectitud || null],
        ['Espaciamiento', item.espaciamiento || null],
        ['Biomasa', formatMeasure(item.biomass, 'kg')],
      ],
    },
    {
      title: 'Fenología',
      rows: [
        ['Follaje', withUnit(d.follaje, '%')],
        ['Floración', d.floracion],
        ['Fructificación', d.fructificacion],
      ],
    },
    {
      title: 'Estado fitosanitario',
      rows: [
        ['Raíz', d.fitoRaiz],
        ['Fuste', d.fitoFuste],
        ['Corteza', d.fitoCorteza],
        ['Ramas', d.fitoRamas],
        ['Hojas', d.fitoHojas],
        ['Copa', d.fitoCopa],
        ['Cima', d.fitoCima],
      ],
    },
    {
      title: 'Sanidad',
      rows: [
        ['Tipo de enfermedad', d.tipoEnfermedad],
        ['Enfermedades', d.enfermedades],
        ['Ubicación de enfermedades', d.ubicEnfermedades],
        ['Plagas', d.plagas],
        ['Ubicación de plagas', d.ubicPlagas],
        ['Problemas físicos', d.problemasFisicos],
      ],
    },
    {
      title: 'Riesgos potenciales',
      rows: [
        ['Nivel general', d.nivelRiesgoGeneral || item.riskLevel || null],
        ['Caída de ramas', d.riesgoCaida],
        ['Afectación a construcciones', d.riesgoConstrucciones],
        ['Interferencia en circulación', d.riesgoCirculacion],
        ['Interferencia en redes aéreas', d.riesgoRedesAereas],
        ['Daño por raíces', d.riesgoDanoRaices],
        ['Otros riesgos', d.riesgoOtros],
      ],
    },
    {
      title: 'Acciones recomendadas',
      rows: [['Acciones', d.acciones]],
    },
    {
      title: 'Ubicación',
      rows: [
        ['Sitio', item.siteName || null],
        ['Sección', item.siteSection || null],
        ['Parroquia', item.siteParish || null],
        ['Eje verde', d.ejeVerde],
        ['Emplazamiento', d.emplazamiento],
        ['Referencia', d.referencia_ubicacion],
        ['Coordenadas', item.lat !== null && item.lng !== null ? `${item.lat.toFixed(6)}, ${item.lng.toFixed(6)}` : null],
        ['Altitud', withUnit(d.altitud, 'msnm')],
      ],
    },
    {
      title: 'Registro',
      rows: [
        ['Fecha', formatFullDate(item.dateLog)],
        ['Prioridad de atención', item.priority || null],
        ['Estado', getSyncLabel(item)],
      ],
    },
  ];
};

const GALLERY_TILE = 96;

/**
 * Galería al expandir: miniaturas `_th` (200 px, unos KB cada una) que ya pueden estar en la caché
 * del disco; al tocar se abre el visor con la variante `_md` (800 px), nunca la foto de 1920 px.
 * Sin conexión, las fotos no cacheadas muestran su estado de error con reintento.
 */
const TreeCardGallery = ({ uris, treeId }: { uris: string[]; treeId: string }) => {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const viewerUris = uris.map((uri) => treePhotoVariantUri(uri, 'md'));
  return (
    <View style={styles.detailSection}>
      <Text style={styles.detailTitle}>Fotos ({uris.length})</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.gallery}>
        {uris.map((uri, index) => (
          <TouchableOpacity
            key={`${uri}-${index}`}
            activeOpacity={0.85}
            onPress={() => setViewerIndex(index)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Foto ${index + 1} de ${uris.length}`}
          >
            <RemotePhoto
              uri={uri}
              variant="th"
              compact
              style={styles.galleryTile}
              recyclingKey={`${treeId}-${index}`}
              backgroundColor={LIST_COLORS.surface}
              tone="light"
            />
          </TouchableOpacity>
        ))}
      </ScrollView>
      {viewerIndex !== null ? (
        <PhotoViewerModal
          visible
          uris={viewerUris}
          index={viewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      ) : null}
    </View>
  );
};

const TreeCardDetails = ({ item }: { item: TreeDataItem }) => (
  <View style={styles.details}>
    {item.photoUris?.length ? <TreeCardGallery uris={item.photoUris} treeId={item.id} /> : null}
    {DETAIL_SECTIONS(item).map((section) => {
      const rows = section.rows.filter(([, value]) => Boolean(value));
      if (rows.length === 0) return null;
      return (
        <View key={section.title} style={styles.detailSection}>
          <Text style={styles.detailTitle}>{section.title}</Text>
          <View style={styles.detailGrid}>
            {rows.map(([label, value]) => (
              <View key={label} style={[styles.detailItem, String(value).length > 40 && styles.detailItemWide]}>
                <Text style={styles.detailLabel}>{label}</Text>
                <Text style={styles.detailValue}>{value}</Text>
              </View>
            ))}
          </View>
        </View>
      );
    })}
    {item.commit ? (
      <View style={styles.observation}>
        <MaterialIcons name="notes" size={14} color={LIST_COLORS.accent} />
        <Text style={styles.observationText}>{item.commit}</Text>
      </View>
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    backgroundColor: LIST_COLORS.cardBg,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: LIST_COLORS.cardBorder,
    padding: spacing.md,
    overflow: 'hidden',
  },
  cardDead: {
    opacity: 0.8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    backgroundColor: LIST_COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  identity: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    color: LIST_COLORS.textStrong,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  scientific: {
    color: LIST_COLORS.accent,
    fontSize: 13,
    fontStyle: 'italic',
    fontWeight: '600',
    marginTop: 1,
  },
  family: {
    color: LIST_COLORS.textMuted,
    fontSize: 12,
    marginTop: 1,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  codeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(160, 230, 126, 0.1)',
    maxWidth: '48%',
  },
  codeText: {
    color: LIST_COLORS.accent,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  location: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minWidth: 0,
  },
  locationText: {
    flex: 1,
    color: LIST_COLORS.textMuted,
    fontSize: 12,
  },
  metrics: {
    flexDirection: 'row',
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.base,
    backgroundColor: LIST_COLORS.surface,
  },
  metric: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  metricDivider: {
    borderLeftWidth: 1,
    borderLeftColor: LIST_COLORS.divider,
  },
  metricValue: {
    color: LIST_COLORS.textStrong,
    fontSize: 14,
    fontWeight: '800',
  },
  metricText: {
    fontSize: 12,
  },
  metricEmpty: {
    color: LIST_COLORS.textSubtle,
    fontWeight: '600',
  },
  metricLabel: {
    color: LIST_COLORS.textSubtle,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: spacing.md,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: borderRadius.full,
    borderWidth: 1,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: LIST_COLORS.divider,
  },
  footerInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minWidth: 0,
  },
  footerText: {
    flex: 1,
    color: LIST_COLORS.textSubtle,
    fontSize: 11,
    fontWeight: '500',
  },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(160, 230, 126, 0.12)',
  },
  expandButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: LIST_COLORS.surfaceStrong,
  },
  details: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: LIST_COLORS.divider,
    gap: spacing.md,
  },
  detailSection: {
    gap: spacing.sm,
  },
  detailTitle: {
    color: LIST_COLORS.accent,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  detailGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.sm,
  },
  detailItem: {
    width: '50%',
    paddingRight: spacing.sm,
  },
  detailItemWide: {
    width: '100%',
  },
  gallery: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  galleryTile: {
    width: GALLERY_TILE,
    height: GALLERY_TILE,
    borderRadius: borderRadius.base,
    borderWidth: 1,
    borderColor: LIST_COLORS.cardBorder,
  },
  detailLabel: {
    color: LIST_COLORS.textSubtle,
    fontSize: 11,
  },
  detailValue: {
    color: LIST_COLORS.textStrong,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 1,
  },
  observation: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: borderRadius.base,
    backgroundColor: LIST_COLORS.surface,
  },
  observationText: {
    flex: 1,
    color: LIST_COLORS.textMuted,
    fontSize: 13,
    lineHeight: 19,
    fontStyle: 'italic',
  },
});

export default memo(TreeCard);
