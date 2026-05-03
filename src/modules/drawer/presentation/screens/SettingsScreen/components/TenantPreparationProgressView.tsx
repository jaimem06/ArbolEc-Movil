import React, { useMemo } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import type { TenantPreparationProgress } from '@modules/auth/data/tenantPreparationService';
import { styles } from './TenantPreparationProgressView.styles';

interface TenantPreparationProgressViewProps {
  progress: TenantPreparationProgress | null;
}

const getIconName = (stage: TenantPreparationProgress['stage']) => {
  if (stage === 'done') return 'check-circle';
  if (stage === 'error') return 'error-outline';
  if (stage === 'mapPack') return 'map';
  if (stage === 'sync') return 'sync';
  return 'download-for-offline';
};

const formatElapsed = (elapsedMs?: number): string | null => {
  if (!elapsedMs || elapsedMs < 1000) return null;
  const totalSeconds = Math.floor(elapsedMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes <= 0) return `${seconds}s`;
  return `${minutes}m ${seconds.toString().padStart(2, '0')}s`;
};

export function TenantPreparationProgressView({ progress }: TenantPreparationProgressViewProps) {
  const percentage = progress?.percentage;
  const elapsed = formatElapsed(progress?.elapsedMs);
  const detail = [progress?.detail, elapsed].filter(Boolean).join(' · ');
  const fillStyle = useMemo(() => {
    if (percentage == null) return null;
    return { width: `${percentage}%` as `${number}%` };
  }, [percentage]);

  if (!progress) return null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <MaterialIcons
            name={getIconName(progress.stage)}
            size={17}
            color={progress.stage === 'error' ? colors.status.error : colors.primary.green}
          />
        </View>
        <View style={styles.textWrap}>
          <Text style={styles.label}>{progress.label}</Text>
          {detail ? (
            <Text style={styles.detail}>{detail}</Text>
          ) : null}
        </View>
        {(progress.indeterminate || percentage != null) ? (
          <View style={styles.statusWrap}>
            {progress.indeterminate ? (
              <ActivityIndicator size="small" color={colors.primary.green} />
            ) : null}
            {percentage != null ? (
              <Text style={styles.percentage}>{percentage}%</Text>
            ) : null}
          </View>
        ) : null}
      </View>

      {fillStyle ? (
        <View style={styles.track}>
          <View style={[styles.fill, fillStyle]} />
        </View>
      ) : null}
    </View>
  );
}
