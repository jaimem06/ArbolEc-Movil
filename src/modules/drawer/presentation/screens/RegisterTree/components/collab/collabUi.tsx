import React, { memo, useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  AssignedRole,
  ROLE_COLORS,
  ROLE_DESCRIPTIONS,
  ROLE_DISPLAY_NAMES,
  ROLE_ICONS,
  ROLE_STEP_MAP,
  STEP_LABELS,
  SpecializedRole,
} from '@modules/collab/collabConstants';
import { initialsOf } from '@modules/collab/collabUtils';

/** Paleta del módulo colaborativo: la misma base oscura de las tarjetas del registro. */
export const COLLAB_UI = {
  sheet: '#13283A',
  sheetHeader: '#0F2232',
  card: 'rgba(255, 255, 255, 0.06)',
  cardStrong: 'rgba(255, 255, 255, 0.1)',
  border: 'rgba(255, 255, 255, 0.1)',
  accent: '#A0E67E',
  onAccent: '#0F2A1C',
  text: '#F4F7F5',
  muted: 'rgba(224, 224, 224, 0.72)',
  subtle: 'rgba(224, 224, 224, 0.48)',
  success: '#4ADE80',
  warning: '#FBBF24',
  danger: '#F87171',
  info: '#7DD3FC',
  overlay: 'rgba(0, 0, 0, 0.6)',
};

export type RoleMeta = {
  role: AssignedRole;
  label: string;
  color: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  description: string;
  stepsLabel: string;
};

export const roleMeta = (role: AssignedRole): RoleMeta => ({
  role,
  label: ROLE_DISPLAY_NAMES[role],
  color: ROLE_COLORS[role],
  icon: ROLE_ICONS[role] as keyof typeof MaterialCommunityIcons.glyphMap,
  description: ROLE_DESCRIPTIONS[role],
  stepsLabel: ROLE_STEP_MAP[role].map((step) => STEP_LABELS[step]).join(' · '),
});

export const roleColorOf = (role: SpecializedRole | undefined): string =>
  role ? ROLE_COLORS[role] : COLLAB_UI.subtle;

/** Avatar con iniciales y borde del color del rol. */
export const MemberAvatar = memo(function MemberAvatar({
  name, role, size = 36, dimmed = false, leader = false,
}: { name: string; role?: SpecializedRole; size?: number; dimmed?: boolean; leader?: boolean }) {
  const color = roleColorOf(role);
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={[
          styles.avatar,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: color,
            backgroundColor: `${role ? color : '#FFFFFF'}22`,
            opacity: dimmed ? 0.45 : 1,
          },
        ]}
      >
        <Text style={[styles.avatarText, { fontSize: size * 0.36, color: role ? color : COLLAB_UI.text }]}>
          {initialsOf(name)}
        </Text>
      </View>
      {leader ? (
        <View style={[styles.leaderBadge, { right: -2, top: -4 }]}>
          <MaterialCommunityIcons name="crown" size={11} color={COLLAB_UI.onAccent} />
        </View>
      ) : null}
    </View>
  );
});

/** Píldora del rol con su ícono y color. */
export const RoleBadge = memo(function RoleBadge({
  role, compact = false, style,
}: { role: SpecializedRole; compact?: boolean; style?: ViewStyle }) {
  if (!role) {
    return (
      <View style={[styles.badge, { borderColor: COLLAB_UI.border }, style]}>
        <Text style={[styles.badgeText, { color: COLLAB_UI.subtle }]}>Sin rol</Text>
      </View>
    );
  }
  const meta = roleMeta(role);
  return (
    <View style={[styles.badge, { backgroundColor: `${meta.color}22`, borderColor: `${meta.color}66` }, style]}>
      <MaterialCommunityIcons name={meta.icon} size={compact ? 11 : 13} color={meta.color} />
      <Text style={[styles.badgeText, { color: meta.color, fontSize: compact ? 10 : 11 }]}>{meta.label}</Text>
    </View>
  );
});

/** Punto de estado; con `pulse` late suave (conectando / reconectando). */
export const StatusDot = memo(function StatusDot({
  color, size = 9, pulse = false,
}: { color: string; size?: number; pulse?: boolean }) {
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!pulse) {
      scale.setValue(1);
      return;
    }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(scale, { toValue: 1.8, duration: 700, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse, scale]);

  return (
    <View style={{ width: size * 2, height: size * 2, alignItems: 'center', justifyContent: 'center' }}>
      {pulse ? (
        <Animated.View
          style={{
            position: 'absolute', width: size, height: size, borderRadius: size / 2,
            backgroundColor: color, opacity: 0.35, transform: [{ scale }],
          }}
        />
      ) : null}
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
    </View>
  );
});

/** Progreso por rol de un árbol de la cola: tres segmentos (geo / daso / fito). */
export const SectionProgress = memo(function SectionProgress({
  completed, height = 4, gap = 3,
}: { completed: Record<AssignedRole, boolean>; height?: number; gap?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap }}>
      {(['georreferencial', 'dasometrico', 'fitosanitario'] as AssignedRole[]).map((role) => (
        <View
          key={role}
          style={{
            flex: 1,
            height,
            borderRadius: height / 2,
            backgroundColor: completed[role] ? ROLE_COLORS[role] : 'rgba(255,255,255,0.12)',
          }}
        />
      ))}
    </View>
  );
});

/** Estilos compartidos por las vistas del módulo (hojas, secciones, tarjetas y botones). */
export const collabStyles = StyleSheet.create({
  section: { gap: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: {
    color: COLLAB_UI.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase',
  },
  card: {
    backgroundColor: COLLAB_UI.card, borderRadius: 16, borderWidth: 1, borderColor: COLLAB_UI.border, padding: 14,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { color: COLLAB_UI.text, fontSize: 15, fontWeight: '800' },
  body: { color: COLLAB_UI.muted, fontSize: 13, lineHeight: 19 },
  caption: { color: COLLAB_UI.subtle, fontSize: 12 },
  primaryButton: {
    flex: 1, minHeight: 50, borderRadius: 14, backgroundColor: COLLAB_UI.accent,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14,
  },
  primaryText: { color: COLLAB_UI.onAccent, fontSize: 15, fontWeight: '800' },
  secondaryButton: {
    flex: 1, minHeight: 50, borderRadius: 14, backgroundColor: COLLAB_UI.cardStrong,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14,
  },
  secondaryText: { color: COLLAB_UI.text, fontSize: 14, fontWeight: '700' },
  dangerButton: {
    flex: 1, minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(248, 113, 113, 0.5)',
    backgroundColor: 'rgba(248, 113, 113, 0.08)', flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 8, paddingHorizontal: 14,
  },
  dangerText: { color: COLLAB_UI.danger, fontSize: 14, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  hint: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
});

export const formatTimeAgo = (timestamp: number, now = Date.now()): string => {
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < 45) return 'ahora';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return new Date(timestamp).toLocaleDateString('es-EC', { day: '2-digit', month: 'short' });
};

const styles = StyleSheet.create({
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  avatarText: {
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  leaderBadge: {
    position: 'absolute',
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: COLLAB_UI.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLLAB_UI.sheet,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
