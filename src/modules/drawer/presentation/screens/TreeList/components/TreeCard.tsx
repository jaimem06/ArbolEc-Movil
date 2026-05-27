import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, shadows, globalTextStyles } from '@styles/theme';
import { TreeDataItem } from '../data/treeListService';

interface TreeCardProps {
  item: TreeDataItem;
  onPress?: () => void;
  onEdit?: (item: TreeDataItem) => void;
}

export default function TreeCard({ item, onPress, onEdit }: TreeCardProps) {
  const [expanded, setExpanded] = useState(false);

  const getRiskColor = (risk: string) => {
    switch (risk.toLowerCase()) {
      case 'alto':
        return '#E74C3C';
      case 'medio':
        return '#F39C12';
      case 'bajo':
        return '#27AE60';
      default:
        return colors.text.secondary;
    }
  };

  const getMadurezColor = (madurez: string) => {
    switch (madurez.toLowerCase()) {
      case 'adulto':
        return '#27AE60';
      case 'joven':
        return '#3498DB';
      case 'maduro':
        return '#8E44AD';
      default:
        return colors.text.secondary;
    }
  };

  const hasIssues = item.diseaseIssues > 0 || item.pestIssues > 0 || item.physicalIssues;

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() => {
        if (onPress) onPress();
        else setExpanded(!expanded);
      }}
      activeOpacity={0.7}
    >
      {/* Header Section */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.code}>{item.code}</Text>
          <Text style={styles.pseudonym}>{item.pseudonym}</Text>
        </View>
        <View style={styles.headerRight}>
          {onEdit && (
            <TouchableOpacity
              style={styles.editButton}
              onPress={() => onEdit(item)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialCommunityIcons name="pencil-outline" size={18} color={colors.primary.green} />
            </TouchableOpacity>
          )}
          <TouchableOpacity 
            style={[styles.riskBadge, { backgroundColor: getRiskColor(item.riskIssues || 'N/D') }]}
            onPress={() => setExpanded(!expanded)}
            activeOpacity={0.7}
          >
            <Text style={styles.riskText}>{item.riskIssues || 'N/D'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Species and Family */}
      <View style={styles.infoRow}>
        <MaterialIcons name="eco" size={16} color={colors.primary.green} />
        <Text style={styles.speciesText} numberOfLines={1}>
          {item.specieName}
        </Text>
      </View>

      <View style={styles.infoRow}>
        <MaterialIcons name="nature" size={16} color={colors.primary.green} />
        <Text style={styles.familyText} numberOfLines={1}>
          {item.familyName}
        </Text>
      </View>

      {/* Location */}
      <View style={styles.infoRow}>
        <MaterialIcons name="location-on" size={16} color={colors.accent.blue} />
        <Text style={styles.locationText} numberOfLines={2}>
          {item.siteName} - {item.siteSection}, {item.siteParish}
        </Text>
      </View>

      {/* Quick Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>DAP</Text>
          <Text style={styles.statValue}>{item.dap} cm</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>Altura</Text>
          <Text style={styles.statValue}>{item.ht} m</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>Madurez</Text>
          <View style={[styles.madurezBadge, { backgroundColor: getMadurezColor(item.madurez) }]}>
            <Text style={styles.madurezText}>{item.madurez}</Text>
          </View>
        </View>
      </View>

      {/* Issues Alert */}
      {hasIssues && (
        <View style={styles.issuesAlert}>
          <MaterialIcons name="warning" size={16} color="#F39C12" />
          <Text style={styles.issuesText}>
            {item.diseaseIssues > 0 && `${item.diseaseIssues} enfermedades `}
            {item.pestIssues > 0 && `${item.pestIssues} plagas `}
            {item.physicalIssues && 'Problemas físicos'}
          </Text>
        </View>
      )}

      {/* Expandable Section */}
      {expanded && (
        <View style={styles.expandedSection}>
          <View style={styles.divider} />

          <Text style={styles.sectionTitle}>Medidas Detalladas</Text>
          
          <View style={styles.detailGrid}>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Altura Comercial:</Text>
              <Text style={styles.detailValue}>{item.hc} m</Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Bifurcaciones raíz:</Text>
              <Text style={styles.detailValue}>{item.bifurcaciones || 0}</Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Inclinación Fuste:</Text>
              <Text style={styles.detailValue}>{item.inclArbol || 0} grados</Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Comp. Inclinación:</Text>
              <Text style={styles.detailValue}>{item.compInclArbol || 0} m</Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Copa N-S:</Text>
              <Text style={styles.detailValue}>{item.copaNS} m</Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Copa E-W:</Text>
              <Text style={styles.detailValue}>{item.copaEW} m</Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Espaciamiento:</Text>
              <Text style={styles.detailValue}>{item.espaciamiento}</Text>
            </View>
          </View>

          <Text style={styles.sectionTitle}>Características</Text>
          
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Fuste:</Text>
            <Text style={styles.detailValue}>{item.fusteRectitud}</Text>
          </View>
          
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Ponderación:</Text>
            <Text style={styles.detailValue}>{item.weighing}</Text>
          </View>

          {item.physicalIssues && (
            <>
              <Text style={styles.sectionTitle}>Problemas Físicos</Text>
              <Text style={styles.issuesDetail}>{item.physicalIssues}</Text>
            </>
          )}

          {item.commit && (
            <>
              <Text style={styles.sectionTitle}>Observaciones</Text>
              <Text style={styles.commitText}>{item.commit}</Text>
            </>
          )}

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Fecha de registro:</Text>
            <Text style={styles.detailValue}>
              {item.dateLog ? new Date(item.dateLog).toLocaleDateString('es-ES', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              }) : 'No disponible'}
            </Text>
          </View>
        </View>
      )}

      {/* Expand/Collapse Button */}
      <TouchableOpacity
        style={styles.expandButton}
        onPress={() => setExpanded(!expanded)}
      >
        <Text style={styles.expandButtonText}>
          {expanded ? 'Ver menos' : 'Ver más detalles'}
        </Text>
        <MaterialIcons
          name={expanded ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
          size={20}
          color={colors.primary.green}
        />
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.background.card,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginHorizontal: spacing.md,
    marginVertical: spacing.sm,
    ...shadows.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  headerLeft: {
    flex: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginLeft: spacing.sm,
  },
  editButton: {
    padding: spacing.xs,
    borderRadius: borderRadius.sm,
    backgroundColor: 'rgba(160, 230, 126, 0.15)',
  },
  code: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.text.primary,
    marginBottom: 4,
  },
  pseudonym: {
    fontSize: 16,
    color: colors.primary.green,
    fontWeight: '600',
  },
  riskBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
  },
  riskText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
    gap: spacing.xs,
  },
  speciesText: {
    fontSize: 14,
    color: colors.text.secondary,
    fontStyle: 'italic',
    flex: 1,
  },
  familyText: {
    fontSize: 13,
    color: colors.text.secondary,
    flex: 1,
  },
  locationText: {
    fontSize: 13,
    color: colors.text.secondary,
    flex: 1,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border.light,
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statLabel: {
    fontSize: 11,
    color: colors.text.secondary,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text.primary,
  },
  madurezBadge: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
    marginTop: 2,
  },
  madurezText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  issuesAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF3CD',
    padding: spacing.sm,
    borderRadius: borderRadius.sm,
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  issuesText: {
    fontSize: 12,
    color: '#856404',
    flex: 1,
  },
  expandedSection: {
    marginTop: spacing.md,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border.light,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text.primary,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  detailGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  detailItem: {
    width: '48%',
    marginBottom: spacing.xs,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  detailLabel: {
    fontSize: 13,
    color: colors.text.secondary,
    flex: 1,
  },
  detailValue: {
    fontSize: 13,
    color: colors.text.primary,
    fontWeight: '500',
    flex: 1,
    textAlign: 'right',
  },
  issuesDetail: {
    fontSize: 13,
    color: colors.text.secondary,
    lineHeight: 20,
  },
  commitText: {
    fontSize: 13,
    color: colors.text.secondary,
    lineHeight: 20,
    fontStyle: 'italic',
  },
  expandButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border.light,
  },
  expandButtonText: {
    fontSize: 13,
    color: colors.primary.green,
    fontWeight: '600',
    marginRight: 4,
  },
});
