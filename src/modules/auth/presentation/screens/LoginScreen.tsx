import React, { useState, useEffect } from 'react'
import {
  View,
  TextInput,
  TouchableOpacity,
  Text,
  Image,
  ImageBackground,
  ActivityIndicator,
  Animated,
  ScrollView,
} from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import NetInfo from '@react-native-community/netinfo'
import { StyleSheet } from 'react-native'
import { RootStackParamList } from '@navigation/AppNavigator'
import { LoginScreenStyles as styles } from '@modules/auth/presentation/styles/LoginScreenStyles'
import { MaterialIcons } from '@expo/vector-icons'
import {
  login,
  getUserData,
  getTenantIdFromRawToken,
  verifyToken,
} from '@modules/auth/data/authService'
import { TenantPreparationService } from '@modules/auth/data/tenantPreparationService'
import { StorageService } from '@utils/storage'
import { ensureTenantBoundaryCached } from '@utils/tenantMapConfig'
import { SyncCoordinator } from '@sync/SyncCoordinator'
import {
  consumePendingNotificationIntent,
  notificationIntentToDrawerParams,
  registerForPushNotifications,
} from '@services/NotificationService'
import { colors } from '@styles/theme'
import { SuccessAlert, ErrorAlert } from '@components/Alerts'
import TestModeModal from '@modules/auth/presentation/components/TestModeModal'
import DeveloperCredit from '@modules/about/presentation/components/DeveloperCredit'
import { useTenantPermissionsStore } from '@store/slices/tenantPermissionsSlice'

const logoApp = require('../../../../assets/logo-arbol-ec.png')
const fondoLogin = require('@assets/backgrounds/screen_login.webp')

