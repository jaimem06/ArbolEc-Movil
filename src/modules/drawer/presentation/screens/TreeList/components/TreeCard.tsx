import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { spacing, borderRadius, typography } from '@styles/theme';
import { TreeDataItem } from '../data/treeListService';
import { scale } from '@styles/utils';

interface TreeCardProps {
  item: TreeDataItem;
  onPress?: () => void;
  onEdit?: (item: TreeDataItem) => void;
}

const TreeCard = React.memo(({ item, onPress, onEdit }: TreeCardProps) => {
  const [expanded, setExpanded] = useState(false);

  const getRiskStyles = (risk: string) => {
    switch (risk?.toLowerCase()) {
      case 'alto':
        return { bg: '#FEF2F2', text: '#991B1B' };
      case 'medio':
        return { bg: '#FFFBEB', text: '#92400E' };
      case 'bajo':
        return { bg: '#F0FDF4', text: '#166534' };
      default:
        return { bg: '#F8FAFC', text: '#64748B' };
    }
  };

  const getMadurezStyles = (madurez: string) => {
    switch (madurez?.toLowerCase()) {
      case 'adulto':
        return { bg: '#F0FDF4', text: '#166534' };
      case 'joven':
        return { bg: '#EFF6FF', text: '#1E40AF' };
      case 'maduro':
        return { bg: '#F5F3FF', text: '#5B21B6' };
      default:
        return { bg: '#F8FAFC', text: '#64748B' };
    }
  };

  const hasIssues = item.diseaseIssues > 0 || item.pestIssues > 0 || item.physicalIssues;
  const riskStyles = getRiskStyles(item.riskIssues || 'N/D');
  const madurezStyles = getMadurezStyles(item.madurez);

  return (
    <View style={styles.itemContainer}>
      <TouchableOpacity
        style={styles.mainContent}
        onPress={() => {
          if (onPress) onPress();
          else setExpanded(!expanded);
        }}
        activeOpacity={0.6}
      >
        {/* Header: Code & Risk */}
        <View style={styles.header}>
          <View style={styles.titleArea}>
            <Text style={styles.code}>{item.code}</Text>
            <Text style={styles.pseudonym}>{item.pseudonym}</Text>
          </View>
          
          <View style={[styles.badge, { backgroundColor: riskStyles.bg }]}>
            <Text style={[styles.badgeText, { color: riskStyles.text }]}>
              Riesgo: {item.riskIssues || 'N/D'}
            </Text>
          </View>
        </View>

        {/* Species & Taxonomy */}
        <View style={styles.taxonomyRow}>
          <Text style={styles.speciesText}>{item.specieName}</Text>
          <View style={styles.dot} />
          <Text style={styles.familyText}>{item.familyName}</Text>
        </View>

        {/* Location - Compact */}
        <View style={styles.locationRow}>
          <MaterialIcons name="place" size={14} color="#94A3B8" />
          <Text style={styles.locationText} numberOfLines={1}>
            {item.siteName} (Secc. {item.siteSection})
          </Text>
        </View>

        {/* Core Metrics */}
        <View style={styles.metricsRow}>
          <View style={styles.metric}>
            <Text style={styles.metricLabel}>DAP</Text>
            <Text style={styles.metricValue}>{item.dap}cm</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricLabel}>ALTURA</Text>
            <Text style={styles.metricValue}>{item.ht}m</Text>
          </View>
          <View style={[styles.pillBadge, { backgroundColor: madurezStyles.bg }]}>
            <Text style={[styles.pillText, { color: madurezStyles.text }]}>
              {item.madurez}
            </Text>
          </View>
        </View>

        {/* Issue Warning - Minimalist */}
        {hasIssues && (
          <View style={styles.issuesSmall}>
            <MaterialIcons name="error-outline" size={14} color="#991B1B" />
            <Text style={styles.issuesSmallText}>
              {item.diseaseIssues > 0 ? `${item.diseaseIssues} Enf. ` : ''}
              {item.pestIssues > 0 ? `${item.pestIssues} Plag. ` : ''}
              {item.physicalIssues ? 'Prob. Físicos' : ''}
            </Text>
          </View>
        )}
      </TouchableOpacity>

      {/* Expandable Section */}
      {expanded && (
        <View style={styles.expandedContent}>
          <View style={styles.grid}>
            <View style={styles.gridItem}>
              <Text style={styles.detailLabel}>Alt. Comercial</Text>
              <Text style={styles.detailValue}>{item.hc} m</Text>
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.detailLabel}>Copa N-S</Text>
              <Text style={styles.detailValue}>{item.copaNS} m</Text>
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.detailLabel}>Copa E-W</Text>
              <Text style={styles.detailValue}>{item.copaEW} m</Text>
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.detailLabel}>Espaciamiento</Text>
              <Text style={styles.detailValue}>{item.espaciamiento}</Text>
            </View>
          </View>

          {item.commit && (
            <View style={styles.observationArea}>
              <Text style={styles.detailLabel}>Observaciones</Text>
              <Text style={styles.observationText}>{item.commit}</Text>
            </View>
          )}

          <View style={styles.actionRow}>
            {onEdit && (
              <TouchableOpacity
                style={styles.editLink}
                onPress={() => onEdit(item)}
              >
                <MaterialIcons name="edit" size={16} color="#475569" />
                <Text style={styles.editLinkText}>Editar Registro</Text>
              </TouchableOpacity>
            )}
            <Text style={styles.dateText}>
              {item.dateLog ? new Date(item.dateLog).toLocaleDateString() : ''}
            </Text>
          </View>
        </View>
      )}

      {/* Toggle Button */}
      <TouchableOpacity
        style={styles.toggleBtn}
        onPress={() => setExpanded(!expanded)}
      >
        <Text style={styles.toggleBtnText}>
          {expanded ? 'Mostrar menos' : 'Ver detalles completos'}
        </Text>
        <MaterialIcons
          name={expanded ? 'expand-less' : 'expand-more'}
          size={18}
          color="#64748B"
        />
      </TouchableOpacity>
    </View>
  );
});

