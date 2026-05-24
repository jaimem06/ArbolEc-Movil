import React, { useEffect, useState, useRef, useCallback } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  Animated,
  PanResponder,
  Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { MaterialIcons } from '@expo/vector-icons'
import { colors } from '@styles/theme'
import { useScreenDimensions } from '../hooks/useScreenDimensions'
import { ErrorAlert, ConfirmationAlert } from '@components/Alerts'
import { StorageService, UserData } from '@utils/storage'
import {
  getTenantIdFromRawToken,
  verifyToken,
  isTestSessionExpired,
} from '@modules/auth/data/authService'
import { drawerStyles } from './DrawerStyles'
import { getLocalTreeCount } from '../screens/RegisterTree/data/localTreeService'
import TestModeFeedbackModal from '@modules/auth/presentation/components/TestModeFeedbackModal'

interface CustomDrawerProps {
  navigation: any
  isOpen: boolean
  onClose: () => void
  currentRoute: string
}

export default function CustomDrawer({
  navigation,
  isOpen,
  onClose,
  currentRoute,
}: CustomDrawerProps) {
  const { width: screenWidth, isTablet } = useScreenDimensions()
  const [userData, setUserData] = useState<UserData | null>(null)
  const [recordsCount, setRecordsCount] = useState(0)
  const [slideAnim] = useState(new Animated.Value(-400)) // Increased offset for wider drawer
  const [fadeAnim] = useState(new Animated.Value(0))
  const [hasActiveTenant, setHasActiveTenant] = useState(true)
  const [isPublicMode, setIsPublicMode] = useState(false)

  // Estados para alertas personalizadas
  const [sessionExpiredAlert, setSessionExpiredAlert] = useState(false)
  const [logoutConfirmAlert, setLogoutConfirmAlert] = useState(false)
  const [logoutErrorAlert, setLogoutErrorAlert] = useState(false)
  const [feedbackModalVisible, setFeedbackModalVisible] = useState(false)
  const [testSessionExpiredModalVisible, setTestSessionExpiredModalVisible] = useState(false)
  const testSessionExpiredShownRef = useRef(false)
  const testSessionCheckIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const checkTestSessionExpiration = useCallback(async () => {
    if (testSessionExpiredShownRef.current) return
    const publicMode = await StorageService.getPublicMode()
    if (!publicMode) return
    const testSessionEndDate = await StorageService.getTestModeEndDate()
    if (!testSessionEndDate) return
    if (isTestSessionExpired(testSessionEndDate)) {
      testSessionExpiredShownRef.current = true
      setTestSessionExpiredModalVisible(true)
    }
  }, [])

  useEffect(() => {
    StorageService.getPublicMode().then(setIsPublicMode)
  }, [])

  useEffect(() => {
    const startPolling = async () => {
      const publicMode = await StorageService.getPublicMode()
      if (!publicMode) return
      testSessionCheckIntervalRef.current = setInterval(() => {
        checkTestSessionExpiration()
      }, 60_000)
    }
    startPolling()
    return () => {
      if (testSessionCheckIntervalRef.current) {
        clearInterval(testSessionCheckIntervalRef.current)
        testSessionCheckIntervalRef.current = null
      }
    }
  }, [checkTestSessionExpiration])

  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, gestureState) => gestureState.dx < -10,
    onPanResponderMove: (_, gestureState) => {
      if (gestureState.dx < 0) slideAnim.setValue(gestureState.dx)
    },
    onPanResponderRelease: (_, gestureState) => {
      if (gestureState.dx < -100 || gestureState.vx < -0.5) {
        closeDrawer()
      } else {
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver: true,
          tension: 65,
          friction: 11,
        }).start()
      }
    },
  })

  const closeDrawer = () => {
    // Determine closed value based on drawer width (approx)
    const closedValue = isTablet ? -400 : -300
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: closedValue,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(() => onClose())
  }

  useEffect(() => {
    const loadUserData = async () => {
      try {
        const data = await StorageService.getUserData()
        setUserData(data)
        const publicMode = await StorageService.getPublicMode()
        setIsPublicMode(publicMode)

        // Verificar token cuando se abre el drawer
        const token = await StorageService.getToken()
        if (token) {
          const tokenTenantId = getTenantIdFromRawToken(token)
          setHasActiveTenant(Boolean(tokenTenantId))
          if (tokenTenantId) {
            await StorageService.saveSelectedTenantId(tokenTenantId)
          }

          const verifyResponse = await verifyToken(token)
          if (!verifyResponse.auth) {
            // Token expirado o inválido, cerrar sesión automáticamente
            setSessionExpiredAlert(true)
          }
        } else {
          setHasActiveTenant(false)
        }
      } catch (error) {
        console.error('Error loading user data in drawer:', error)
      }
    }

    const loadRecordsCount = async () => {
      const selectedTenantId = await StorageService.getSelectedTenantId()
      const count = await getLocalTreeCount(selectedTenantId ?? undefined)
      setRecordsCount(count)
    }

    if (isOpen) {
      loadUserData()
      loadRecordsCount()
      checkTestSessionExpiration()
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver: true,
          tension: 65,
          friction: 11,
        }),
        Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
      ]).start()
    }
  }, [isOpen, checkTestSessionExpiration])

  if (!isOpen) return null

  // Responsive Styles Configuration
  const drawerWidth = isTablet ? 380 : Math.min(280, screenWidth * 0.85)
  const iconSize = isTablet ? 28 : 22
  const avatarSize = isTablet ? 90 : 64
  const avatarTextSize = isTablet ? 36 : 26
  const fontSizeName = isTablet ? 22 : 16
  const fontSizeEmail = isTablet ? 14 : 10
  const fontSizeItem = isTablet ? 18 : 14
  const itemPadding = isTablet ? 16 : 12

  const drawerItems = [
    { name: 'Inicio', icon: 'home', route: 'Inicio', badge: null },
    { name: 'Lista de Árboles', icon: 'list', route: 'TreeList', badge: null },
    { name: 'Registrar Árbol', icon: 'nature', route: 'RegisterTree', badge: null },
    {
      name: 'Mis Registros',
      icon: 'list-alt',
      route: 'MyRecords',
      badge: recordsCount > 0 ? String(recordsCount) : null,
    },
    // { name: 'Edicion de Árbol', icon: 'edit', route: 'EditTree', badge: null },
    { name: 'Configuración', icon: 'settings', route: 'Settings', badge: null },
  ]
  const shouldBlockRouteWithoutTenant = (route: string) =>
    !hasActiveTenant && route !== 'Settings'
  const shouldBlockRouteInTestMode = (route: string) =>
    isPublicMode && route === 'Settings'

  const getInitials = (nombre?: string, apellido?: string): string => {
    if (!nombre && !apellido) return 'U'
    return `${nombre?.charAt(0) || ''}${apellido?.charAt(0) || ''}`.toUpperCase()
  }

  const handleLogout = () => {
    if (isPublicMode) {
      setFeedbackModalVisible(true)
    } else {
      setLogoutConfirmAlert(true)
    }
  }

  const doLogout = async () => {
    try {
      await StorageService.clearAll()
      closeDrawer()
      setTimeout(() => {
        navigation.reset({
          index: 0,
          routes: [{ name: 'MainTabs', params: { screen: 'Login' } }],
        })
      }, 300)
    } catch (error) {
      console.error('Error during logout:', error)
      setLogoutErrorAlert(true)
    }
  }

  const handleLogoutConfirm = async () => {
    setLogoutConfirmAlert(false)
    await doLogout()
  }

  const handleTestSessionExpiredFeedbackDone = async () => {
    setTestSessionExpiredModalVisible(false)
    testSessionExpiredShownRef.current = false
    if (testSessionCheckIntervalRef.current) {
      clearInterval(testSessionCheckIntervalRef.current)
      testSessionCheckIntervalRef.current = null
    }
    await doLogout()
  }

  const handleFeedbackDone = async () => {
    setFeedbackModalVisible(false)
    await doLogout()
  }

  const handleSessionExpiredClose = async () => {
    setSessionExpiredAlert(false)
    await StorageService.clearAll()
    closeDrawer()
    setTimeout(() => {
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs', params: { screen: 'Login' } }],
      })
    }, 300)
  }

  return (
    <>
      <Animated.View style={[drawerStyles.overlay, { opacity: fadeAnim }]}>
        <TouchableOpacity style={{ flex: 1 }} onPress={closeDrawer} activeOpacity={1} />
      </Animated.View>

      <Animated.View
        {...panResponder.panHandlers}
        style={[
          drawerStyles.drawerContainer,
          { width: drawerWidth, transform: [{ translateX: slideAnim }] },
        ]}>
        <SafeAreaView edges={['left', 'top', 'bottom']} style={drawerStyles.safeArea}>
          {isPublicMode && (
            <View
              style={{
                backgroundColor: '#FF8C00',
                paddingVertical: 7,
                paddingHorizontal: 12,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}>
              <MaterialIcons name="schedule" size={14} color="#fff" />
              <Text
                style={{
                  color: '#fff',
                  fontWeight: '700',
                  fontSize: 12,
                  letterSpacing: 0.2,
                }}>
                Modo pruebas — árboles temporales hasta finalizar la sesión de pruebas
              </Text>
            </View>
          )}
          <View style={[drawerStyles.header, isTablet && { paddingVertical: 30 }]}>
            <TouchableOpacity
              onPress={closeDrawer}
              style={[
                drawerStyles.closeButton,
                isTablet && { width: 40, height: 40, borderRadius: 20 },
              ]}>
              <MaterialIcons
                name="close"
                size={isTablet ? 24 : 18}
                color={colors.text.primary}
              />
            </TouchableOpacity>

            <View style={drawerStyles.profileContainer}>
              <View
                style={[
                  drawerStyles.avatarContainer,
                  { width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2 },
                ]}>
                {userData?.foto ? (
                  <Image
                    source={{ uri: userData.foto }}
                    style={[
                      drawerStyles.avatarImage,
                      {
                        width: avatarSize,
                        height: avatarSize,
                        borderRadius: avatarSize / 2,
                      },
                    ]}
                  />
                ) : (
                  <Text style={[drawerStyles.avatarText, { fontSize: avatarTextSize }]}>
                    {getInitials(userData?.nombre, userData?.apellido)}
                  </Text>
                )}
              </View>

              <Text style={[drawerStyles.userName, { fontSize: fontSizeName }]}>
                {userData ? `${userData.nombre} ${userData.apellido}` : 'Cargando...'}
              </Text>

              <View
                style={[
                  drawerStyles.emailContainer,
                  isTablet && { paddingHorizontal: 16, paddingVertical: 6 },
                ]}>
                <MaterialIcons
                  name="email"
                  size={isTablet ? 16 : 12}
                  color={colors.text.secondary}
                />
                <Text
                  style={[drawerStyles.emailText, { fontSize: fontSizeEmail }]}
                  numberOfLines={1}>
                  {userData?.email || 'usuario@ejemplo.com'}
                </Text>
              </View>
            </View>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={drawerStyles.scrollContent}
            showsVerticalScrollIndicator={false}>
            <View style={drawerStyles.navigationSection}>
              <Text
                style={[
                  drawerStyles.sectionLabel,
                  isTablet && { fontSize: 13, marginLeft: 20 },
                ]}>
                NAVEGACIÓN
              </Text>

              {!hasActiveTenant && (
                <View
                  style={{
                    marginHorizontal: 12,
                    marginBottom: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    borderRadius: 10,
                    backgroundColor: `${colors.status.warning}22`,
                    borderWidth: 1,
                    borderColor: `${colors.status.warning}44`,
                    flexDirection: 'row',
                    gap: 8,
                    alignItems: 'center',
                  }}>
                  <MaterialIcons
                    name="warning-amber"
                    size={16}
                    color={colors.status.warning}
                  />
                  <Text style={{ flex: 1, color: colors.status.warning, fontSize: 12 }}>
                    Debes activar un tenant en Configuración para habilitar el resto de
                    módulos.
                  </Text>
                </View>
              )}

              {drawerItems.map((item, index) => {
                const isActive = currentRoute === item.route
                const isDisabledByTenant = shouldBlockRouteWithoutTenant(item.route)
                const isBlockedByTestMode = shouldBlockRouteInTestMode(item.route)
                const isDisabled = isDisabledByTenant || isBlockedByTestMode
                return (
                  <TouchableOpacity
                    key={index}
                    style={[
                      drawerStyles.menuItem,
                      isActive
                        ? drawerStyles.menuItemActive
                        : drawerStyles.menuItemInactive,
                      { paddingVertical: itemPadding },
                      isDisabled && { opacity: 0.45 },
                    ]}
                    onPress={() => {
                      if (isDisabledByTenant) {
                        Alert.alert(
                          'Tenant requerido',
                          'Primero activa un tenant en Configuración para continuar.',
                        )
                        return
                      }
                      if (isBlockedByTestMode) {
                        Alert.alert(
                          'No disponible en modo pruebas',
                          'La configuración de tenants no está disponible en modo pruebas.',
                        )
                        return
                      }
                      if (item.route === 'RegisterTree') {
                        navigation.navigate('RegisterTree', {
                          formSessionKey: String(Date.now()),
                          localTreeId: undefined,
                          initialData: undefined,
                        });
                      } else {
                        navigation.navigate(item.route);
                      }
                      closeDrawer()
                    }}
                    activeOpacity={0.7}>
                    <View
                      style={[
                        drawerStyles.iconContainer,
                        isActive
                          ? drawerStyles.iconContainerActive
                          : drawerStyles.iconContainerInactive,
                        isTablet && { width: 48, height: 48, borderRadius: 24 },
                      ]}>
                      <MaterialIcons
                        name={item.icon as any}
                        size={iconSize}
                        color={isActive ? colors.primary.green : colors.text.secondary}
                      />
                    </View>

                    <Text
                      style={[
                        drawerStyles.menuItemText,
                        isActive
                          ? drawerStyles.menuItemTextActive
                          : drawerStyles.menuItemTextInactive,
                        { fontSize: fontSizeItem },
                      ]}>
                      {item.name}
                    </Text>

                    {item.badge && (
                      <View
                        style={[
                          drawerStyles.badge,
                          isTablet && {
                            minWidth: 28,
                            height: 28,
                            borderRadius: 14,
                            paddingHorizontal: 8,
                          },
                        ]}>
                        <Text
                          style={[
                            drawerStyles.badgeText,
                            isTablet && { fontSize: 14, fontWeight: '700' },
                          ]}>
                          {item.badge}
                        </Text>
                      </View>
                    )}

                    {isActive && (
                      <MaterialIcons
                        name="chevron-right"
                        size={isTablet ? 24 : 18}
                        color={colors.primary.green}
                      />
                    )}
                  </TouchableOpacity>
                )
              })}
            </View>
          </ScrollView>

          <View style={[drawerStyles.footer, isTablet && { paddingVertical: 24 }]}>
            <View style={drawerStyles.logoContainer}>
              <Text style={[drawerStyles.versionText, isTablet && { fontSize: 12 }]}>
                v1.0.0
              </Text>
            </View>

            <TouchableOpacity
              style={[drawerStyles.logoutButton, isTablet && { paddingVertical: 12 }]}
              onPress={handleLogout}
              activeOpacity={0.8}>
              <MaterialIcons
                name="logout"
                size={isTablet ? 20 : 16}
                color={colors.status.error}
              />
              <Text style={[drawerStyles.logoutText, isTablet && { fontSize: 16 }]}>
                Cerrar Sesión
              </Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Animated.View>

      {/* Alertas Personalizadas */}
      <ErrorAlert
        visible={sessionExpiredAlert}
        title="Sesión expirada"
        message="Tu sesión ha expirado. Por favor inicia sesión nuevamente."
        onClose={handleSessionExpiredClose}
      />

      <ConfirmationAlert
        visible={logoutConfirmAlert}
        title="Cerrar Sesión"
        message="¿Estás seguro que deseas cerrar sesión?"
        onCancel={() => setLogoutConfirmAlert(false)}
        onConfirm={handleLogoutConfirm}
        cancelText="Cancelar"
        confirmText="Cerrar Sesión"
        variant="warning"
      />

      <ErrorAlert
        visible={logoutErrorAlert}
        title="Error"
        message="Ocurrió un error al cerrar sesión. Por favor intente nuevamente."
        onClose={() => setLogoutErrorAlert(false)}
      />

      <TestModeFeedbackModal visible={feedbackModalVisible} onSubmit={handleFeedbackDone} />

      <TestModeFeedbackModal
        visible={testSessionExpiredModalVisible}
        onSubmit={handleTestSessionExpiredFeedbackDone}
        sessionExpired={true}
      />
    </>
  )
}
