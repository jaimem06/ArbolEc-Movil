import React from 'react';
import {
  Alert,
  Image,
  Linking,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import type { RootStackParamList } from '@navigation/AppNavigator';
import { colors, typography } from '@styles/theme';
import { developerProfile, projectTeam, TEAM_PAGE_URL } from '../../data/developerProfile';

type Props = NativeStackScreenProps<RootStackParamList, 'Developer'>;

async function openContact(url: string, fallback: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('No se pudo abrir el enlace', fallback);
  }
}

export default function DeveloperScreen({ navigation }: Props) {
  const focused = useIsFocused();

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
      {focused && <StatusBar barStyle="light-content" />}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Volver a la pantalla anterior"
          hitSlop={4}
        >
          <Feather name="arrow-left" size={22} color={colors.primary.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} accessibilityRole="header">El equipo</Text>
        <Text style={styles.wordmark}>ArbolEC</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.content}>
          <View style={styles.profile}>
            <Image
              source={developerProfile.portrait}
              style={styles.portrait}
              accessible
              accessibilityRole="image"
              accessibilityLabel="Ilustración de David Mendoza"
            />
            <Text style={styles.eyebrow}>DETRÁS DE ARBOLEC</Text>
            <Text style={styles.name} accessibilityRole="header">{developerProfile.name}</Text>
            <Text style={styles.role}>{developerProfile.role}</Text>
            <Text style={styles.education}>{developerProfile.education}</Text>
          </View>

          <Text style={styles.introduction}>{developerProfile.introduction}</Text>

          <View style={styles.thesis}>
            <View style={styles.sectionHeading}>
              <MaterialIcons name="school" size={18} color={colors.primary.green} />
              <Text style={styles.sectionLabel}>MI PROYECTO DE TESIS</Text>
            </View>
            <Text style={styles.thesisTitle}>{developerProfile.thesis}</Text>
          </View>

          <Text style={styles.contactHeading} accessibilityRole="header">Conectemos</Text>
          <View style={styles.contacts}>
            <TouchableOpacity
              style={styles.contactRow}
              activeOpacity={0.7}
              accessibilityRole="link"
              accessibilityLabel={`GitHub de ${developerProfile.name}: ${developerProfile.githubLabel}`}
              accessibilityHint="Abre su perfil en el navegador."
              onPress={() => void openContact(
                developerProfile.githubUrl,
                `Puedes visitar ${developerProfile.githubUrl} desde tu navegador.`,
              )}
            >
              <Feather name="github" size={21} color={colors.primary.green} />
              <View style={styles.contactCopy}>
                <Text style={styles.contactLabel}>GitHub</Text>
                <Text style={styles.contactValue}>{developerProfile.githubLabel}</Text>
              </View>
              <Feather name="arrow-up-right" size={18} color={colors.text.secondary} />
            </TouchableOpacity>
          </View>

          <Text style={styles.contactHeading} accessibilityRole="header">El equipo</Text>
          <View style={styles.contacts}>
            {projectTeam.map((member) => (
              <React.Fragment key={member.name}>
                <View style={styles.teamRow} accessible>
                  <Text style={styles.contactLabel}>{member.name}</Text>
                  <Text style={styles.contactValue}>{member.role}</Text>
                </View>
                <View style={styles.contactDivider} />
              </React.Fragment>
            ))}
            <TouchableOpacity
              style={styles.contactRow}
              activeOpacity={0.7}
              accessibilityRole="link"
              accessibilityLabel="Ver el equipo completo"
              accessibilityHint="Abre la página del equipo en el navegador."
              onPress={() => void openContact(
                TEAM_PAGE_URL,
                `Puedes visitar ${TEAM_PAGE_URL} desde tu navegador.`,
              )}
            >
              <Feather name="users" size={21} color={colors.primary.green} />
              <View style={styles.contactCopy}>
                <Text style={styles.contactLabel}>Ver el equipo completo</Text>
                <Text style={styles.contactValue}>arbolec.unl.edu.ec/equipo</Text>
              </View>
              <Feather name="arrow-up-right" size={18} color={colors.text.secondary} />
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background.dark },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border.light,
  },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, fontSize: 16, color: colors.primary.white, fontWeight: '500' },
  wordmark: { fontSize: 13, color: colors.primary.green, fontWeight: '600', marginRight: 8 },
  scrollContent: { paddingHorizontal: 24, paddingTop: 28, paddingBottom: 36 },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  profile: { alignItems: 'center' },
  portrait: { width: 120, height: 120, borderRadius: 32, marginBottom: 24 },
  eyebrow: { fontSize: 10, fontWeight: '600', letterSpacing: 2, color: colors.primary.green, marginBottom: 10 },
  name: { fontSize: 32, fontWeight: '700', color: colors.primary.white, textAlign: 'center', letterSpacing: -0.8 },
  role: { fontSize: 14, color: colors.primary.green, marginTop: 8, textAlign: 'center', lineHeight: 21 },
  education: { fontSize: 14, color: colors.text.secondary, lineHeight: 21, textAlign: 'center', maxWidth: 300, marginTop: 8 },
  introduction: { fontFamily: typography.fontFamily.primary, fontSize: 15, lineHeight: 24, color: colors.text.primary, marginVertical: 28 },
  thesis: { backgroundColor: colors.primary.dark, borderRadius: 18, padding: 20, borderWidth: 1, borderColor: 'rgba(160, 230, 126, 0.15)' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sectionLabel: { flexShrink: 1, color: colors.primary.green, fontSize: 10, letterSpacing: 1.4, fontWeight: '600', lineHeight: 16 },
  thesisTitle: { fontSize: 17, lineHeight: 26, color: colors.primary.white, fontWeight: '500' },
  contactHeading: { fontSize: 18, fontWeight: '600', color: colors.primary.white, marginTop: 28, marginBottom: 14 },
  contacts: { borderWidth: 1, borderColor: colors.border.light, borderRadius: 18 },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, minHeight: 76 },
  teamRow: { padding: 18, gap: 5 },
  contactCopy: { flex: 1, gap: 5 },
  contactLabel: { color: colors.primary.white, fontSize: 14, fontWeight: '500' },
  contactValue: { color: colors.text.secondary, fontSize: 13, lineHeight: 19 },
  contactDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border.light, marginHorizontal: 18 },
});
