import React, { useState } from 'react'
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
} from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { MaterialIcons } from '@expo/vector-icons'
import { RootStackParamList } from '@navigation/AppNavigator'
import {
  loginAsTestUser,
  getTestModeStartDateFromToken,
  type Tenant,
} from '@modules/auth/data/authService'
import {
  TenantPreparationService,
  type TenantPreparationProgress,
} from '@modules/auth/data/tenantPreparationService'
import { TenantPreparationProgressView } from '@modules/drawer/presentation/screens/SettingsScreen/components/TenantPreparationProgressView'
import { StorageService } from '@utils/storage'
import { colors, spacing, borderRadius, shadows, typography } from '@styles/theme'
import { showAlert } from '@components/Alerts/alertService'

interface TestModeModalProps {
  visible: boolean
  onClose: () => void
}

const { width } = Dimensions.get('window')
const wp = (p: number) => (width * p) / 100

export default function TestModeModal({ visible, onClose }: TestModeModalProps) {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [preparationProgress, setPreparationProgress] = useState<TenantPreparationProgress | null>(null)

  const handleClose = () => {
    if (loading) return
    setCode('')
    setError('')
    onClose()
  }

  const handleEnter = async () => {
    setError('')

    if (!code.trim()) {
      setError('Por favor ingrese el código de pruebas.')
      return
    }

    setLoading(true)
    try {
      const { token, tenantId, eventId, eventStartDate, eventEndDate, tenant } =
        await loginAsTestUser(code.trim())
      await StorageService.saveToken(token)
      await StorageService.savePublicMode(false)
      await StorageService.saveSelectedTenantId(tenantId)
      await StorageService.saveTestSessionId(eventId)

      // Persistir únicamente metadatos que vienen del backend.
      try {
        if (tenant) {
          await StorageService.saveSelectedTenant({
            tenantId: tenant.tenantId,
            tenantSlug: tenant.tenantSlug,
            tenantName: tenant.tenantName,
            cantonName: null,
            center: tenant.center,
            zoom: tenant.zoom,
            bounds: tenant.bounds,
            boundaryGeoJson: null,
            mapVersion: tenant.mapVersion,
          })
        }
      } catch {
        // No bloquear el flujo si falla la carga del tenant
      }

      // Fecha de inicio: desde el response o extraída del JWT
      const startDate = eventStartDate ?? getTestModeStartDateFromToken(token)
      if (startDate) {
        await StorageService.saveTestModeStartDate(startDate)
      }
      if (eventEndDate) {
        await StorageService.saveTestModeEndDate(eventEndDate)
      }

      // Preparar tenant para campo automáticamente
      if (tenant) {
        const tenantForPrep: Tenant = {
          tenantId: tenant.tenantId,
          tenantSlug: tenant.tenantSlug,
          tenantName: tenant.tenantName,
          cantonName: null,
          isPrimary: false,
          center: tenant.center,
          zoom: tenant.zoom,
          bounds: tenant.bounds,
          boundaryGeoJson: null,
          mapVersion: tenant.mapVersion,
        }
        try {
          await TenantPreparationService.prepareForField(tenantForPrep, {
            onProgress: setPreparationProgress,
          })
        } catch (prepError: any) {
          showAlert({
            variant: 'warning',
            title: 'Preparación incompleta',
            message: prepError?.message || 'No se pudieron descargar todos los datos offline. Puedes continuar, pero algunas funciones pueden requerir conexión.',
          })
        }
      }

      setCode('')
      nav.reset({
        index: 0,
        routes: [{ name: 'AppDrawer', params: { screen: 'Inicio' } }],
      })
    } catch (err: any) {
      setError(err?.message || 'Error al conectar con el servidor. Intente nuevamente.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.iconContainer}>
              <MaterialIcons name="science" size={24} color={colors.primary.green} />
            </View>
            <Text style={styles.title}>Modo Pruebas</Text>
          </View>

          {preparationProgress ? (
            <View style={styles.progressContainer}>
              <TenantPreparationProgressView progress={preparationProgress} />
            </View>
          ) : (
            <>
              <Text style={styles.subtitle}>
                Ingresa el código de acceso para registrar árboles en la sesión de campo temporal.
              </Text>

              {/* Banner informativo */}
              <View style={styles.infoBanner}>
                <MaterialIcons name="info-outline" size={18} color={colors.status.warning} />
                <Text style={styles.infoText}>
                  Los registros realizados en este modo son temporales y se sincronizan con un entorno de validación.
                </Text>
              </View>

              {/* Campo de código */}
              <View style={styles.inputContainer}>
                <MaterialIcons
                  name="vpn-key"
                  size={20}
                  color={colors.primary.dark}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Código de acceso"
                  placeholderTextColor={colors.text.medium}
                  value={code}
                  onChangeText={t => {
                    setCode(t)
                    setError('')
                  }}
                  autoCapitalize="characters"
                  returnKeyType="done"
                  onSubmitEditing={handleEnter}
                  editable={!loading}
                />
              </View>

              {/* Error */}
              {!!error && (
                <View style={styles.errorRow}>
                  <MaterialIcons name="error-outline" size={14} color={colors.status.error} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              {/* Botones */}
              <View style={styles.buttonRow}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={handleClose}
                  disabled={loading}
                >
                  <Text style={styles.cancelButtonText}>Cerrar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.primaryButton, loading && { opacity: 0.6 }]}
                  onPress={handleEnter}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <ActivityIndicator color={colors.primary.dark} size="small" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Entrar</Text>
                  )}
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 33, 43, 0.85)', // Fondo oscuro más denso para enfoque
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: wp(8),
  },
  card: {
    backgroundColor: colors.background.card,
    borderRadius: 24, // Bordes más suaves
    padding: spacing.xl,
    width: '100%',
    ...shadows.lg,
    borderWidth: 1.5,
    borderColor: 'rgba(160, 230, 126, 0.2)', // Borde verde muy sutil
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xl,
    gap: spacing.md,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(160, 230, 126, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.3)',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text.white,
    fontFamily: typography.fontFamily.primary,
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 15,
    color: colors.text.secondary,
    lineHeight: 22,
    marginBottom: spacing.lg,
    fontFamily: typography.fontFamily.primary,
  },
  infoBanner: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 152, 0, 0.08)',
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.xl,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 152, 0, 0.2)',
    alignItems: 'center',
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    color: colors.status.warning,
    fontWeight: '600',
    lineHeight: 18,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.92)', // Color más claro para resaltar en el fondo oscuro
    borderRadius: 14,
    paddingHorizontal: spacing.md,
    height: 56,
    marginBottom: spacing.xs,
    borderWidth: 1,
    borderColor: colors.primary.green,
  },
  inputIcon: {
    width: 24, // Ancho fijo para facilitar la simetría
    marginRight: spacing.xs,
    textAlign: 'center',
  },
  input: {
    flex: 1,
    color: colors.primary.dark, // Texto oscuro para legibilidad en fondo claro
    fontSize: 18,
    fontWeight: 'bold',
    letterSpacing: 6, // Más espaciado para un look de "código"
    textAlign: 'center',
    paddingRight: 24, // Padding igual al ancho del icono para un centrado perfecto
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    marginBottom: spacing.md,
    paddingHorizontal: 4,
  },
  errorText: {
    color: colors.status.error,
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  progressContainer: {
    paddingVertical: spacing.xl,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  cancelButton: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  cancelButtonText: {
    color: colors.text.tertiary,
    fontSize: 14,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  primaryButton: {
    backgroundColor: colors.primary.green,
    borderRadius: 16,
    height: 52,
    paddingHorizontal: spacing['3xl'],
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.md,
  },
  primaryButtonText: {
    color: colors.primary.dark,
    fontSize: 16,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
})
