import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { ALL_ROLES } from '@modules/collab/collabConstants';
import { COLLAB_UI, collabStyles, roleMeta } from './collabUi';

interface SessionStartViewProps {
  creating: boolean;
  onCreate: () => void;
  onJoin: () => void;
}

const HOW_IT_WORKS = [
  'El líder crea el grupo y muestra su código QR.',
  'Los colaboradores lo escanean desde este mismo botón.',
  'El líder asigna las tareas: cada quien llena su sección del árbol.',
];

/** Inicio del módulo: crear un grupo o unirse a uno. */
export default function SessionStartView({ creating, onCreate, onJoin }: SessionStartViewProps) {
  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <MaterialCommunityIcons name="account-group" size={34} color={COLLAB_UI.accent} />
        </View>
        <Text style={styles.heroTitle}>Registren un árbol entre varios</Text>
        <Text style={styles.heroText}>
          Hasta 3 personas, sin internet: basta con estar en la misma red Wi-Fi o en el hotspot del líder.
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.option, { borderColor: 'rgba(160, 230, 126, 0.45)' }]}
        onPress={onCreate}
        disabled={creating}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Crear grupo como líder"
      >
        <View style={[styles.optionIcon, { backgroundColor: 'rgba(160, 230, 126, 0.14)' }]}>
          {creating
            ? <ActivityIndicator color={COLLAB_UI.accent} />
            : <MaterialIcons name="wifi-tethering" size={26} color={COLLAB_UI.accent} />}
        </View>
        <View style={styles.optionText}>
          <Text style={collabStyles.title}>Crear grupo</Text>
          <Text style={collabStyles.body}>Serás el líder: asignas las tareas y guardas el registro final.</Text>
        </View>
        <MaterialIcons name="chevron-right" size={24} color={COLLAB_UI.subtle} />
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.option, { borderColor: 'rgba(125, 211, 252, 0.4)' }]}
        onPress={onJoin}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Unirme a un grupo escaneando el código del líder"
      >
        <View style={[styles.optionIcon, { backgroundColor: 'rgba(125, 211, 252, 0.14)' }]}>
          <MaterialIcons name="qr-code-scanner" size={26} color={COLLAB_UI.info} />
        </View>
        <View style={styles.optionText}>
          <Text style={collabStyles.title}>Unirme a un grupo</Text>
          <Text style={collabStyles.body}>Escanea el código QR que muestra el líder.</Text>
        </View>
        <MaterialIcons name="chevron-right" size={24} color={COLLAB_UI.subtle} />
      </TouchableOpacity>

      <View style={collabStyles.section}>
        <Text style={collabStyles.sectionTitle}>Cómo funciona</Text>
        <View style={[collabStyles.card, styles.steps]}>
          {HOW_IT_WORKS.map((text, index) => (
            <View key={text} style={styles.stepRow}>
              <View style={styles.stepNumber}>
                <Text style={styles.stepNumberText}>{index + 1}</Text>
              </View>
              <Text style={[collabStyles.body, styles.flex]}>{text}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={collabStyles.section}>
        <Text style={collabStyles.sectionTitle}>Roles del equipo</Text>
        {ALL_ROLES.map((role) => {
          const meta = roleMeta(role);
          return (
            <View key={role} style={[collabStyles.row, styles.roleRow]}>
              <View style={[styles.roleIcon, { backgroundColor: `${meta.color}22` }]}>
                <MaterialCommunityIcons name={meta.icon} size={18} color={meta.color} />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.roleTitle, { color: meta.color }]}>{meta.label}</Text>
                <Text style={collabStyles.caption}>{meta.description}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 18 },
  hero: { alignItems: 'center', gap: 8, paddingTop: 4 },
  heroIcon: {
    width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(160, 230, 126, 0.1)', borderWidth: 1, borderColor: 'rgba(160, 230, 126, 0.3)',
  },
  heroTitle: { color: COLLAB_UI.text, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  heroText: { color: COLLAB_UI.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', maxWidth: 340 },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18,
    borderWidth: 1, backgroundColor: COLLAB_UI.card,
  },
  optionIcon: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  optionText: { flex: 1, gap: 2 },
  steps: { gap: 12 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  stepNumber: {
    width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLLAB_UI.accent,
  },
  stepNumberText: { color: COLLAB_UI.onAccent, fontSize: 12, fontWeight: '800' },
  roleRow: { paddingHorizontal: 2 },
  roleIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  roleTitle: { fontSize: 14, fontWeight: '800' },
  flex: { flex: 1 },
});
