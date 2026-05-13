import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius } from '@styles/theme';
import { TreeDataItem } from '../data/treeListService';

interface TreeCardProps {
  item: TreeDataItem;
  onPress?: () => void;
  onEdit?: (item: TreeDataItem) => void;
}

const TreeCard = React.memo(({ item, onPress, onEdit }: TreeCardProps) => {
  const [expanded, setExpanded] = useState(false);

  const hasIssues = item.diseaseIssues > 0 || item.pestIssues > 0 || item.physicalIssues;

  return (
    <View style={styles.cardWrapper}>
      <TouchableOpacity
        style={styles.container}
        onPress={() => {
          if (onPress) onPress();
          else setExpanded(!expanded);
        }}
        activeOpacity={0.8}
      >
        {/* Lado izquierdo: Icono y estado */}
        <View style={styles.leftCol}>
          <View style={[
            styles.iconCircle,
            { backgroundColor: item.treeVerified ? `${colors.primary.green}1F` : 'rgba(255,255,255,0.05)' }
          ]}>
            <MaterialIcons
              name="park"
              size={24}
              color={item.treeVerified ? colors.primary.green : colors.text.secondary}
            />
          </View>
          <View style={styles.statusIndicator}>
            <View style={[
              styles.statusDot,
              { backgroundColor: item.treeVerified ? colors.primary.green : '#E67E22' }
            ]} />
          </View>
        </View>

        {/* Centro: Información principal */}
        <View style={styles.centerCol}>
          <Text style={styles.code} numberOfLines={1}>{item.code}</Text>
          <Text style={styles.specie} numberOfLines={1}>{item.specieName || 'Especie no identificada'}</Text>
          <View style={styles.locationRow}>
            <MaterialIcons name="location-on" size={12} color={colors.text.tertiary} />
            <Text style={styles.locationText} numberOfLines={1}>
              {item.siteName} {item.siteSection ? `· Secc. ${item.siteSection}` : ''}
            </Text>
          </View>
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

          {onEdit && (
            <TouchableOpacity
              style={styles.editButton}
              onPress={() => onEdit(item)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <MaterialIcons name="edit" size={18} color={colors.primary.green} />
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>

      {/* Detalles expandidos */}
      {expanded && (
        <View style={styles.expandedContent}>
          <View style={styles.detailGrid}>
            <DetailItem label="Nombre Común" value={item.pseudonym} />
            <DetailItem label="Familia" value={item.familyName} />
            <DetailItem label="Altura Comercial" value={`${item.hc || '0'} m`} />
            <DetailItem label="Estado Vital" value={item.alive ? 'Vivo' : 'Muerto'} />
            <DetailItem label="Madurez" value={item.madurez} />
            <DetailItem label="Riesgo" value={item.riskIssues} highlight={item.riskIssues === 'Alto'} />
          </View>

          {hasIssues && (
            <View style={styles.issuesContainer}>
              <Text style={styles.issuesTitle}>Problemas Detectados:</Text>
              <View style={styles.issuesList}>
                {item.diseaseIssues > 0 && <IssueBadge label="Enfermedades" count={item.diseaseIssues} />}
                {item.pestIssues > 0 && <IssueBadge label="Plagas" count={item.pestIssues} />}
                {item.physicalIssues && <IssueBadge label="Físicos" />}
              </View>
            </View>
          )}

          {item.commit && (
            <View style={styles.observationArea}>
              <Text style={styles.detailLabel}>Observaciones:</Text>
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

const DetailItem = ({ label, value, highlight }: { label: string, value?: string | null, highlight?: boolean }) => (
  <View style={styles.detailItem}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text style={[styles.detailValue, highlight && { color: '#E74C3C' }]}>{value || 'N/D'}</Text>
  </View>
);

const IssueBadge = ({ label, count }: { label: string, count?: number }) => (
  <View style={styles.issueBadge}>
    <Text style={styles.issueBadgeText}>
      {label}{count ? `: ${count}` : ''}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  cardWrapper: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: 'rgba(30, 59, 79, 0.75)',
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    overflow: 'hidden',
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
  },
  leftCol: {
    alignItems: 'center',
    marginRight: spacing.md,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusIndicator: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#1E3B4F',
    padding: 2,
    borderRadius: 10,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  centerCol: {
    flex: 1,
    justifyContent: 'center',
  },
  code: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.text.white,
    marginBottom: 2,
  },
  specie: {
    fontSize: 13,
    color: colors.primary.green,
    fontStyle: 'italic',
    marginBottom: 4,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationText: {
    fontSize: 11,
    color: colors.text.secondary,
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  metrics: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: borderRadius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  metricItem: {
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: 'bold',
    color: colors.text.white,
  },
  metricLabel: {
    fontSize: 9,
    color: colors.text.tertiary,
    textTransform: 'uppercase',
  },
  metricDivider: {
    width: 1,
    height: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  editButton: {
    backgroundColor: 'rgba(160, 230, 126, 0.1)',
    padding: 6,
    borderRadius: borderRadius.sm,
  },
  expandedContent: {
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
  },
  detailGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  detailItem: {
    width: '46%',
    marginBottom: spacing.sm,
  },
  detailLabel: {
    fontSize: 10,
    color: colors.text.tertiary,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 13,
    color: colors.text.primary,
    fontWeight: '500',
  },
  issuesContainer: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
  },
  issuesTitle: {
    fontSize: 11,
    color: colors.text.secondary,
    marginBottom: spacing.xs,
  },
  issuesList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  issueBadge: {
    backgroundColor: 'rgba(231, 76, 60, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 0.5,
    borderColor: 'rgba(231, 76, 60, 0.3)',
  },
  issueBadgeText: {
    fontSize: 10,
    color: '#E74C3C',
    fontWeight: 'bold',
  },
  observationArea: {
    marginTop: spacing.md,
  },
  observationText: {
    fontSize: 12,
    color: colors.text.secondary,
    fontStyle: 'italic',
    lineHeight: 18,
  },
  footer: {
    marginTop: spacing.md,
    alignItems: 'flex-end',
  },
  dateText: {
    fontSize: 10,
    color: colors.text.tertiary,
  },
});

export default TreeCard;
