import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, shadows } from '@styles/theme';
import { TreeDataItem } from '../data/treeListService';

interface TreeCardProps {
  item: TreeDataItem;
  onPress?: () => void;
  onEdit?: (item: TreeDataItem) => void;
}

const TreeCard = React.memo(({ item, onPress, onEdit }: TreeCardProps) => {
  const [expanded, setExpanded] = useState(false);

  // `!!` obligatorio: physicalIssues es string y isLocal llega como 0/1 desde SQL (el `sql<boolean>` del
  // servicio solo es una aserción de tipo, no convierte). Sin coerción, `{'' && ...}` o `{0 && ...}`
  // devuelven '' / 0 y React Native los intenta pintar como texto suelto → "Text strings must be
  // rendered within a <Text> component".
  const hasIssues = item.diseaseIssues > 0 || item.pestIssues > 0 || !!item.physicalIssues;

  return (
    <View style={[
        styles.cardWrapper, 
        { borderLeftColor: !item.isLocal ? colors.primary.green : colors.status.warning }
    ]}>
      <TouchableOpacity
        style={styles.container}
        onPress={() => {
          if (onPress) onPress();
          else setExpanded(!expanded);
        }}
        activeOpacity={0.8}
      >
        {/* Centro: Información principal */}
        <View style={styles.centerCol}>
          <View style={styles.headerRow}>
            <Text style={styles.familyName} numberOfLines={1}>
              {item.familyName || 'Familia no registrada'}
            </Text>
            {!!item.isLocal && (
              <View style={styles.localBadge}>
                <Text style={styles.localBadgeText}>Local</Text>
              </View>
            )}
          </View>

          <Text style={styles.specie} numberOfLines={1}>
            {item.specieName || 'Especie no identificada'}
          </Text>

          <View style={styles.infoRow}>
            <View style={styles.codeBadge}>
              <Text style={styles.codeBadgeText}>{item.code}</Text>
            </View>
            <View style={styles.locationRow}>
              <MaterialIcons name="location-on" size={12} color={colors.primary.green} />
              <Text style={styles.locationText} numberOfLines={1}>
                {item.siteName}
              </Text>
            </View>
          </View>

          {/* Comentario/observación visible sin expandir (al expandir se ve completo abajo). */}
          {!expanded && !!item.commit && (
            <View style={styles.cardCommentRow}>
              <MaterialIcons name="notes" size={12} color={colors.text.medium} />
              <Text style={styles.cardCommentText} numberOfLines={2}>
                {item.commit}
              </Text>
            </View>
          )}
        </View>

        {/* Derecha: Métricas y acciones */}
        <View style={styles.rightCol}>
          <View style={styles.metrics}>
            <View style={styles.metricItem}>
              <Text style={styles.metricValue}>{item.dap || '0'}</Text>
              <Text style={styles.metricLabel}>DAP</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metricItem}>
              <Text style={styles.metricValue}>{item.ht || '0'}</Text>
              <Text style={styles.metricLabel}>HT</Text>
            </View>
          </View>

          <View style={styles.actionRow}>
            {onEdit && (
              <TouchableOpacity
                style={styles.editButton}
                onPress={() => onEdit(item)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <MaterialIcons name="edit" size={18} color={colors.primary.green} />
              </TouchableOpacity>
            )}
            <View style={styles.expandCircle}>
              <MaterialIcons 
                name={expanded ? "expand-less" : "expand-more"} 
                size={22} 
                color={colors.primary.dark} 
              />
            </View>
          </View>
        </View>
      </TouchableOpacity>

      {/* Detalles expandidos */}
      {expanded && (
        <View style={styles.expandedContent}>
          <View style={styles.detailGrid}>
            <DetailItem label="Nombre Común" value={item.pseudonym} icon="label" />
            <DetailItem label="Familia" value={item.familyName} icon="account-tree" />
            <DetailItem label="Altura Comercial" value={`${item.hc || '0'} m`} icon="straighten" />
            <DetailItem label="Madurez" value={item.madurez} icon="hourglass-empty" />
            <DetailItem label="Copa N-S" value={`${item.copaNS || '0'} m`} icon="aspect-ratio" />
            <DetailItem label="Copa E-O" value={`${item.copaEW || '0'} m`} icon="aspect-ratio" />
            <DetailItem label="Rectitud" value={item.fusteRectitud} icon="linear-scale" />
            <DetailItem label="Bifurcaciones raíz" value={`${item.bifurcaciones ?? 0}`} icon="call-split" />
            <DetailItem label="Inclinación Fuste" value={`${item.inclArbol ?? 0}°`} icon="signal-cellular-null" />
            <DetailItem label="Comp. Inclinación" value={`${item.compInclArbol ?? 0}`} icon="compare-arrows" />
            <DetailItem label="Espaciamiento" value={item.espaciamiento} icon="space-bar" />
            <DetailItem label="Parroquia" value={item.siteParish} icon="map" />
            <DetailItem label="Sección" value={item.siteSection} icon="grid-view" />
            <DetailItem 
                label="Riesgo" 
                value={item.riskIssues} 
                highlight={item.riskIssues === 'Alto'} 
                icon="warning" 
            />
            <DetailItem label="Ponderación" value={item.weighing} icon="balance" />
          </View>

          {hasIssues && (
            <View style={styles.issuesContainer}>
              <Text style={styles.issuesTitle}>Alertas Fitosanitarias:</Text>
              <View style={styles.issuesList}>
                {item.diseaseIssues > 0 && <IssueBadge label="Enfermedades" count={item.diseaseIssues} type="error" />}
                {item.pestIssues > 0 && <IssueBadge label="Plagas" count={item.pestIssues} type="warning" />}
                {/* Con descripción: el badge "Físicos" solo no dice QUÉ problema tiene el árbol. */}
                {!!item.physicalIssues && <IssueBadge label={`Físicos: ${item.physicalIssues}`} type="info" />}
              </View>
            </View>
          )}

          {!!item.commit && (
            <View style={styles.observationArea}>
              <View style={styles.observationHeader}>
                <MaterialIcons name="notes" size={14} color={colors.primary.green} />
                <Text style={styles.detailLabel}>Observaciones</Text>
              </View>
              <Text style={styles.observationText}>{item.commit}</Text>
            </View>
          )}

          <View style={styles.footer}>
            <Text style={styles.dateText}>
              Registrado el: {item.dateLog ? new Date(item.dateLog).toLocaleDateString() : 'N/D'}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
});

const DetailItem = ({ label, value, highlight, icon }: { label: string, value?: string | null, highlight?: boolean, icon: any }) => (
  <View style={styles.detailItem}>
    <View style={styles.detailHeader}>
      <MaterialIcons name={icon} size={12} color={colors.primary.green} />
      <Text style={styles.detailLabel}>{label}</Text>
    </View>
    <Text style={[styles.detailValue, highlight && { color: colors.status.error }]}>{value || 'N/D'}</Text>
  </View>
);

const IssueBadge = ({ label, count, type }: { label: string, count?: number, type: 'error' | 'warning' | 'info' }) => {
  const bgColor = type === 'error' ? 'rgba(231, 76, 60, 0.15)' : type === 'warning' ? 'rgba(255, 152, 0, 0.15)' : 'rgba(33, 150, 243, 0.15)';
  const textColor = type === 'error' ? '#E74C3C' : type === 'warning' ? '#FF9800' : '#2196F3';
  const borderColor = type === 'error' ? 'rgba(231, 76, 60, 0.3)' : type === 'warning' ? 'rgba(255, 152, 0, 0.3)' : 'rgba(33, 150, 243, 0.3)';

  return (
    <View style={[styles.issueBadge, { backgroundColor: bgColor, borderColor: borderColor }]}>
      <Text style={[styles.issueBadgeText, { color: textColor }]}>
        {label}{count ? `: ${count}` : ''}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  cardWrapper: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.primary.dark,
    borderRadius: borderRadius.lg,
    borderLeftWidth: 5,
    overflow: 'hidden',
    ...shadows.md,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
  },
  centerCol: {
    flex: 1,
    justifyContent: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: 2,
  },
  familyName: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.text.white,
    letterSpacing: 0.5,
  },
  localBadge: {
    backgroundColor: colors.primary.green,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  localBadgeText: {
    fontSize: 9,
    color: colors.primary.dark,
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  specie: {
    fontSize: 14,
    color: colors.primary.green,
    fontStyle: 'italic',
    fontWeight: '700',
    marginBottom: 8,
    opacity: 0.9,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  codeBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  codeBadgeText: {
    fontSize: 11,
    color: colors.text.primary,
    fontWeight: 'bold',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationText: {
    fontSize: 12,
    color: colors.text.secondary,
    fontWeight: '500',
  },
  cardCommentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    marginTop: 6,
  },
  cardCommentText: {
    flex: 1,
    fontSize: 12,
    color: colors.text.medium,
    fontStyle: 'italic',
    lineHeight: 16,
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: spacing.sm,
    marginLeft: spacing.sm,
  },
  metrics: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.sm,
    paddingHorizontal: 6,
    paddingVertical: 4,
    ...shadows.sm,
  },
  metricItem: {
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '900',
    color: colors.primary.dark,
  },
  metricLabel: {
    fontSize: 8,
    color: colors.primary.light,
    textTransform: 'uppercase',
    fontWeight: '800',
  },
  metricDivider: {
    width: 1,
    height: 18,
    backgroundColor: 'rgba(30, 59, 79, 0.2)',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  editButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    padding: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  expandCircle: {
    backgroundColor: colors.primary.green,
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.sm,
  },
  expandedContent: {
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  detailGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  detailItem: {
    width: '46%',
    marginBottom: spacing.sm,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  detailLabel: {
    fontSize: 10,
    color: colors.primary.green,
    textTransform: 'uppercase',
    fontWeight: '800',
    opacity: 0.8,
  },
  detailValue: {
    fontSize: 14,
    color: colors.text.white,
    fontWeight: '700',
  },
  issuesContainer: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  issuesTitle: {
    fontSize: 12,
    color: colors.text.white,
    fontWeight: 'bold',
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  issuesList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  issueBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  issueBadgeText: {
    fontSize: 11,
    fontWeight: '900',
  },
  observationArea: {
    marginTop: spacing.lg,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  observationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  observationText: {
    fontSize: 13,
    color: colors.text.primary,
    fontStyle: 'italic',
    lineHeight: 20,
    fontWeight: '500',
  },
  footer: {
    marginTop: spacing.lg,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'flex-end',
  },
  dateText: {
    fontSize: 11,
    color: colors.text.tertiary,
    fontWeight: '600',
  },
});
export default TreeCard;