export default TreeCard;

const styles = StyleSheet.create({
  itemContainer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  mainContent: {
    width: '100%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  titleArea: {
    flex: 1,
  },
  code: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
    marginBottom: 2,
  },
  pseudonym: {
    fontSize: typography.fontSize.sm,
    color: '#64748B',
    fontWeight: typography.fontWeight.medium,
  },
  badge: {
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: borderRadius.full,
  },
  badgeText: {
    fontSize: scale(9),
    fontWeight: typography.fontWeight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  taxonomyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  speciesText: {
    fontSize: typography.fontSize.sm,
    color: '#334155',
    fontStyle: 'italic',
    fontWeight: typography.fontWeight.medium,
  },
  dot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#CBD5E1',
    marginHorizontal: spacing.sm,
  },
  familyText: {
    fontSize: typography.fontSize.xs,
    color: '#64748B',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  locationText: {
    fontSize: typography.fontSize.xs,
    color: '#64748B',
    marginLeft: 4,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
    marginBottom: spacing.md,
  },
  metric: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  metricLabel: {
    fontSize: scale(8),
    color: '#94A3B8',
    fontWeight: typography.fontWeight.bold,
  },
  metricValue: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    color: '#334155',
  },
  pillBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: 2,
    borderRadius: borderRadius.full,
  },
  pillText: {
    fontSize: scale(9),
    fontWeight: typography.fontWeight.bold,
    textTransform: 'capitalize',
  },
  issuesSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
    gap: 4,
    marginBottom: spacing.md,
  },
  issuesSmallText: {
    fontSize: scale(9),
    color: '#991B1B',
    fontWeight: typography.fontWeight.bold,
  },
  expandedContent: {
    backgroundColor: '#F8FAFC',
    marginHorizontal: -spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.lg,
    marginBottom: spacing.xl,
  },
  gridItem: {
    width: '45%',
  },
  detailLabel: {
    fontSize: scale(9),
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
    fontWeight: typography.fontWeight.bold,
  },
  detailValue: {
    fontSize: typography.fontSize.sm,
    color: '#1E293B',
    fontWeight: typography.fontWeight.semibold,
  },
  observationArea: {
    marginBottom: spacing.xl,
  },
  observationText: {
    fontSize: typography.fontSize.sm,
    color: '#475569',
    lineHeight: 20,
    fontStyle: 'italic',
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  editLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editLinkText: {
    fontSize: typography.fontSize.sm,
    color: '#475569',
    fontWeight: typography.fontWeight.bold,
    textDecorationLine: 'underline',
  },
  dateText: {
    fontSize: typography.fontSize.xs,
    color: '#94A3B8',
  },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    gap: 4,
  },
  toggleBtnText: {
    fontSize: typography.fontSize.xs,
    color: '#64748B',
    fontWeight: typography.fontWeight.bold,
  },
});
