import React, { useState } from 'react'
import {
  Alert,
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
import { colors } from '@styles/theme'

interface TestModeModalProps {
  visible: boolean
  onClose: () => void
}

const { width, height } = Dimensions.get('window')
const wp = (p: number) => (width * p) / 100
const hp = (p: number) => (height * p) / 100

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

      // Preparar tenant para campo automáticamente (igual que el botón en SettingsScreen)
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
          console.error(
            'Preparación incompleta',
            prepError?.message ||
              'No se pudieron descargar todos los datos offline. Puedes continuar, pero algunas funciones pueden requerir conexión.',
          )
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
      onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <MaterialIcons
              name="science"
              size={28}
              color={colors?.primary?.dark || '#1E3B4F'}
            />
            <Text style={styles.title}>Modo Pruebas</Text>
          </View>

          {preparationProgress ? (
            /* Vista de progreso de preparación del tenant */
            <TenantPreparationProgressView progress={preparationProgress} />
          ) : (
            <>
              <Text style={styles.subtitle}>
                Ingresa el código de acceso para registrar árboles en modo de pruebas.
              </Text>

              {/* Banner informativo */}
              <View style={styles.infoBanner}>
                <MaterialIcons
                  name="schedule"
                  size={28}
                  color="#FF8C00"
                />
                <Text style={styles.infoText}>
                  Árboles temporales — eliminados al finalizar la sesión de pruebas
                </Text>
              </View>

              {/* Campo de código */}
              <View style={styles.inputContainer}>
                <MaterialIcons
                  name="vpn-key"
                  size={18}
                  color="#666"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Código de pruebas"
                  placeholderTextColor="#999"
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
                  <MaterialIcons name="error-outline" size={14} color="#D32F2F" />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              {/* Botón ingresar */}
              <TouchableOpacity
                style={[styles.primaryButton, loading && { opacity: 0.6 }]}
                onPress={handleEnter}
                disabled={loading}
                activeOpacity={0.85}>
                {loading ? (
                  <ActivityIndicator
                    color={colors?.primary?.green || '#B8F28A'}
                    size="small"
                  />
                ) : (
                  <Text style={styles.primaryButtonText}>Ingresar</Text>
                )}
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={handleClose}
            disabled={loading || !!preparationProgress}
            activeOpacity={0.7}>
            <Text style={styles.cancelButtonText}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: wp(6),
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: wp(6),
    width: '100%',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: hp(1.5),
    gap: 8,
  },
  title: {
    fontSize: wp(5),
    fontWeight: '700',
    color: colors?.primary?.dark || '#1E3B4F',
  },
  subtitle: {
    fontSize: wp(3.5),
    color: '#555',
    lineHeight: wp(5.2),
    marginBottom: hp(1.5),
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF3E0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: hp(2),
    gap: 6,
  },
  infoText: {
    flex: 1,
    fontSize: wp(3.2),
    color: '#E65100',
    fontWeight: '500',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.12)',
    borderRadius: 12,
    paddingHorizontal: wp(3.5),
    minHeight: hp(6),
    backgroundColor: 'rgba(245,245,245,0.9)',
    marginBottom: hp(1),
  },
  inputIcon: {
    marginRight: wp(2),
    opacity: 0.6,
  },
  input: {
    flex: 1,
    color: '#222',
    fontSize: wp(4),
    letterSpacing: 1.5,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: hp(1),
  },
  errorText: {
    color: '#D32F2F',
    fontSize: wp(3.2),
    flex: 1,
  },
  primaryButton: {
    backgroundColor: colors?.primary?.dark || '#1E3B4F',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: hp(6),
    marginTop: hp(1.5),
  },
  primaryButtonText: {
    color: colors?.primary?.green || '#B8F28A',
    fontSize: wp(4.2),
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  cancelButton: {
    alignItems: 'center',
    paddingVertical: hp(1.5),
    marginTop: hp(0.5),
  },
  cancelButtonText: {
    color: '#777',
    fontSize: wp(3.8),
    textDecorationLine: 'underline',
  },
})
