import { StyleSheet } from 'react-native';
import { colors, spacing, borderRadius } from '@styles/theme';

export const styles = StyleSheet.create({
  container: {
    marginTop: spacing.xs,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  chip: {
    borderRadius: borderRadius.full,
    borderWidth: 1.5,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  chipText: {
    fontWeight: '700',
  },
  observationsBox: {
    marginTop: spacing.xs,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
  },
  observationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  observationInputWrap: {
    flex: 1,
  },
  deleteBtn: {
    paddingTop: spacing.sm,
    paddingHorizontal: 4,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
    paddingVertical: 6,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(245, 158, 11, 0.7)',
  },
  addBtnText: {
    color: '#b45309',
    fontWeight: '700',
  },
  appliedBox: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(20, 184, 166, 0.6)',
    backgroundColor: 'rgba(20, 184, 166, 0.08)',
  },
  appliedText: {
    flex: 1,
    color: colors.text.secondary,
  },
  emptyHint: {
    color: colors.text.medium,
    fontStyle: 'italic',
  },
  readOnlyObservation: {
    color: colors.text.primary,
    paddingVertical: 2,
  },
});
