import React, { useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { MaterialIcons } from '@expo/vector-icons'
import { updateAccountPassword } from '@modules/auth/data/authService'
import { useTenantPermissionsStore } from '@store/slices/tenantPermissionsSlice'
import { colors } from '@styles/theme'

const MIN_PASSWORD_LENGTH = 8

/**
 * Cambio obligatorio de contraseña. Se muestra cuando el login o is-verify devuelven
 * `contrasena_temporal: true`: la cuenta la creó un administrador y la persona sigue usando el código
 * temporal del correo. No se puede cerrar hasta guardar una contraseña definitiva (igual que la web).
 */
export default function ChangePasswordModal() {
  const mustChangePassword = useTenantPermissionsStore((s) => s.mustChangePassword)
  const setMustChangePassword = useTenantPermissionsStore((s) => s.setMustChangePassword)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  if (!mustChangePassword) return null

  const handleSave = async () => {
    setError('')
    if (password.trim().length < MIN_PASSWORD_LENGTH) {
      setError(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`)
      return
    }
    if (password !== confirmation) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setLoading(true)
    try {
      await updateAccountPassword(password)
      setPassword('')
      setConfirmation('')
      setMustChangePassword(false)
    } catch (err: any) {
      setError(err?.message || 'No se pudo cambiar la contraseña. Inténtalo de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => undefined}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <MaterialIcons name="lock-reset" size={26} color={colors.primary.dark} />
            <Text style={styles.title}>Cambia tu contraseña</Text>
          </View>
          <Text style={styles.subtitle}>
            Tu cuenta usa la contraseña temporal que te envió el administrador. Elige una definitiva para
            seguir usando ArbolEC.
          </Text>

          <View style={styles.inputContainer}>
            <MaterialIcons name="lock-outline" size={20} color={colors.primary.dark} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Nueva contraseña"
              placeholderTextColor="#888"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              editable={!loading}
            />
            <TouchableOpacity onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
              <MaterialIcons name={showPassword ? 'visibility-off' : 'visibility'} size={20} color="#777" />
            </TouchableOpacity>
          </View>
          <View style={styles.inputContainer}>
            <MaterialIcons name="lock" size={20} color={colors.primary.dark} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Repite la contraseña"
              placeholderTextColor="#888"
              value={confirmation}
              onChangeText={setConfirmation}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              editable={!loading}
              onSubmitEditing={handleSave}
            />
          </View>

          {!!error && (
            <View style={styles.errorRow}>
              <MaterialIcons name="error-outline" size={16} color="#D32F2F" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.primaryButton, loading && { opacity: 0.6 }]}
            onPress={handleSave}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryButtonText}>Guardar contraseña</Text>
            )}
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
    paddingHorizontal: 24,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 22,
    width: '100%',
    maxWidth: 440,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  title: {
    fontSize: 19,
    fontWeight: '700',
    color: colors.primary.dark,
  },
  subtitle: {
    fontSize: 14,
    color: '#555',
    lineHeight: 20,
    marginBottom: 16,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.12)',
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 48,
    backgroundColor: 'rgba(245,245,245,0.9)',
    marginBottom: 10,
  },
  inputIcon: {
    marginRight: 8,
    opacity: 0.7,
  },
  input: {
    flex: 1,
    color: '#222',
    fontSize: 15,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 10,
  },
  errorText: {
    color: '#D32F2F',
    fontSize: 13,
    flex: 1,
  },
  primaryButton: {
    backgroundColor: colors.primary.dark,
    borderRadius: 14,
    alignItems: 'center',
    paddingVertical: 13,
    marginTop: 4,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
})