export default function LoginScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorAlert, setErrorAlert] = useState({
    visible: false,
    message: '',
  })
  const [successAlert, setSuccessAlert] = useState({
    visible: false,
    message: '',
  })
  const [requiresTenantSetup, setRequiresTenantSetup] = useState(false)

  const [testModeModalVisible, setTestModeModalVisible] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [isOnline, setIsOnline] = useState(false)

  const fadeAnim = React.useRef(new Animated.Value(0)).current
  const slideAnim = React.useRef(new Animated.Value(20)).current

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 800,
        useNativeDriver: true,
      })
    ]).start()

    const unsubscribe = NetInfo.addEventListener(state => {
      setIsOnline(state.isConnected === true && state.isInternetReachable !== false)
    })
    return unsubscribe
  }, [])

  const handleLogin = async () => {
    if (!user.trim() || !pass.trim()) {
      setErrorAlert({
        visible: true,
        message: 'Por favor ingrese su email y contraseña.',
      })
      return
    }

    setLoading(true)
    setRequiresTenantSetup(false)

    try {
      // 1. Intentar login
      const loginResponse = await login({ email: user.trim(), password: pass })

      if (!loginResponse.auth) {
        throw new Error(loginResponse.message || 'Email o contraseña incorrectos.')
      }

      if (loginResponse.accountLogin !== 'approved') {
        throw new Error(
          'Su cuenta aún no ha sido aprobada. Por favor espere la aprobación del administrador.',
        )
      }

      if (!loginResponse.token) {
        throw new Error('No se recibió el token de autenticación.')
      }

      // 5. Verificar el token con el servidor (incluye fallback offline)
      const verifyResponse = await verifyToken(loginResponse.token)

      if (!verifyResponse.auth) {
        throw new Error(
          verifyResponse.userMessage || 'Token inválido. Por favor intente iniciar sesión nuevamente.',
        )
      }

      // 6. Guardar token
      await StorageService.saveToken(loginResponse.token)

      // 6a. Contraseña temporal: la cuenta la creó un administrador y sigue usando el código del
      // correo. La app obliga a cambiarla (modal en el área autenticada), igual que la web.
      useTenantPermissionsStore.getState().setMustChangePassword(
        loginResponse.contrasena_temporal === true ||
          verifyResponse.contrasena_temporal === true ||
          verifyResponse.user?.contrasena_temporal === true,
      )

      // 6b. Tenant activo. El backend embebe el tenant PRINCIPAL en el JWT del login, así que aquí se
      // resuelve y persiste su OBJETO (no solo el id): Inicio, el mapa y Mis Registros leen el objeto, y
      // dejarlo ausente/desactualizado haría que Inicio caiga al selector público o muestre el tenant
      // anterior. Si no se puede resolver, NO entramos a Inicio: guiamos a Configuración.
      const tokenTenantId = getTenantIdFromRawToken(loginResponse.token)
      let activeTenantReady = false
      if (tokenTenantId) {
        const activeTenant = await TenantPreparationService.resolveAndSaveActiveTenant(tokenTenantId)
        activeTenantReady = activeTenant !== null
        if (activeTenantReady) void ensureTenantBoundaryCached(tokenTenantId)
      }
      // Permisos de la asignación en el tenant activo (canRegister/canUpdate), ya en el snapshot local.
      void useTenantPermissionsStore.getState().refresh()

      // 7. Obtener datos del usuario usando el ID del token decodificado
      const userDataResponse = await getUserData(loginResponse.token)

      if (!userDataResponse.auth || !userDataResponse.user) {
        throw new Error('Error al obtener los datos del usuario.')
      }

      // 8. Guardar datos del usuario
      await StorageService.saveUserData(userDataResponse.user)

      // 9. Sincronizar catálogos en background (no bloquea el login)
      SyncCoordinator.sync().catch(() => {})

      // 10. Registrar token de notificaciones push en background
      registerForPushNotifications().catch(() => {})

      // 11. Mostrar mensaje de bienvenida personalizado
      const { nombre, apellido } = userDataResponse.user
      const offlineMessage = verifyResponse.isOffline ? '\n(Modo offline)' : ''
      const tenantMessage = activeTenantReady
        ? ''
        : '\nDebes activar un tenant en Configuración antes de usar el modo operativo.'

      // Solo se entra a Inicio si el tenant activo quedó completamente persistido (id + objeto).
      setRequiresTenantSetup(!activeTenantReady)

      setSuccessAlert({
        visible: true,
        message: `¡Hola ${nombre} ${apellido}! Has iniciado sesión exitosamente.${offlineMessage}${tenantMessage}`,
      })
    } catch (error: any) {
      setErrorAlert({
        visible: true,
        message:
          error?.message || 'Ocurrió un error inesperado. Por favor intente nuevamente.',
      })
    } finally {
      setLoading(false)
    }
  }

  const handleSuccessAlertClose = () => {
    setSuccessAlert({ visible: false, message: '' })
    if (requiresTenantSetup) {
      nav.reset({
        index: 0,
        routes: [
          {
            name: 'AppDrawer',
            params: {
              screen: 'Settings',
              params: { requiredTenantSetup: true },
            },
          },
        ],
      })
      return
    }

    // Llegó una notificación de reporte ciudadano sin sesión: tras el login se abre el reporte.
    // Si no, se entra por Configuración: ahí se ve el avance de la descarga de catálogos y árboles
    // que el login dejó corriendo en segundo plano y se prepara el tenant antes de salir a campo.
    const intent = consumePendingNotificationIntent()
    nav.reset({
      index: 0,
      routes: [{ name: 'AppDrawer', params: intent ? notificationIntentToDrawerParams(intent) : { screen: 'Settings' } }],
    })
  }

  const handleErrorAlertClose = () => {
    setErrorAlert({ visible: false, message: '' })
  }

  return (
    <View style={styles.background}>
      <Image 
        source={fondoLogin} 
        style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} 
        resizeMode="cover" 
      />
      <ScrollView
        style={styles.overlay}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <Animated.View style={[styles.container, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          <View style={styles.logoWrapper}>
            <Image source={logoApp} style={styles.logo} resizeMode="contain" />
            <Text style={styles.welcomeSubtitle}>Inventario Forestal</Text>
            <Text style={styles.welcomeDescription}>Colaborativo, Rápido y Preciso.</Text>
          </View>

          {/* Formulario */}
          <View style={styles.formCard}>
            <View style={styles.inputContainer}>
              <MaterialIcons name="person" size={20} color={colors.primary.dark} style={styles.inputIcon} />
              <TextInput
                style={styles.inputText}
                placeholder="Usuario o Email"
                placeholderTextColor={styles.placeholderText.color}
                value={user}
                onChangeText={setUser}
                autoCapitalize="none"
                keyboardType="email-address"
                returnKeyType="next"
                editable={!loading}
              />
            </View>

            <View style={styles.inputContainer}>
              <MaterialIcons name="lock" size={20} color={colors.primary.dark} style={styles.inputIcon} />
              <TextInput
                style={styles.inputText}
                placeholder="Contraseña"
                placeholderTextColor={styles.placeholderText.color}
                secureTextEntry={!showPass}
                value={pass}
                onChangeText={setPass}
                returnKeyType="done"
                onSubmitEditing={handleLogin}
                editable={!loading}
              />
              <TouchableOpacity
                onPress={() => setShowPass((v) => !v)}
                style={{ padding: 6 }}
                disabled={loading}
              >
                <MaterialIcons name={showPass ? 'visibility-off' : 'visibility'} size={20} color={colors.text.medium} />
              </TouchableOpacity>
            </View>

            {/* Recordarme y Link */}
            <View style={[styles.optionsRow, { marginBottom: 0, paddingBottom: 0 }]}>
              <TouchableOpacity 
                style={styles.checkboxContainer} 
                onPress={() => setRememberMe(!rememberMe)}
                activeOpacity={0.7}
              >
                <View style={[styles.checkboxIcon, rememberMe && styles.checkboxIconChecked]}>
                  {rememberMe && <MaterialIcons name="check" size={14} color={colors.primary.dark} />}
                </View>
                <Text style={styles.checkboxLabel}>Recordarme</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { }} disabled={loading}>
                <Text style={styles.forgotPasswordLink}>¿Olvidaste tu contraseña?</Text>
              </TouchableOpacity>
            </View>
          </View>
          <TouchableOpacity
            style={[styles.buttonContainer, { marginTop: 12 }, loading && { opacity: 0.6 }]}
            onPress={handleLogin}
            activeOpacity={0.85}
            disabled={loading}>
            <View style={styles.button}>
              {loading ? (
                <ActivityIndicator color={colors.primary.dark} size="small" />
              ) : (
                <Text style={styles.buttonText}>Iniciar Sesión</Text>
              )}
            </View>
          </TouchableOpacity>

        {isOnline && (
          <TouchableOpacity
            onPress={() => setTestModeModalVisible(true)}
            disabled={loading}
            activeOpacity={0.7}
            style={styles.testModeButton}>
            <MaterialIcons name="science" size={14} color="rgba(255,255,255,0.5)" />
            <Text style={styles.testModeText}>Probar Demo</Text>
          </TouchableOpacity>
        )}

        <View style={styles.developerCredit}>
          <DeveloperCredit disabled={loading} />
        </View>

        {/* <View style={styles.linksRow}>
          <TouchableOpacity
            style={styles.linkButtonLeft}
            onPress={() => {}}
            disabled={loading}>
            <Text style={styles.linkTextLight}>¿Olvidó su contraseña?</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.linkButtonRight}
            onPress={() => {}}
            disabled={loading}>
            <Text style={styles.linkTextLight}>Registrarse</Text>
          </TouchableOpacity>
        </View> */}
        </Animated.View>
      </ScrollView>

      {testModeModalVisible && (
        <TestModeModal
          visible={true}
          onClose={() => setTestModeModalVisible(false)}
        />
      )}

      {successAlert.visible && (
        <SuccessAlert
          visible={true}
          title="Bienvenido"
          message={successAlert.message}
          onClose={handleSuccessAlertClose}
          buttonText="Continuar"
        />
      )}

      {errorAlert.visible && (
        <ErrorAlert
          visible={true}
          title="Error"
          message={errorAlert.message}
          onClose={handleErrorAlertClose}
          buttonText="Entendido"
        />
      )}
    </View>
  )
}
