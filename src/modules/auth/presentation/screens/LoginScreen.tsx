import React, { useState, useEffect } from 'react'
import {
  View,
  TextInput,
  TouchableOpacity,
  Text,
  Image,
  ImageBackground,
  ActivityIndicator,
} from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import NetInfo from '@react-native-community/netinfo'
import Animated, { useSharedValue, useAnimatedStyle, withTiming, withRepeat } from 'react-native-reanimated'
import { RootStackParamList } from '@navigation/AppNavigator'
import { LoginScreenStyles as styles } from '@modules/auth/presentation/styles/LoginScreenStyles'
import { MaterialIcons } from '@expo/vector-icons'
import {
  login,
  getUserData,
  getTenantIdFromRawToken,
  verifyToken,
} from '@modules/auth/data/authService'
import { StorageService } from '@utils/storage'
import { SyncCoordinator } from '@sync/SyncCoordinator'
import { registerForPushNotifications } from '@services/NotificationService'
import { colors } from '@styles/theme'
import { SuccessAlert, ErrorAlert } from '@components/Alerts'
import TestModeModal from '@modules/auth/presentation/components/TestModeModal'

const logoApp = require('../../../../assets/logo-arbol-ec.png')
const fondoLogin = require('@assets/backgrounds/screen_login.png')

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

  // Animaciones de fondo
  const anim1 = useSharedValue(0)
  const anim2 = useSharedValue(0)
  const anim3 = useSharedValue(0)

  useEffect(() => {
    anim1.value = withRepeat(withTiming(1, { duration: 15000 }), -1, true)
    anim2.value = withRepeat(withTiming(1, { duration: 18000 }), -1, true)
    anim3.value = withRepeat(withTiming(1, { duration: 12000 }), -1, true)
  }, [])

  const styleAnim1 = useAnimatedStyle(() => {
    return {
      transform: [
        { translateX: anim1.value * 50 - 25 },
        { translateY: anim1.value * 60 - 30 },
        { scale: 1 + anim1.value * 0.2 },
      ],
      opacity: 0.3 + anim1.value * 0.2,
    }
  })

  const styleAnim2 = useAnimatedStyle(() => {
    return {
      transform: [
        { translateX: -(anim2.value * 60) + 30 },
        { translateY: anim2.value * 40 - 20 },
        { scale: 1 + anim2.value * 0.3 },
      ],
      opacity: 0.2 + anim2.value * 0.2,
    }
  })

  const styleAnim3 = useAnimatedStyle(() => {
    return {
      transform: [
        { translateX: anim3.value * 40 - 20 },
        { translateY: -(anim3.value * 50) + 25 },
        { scale: 1 + anim3.value * 0.1 },
      ],
      opacity: 0.25 + anim3.value * 0.15,
    }
  })

  useEffect(() => {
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
        throw new Error('Token inválido. Por favor intente iniciar sesión nuevamente.')
      }

      // 6. Guardar token
      await StorageService.saveToken(loginResponse.token)
      const tokenTenantId = getTenantIdFromRawToken(loginResponse.token)
      if (tokenTenantId) {
        await StorageService.saveSelectedTenantId(tokenTenantId)
      }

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
      const tenantMessage = tokenTenantId
        ? ''
        : '\nDebes activar un tenant en Configuración antes de usar el modo operativo.'

      setRequiresTenantSetup(!tokenTenantId)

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

    nav.reset({
      index: 0,
      routes: [{ name: 'AppDrawer', params: { screen: 'Inicio' } }],
    })
  }

  const handleErrorAlertClose = () => {
    setErrorAlert({ visible: false, message: '' })
  }

  return (
    <ImageBackground source={fondoLogin} style={styles.background} resizeMode="cover">
      <Animated.View style={[styles.animatedCircle, styles.circle1, styleAnim1]} />
      <Animated.View style={[styles.animatedCircle, styles.circle2, styleAnim2]} />
      <Animated.View style={[styles.animatedCircle, styles.circle3, styleAnim3]} />
      <View style={styles.overlay}>
        <View style={styles.container}>
        <View style={styles.logoWrapper}>
          <Image source={logoApp} style={styles.logo} resizeMode="contain" />
        </View>



          {/* Formulario */}
          <View style={[{ width: '100%' }]}>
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
            <View style={styles.optionsRow}>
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

            {/* Botón Principal */}
            <TouchableOpacity
              onPress={() => setShowPass(v => !v)}
              style={{ padding: 6 }}
              accessibilityLabel={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              disabled={loading}>
              <MaterialIcons
                name={showPass ? 'visibility-off' : 'visibility'}
                size={18}
                color="#666"
              />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.buttonContainer, loading && { opacity: 0.6 }]}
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
            style={[styles.buttonContainer, loading && { opacity: 0.6 }]}>
            <View style={styles.button}>
              {/* <MaterialIcons name="science" size={16} color="#B8F28A" /> */}
              <Text style={styles.buttonText}>Modo Pruebas</Text>
            </View>
          </TouchableOpacity>
        )}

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
      </View>
      </View>

      <TestModeModal
        visible={testModeModalVisible}
        onClose={() => setTestModeModalVisible(false)}
      />

      <SuccessAlert
        visible={successAlert.visible}
        title="Bienvenido"
        message={successAlert.message}
        onClose={handleSuccessAlertClose}
        buttonText="Continuar"
      />

      <ErrorAlert
        visible={errorAlert.visible}
        title="Error"
        message={errorAlert.message}
        onClose={handleErrorAlertClose}
        buttonText="Entendido"
      />
    </ImageBackground>
  )
}
