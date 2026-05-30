import React, { useEffect, useState, useRef, memo } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Image, Animated, PanResponder, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { useScreenDimensions } from '../hooks/useScreenDimensions';
import { ErrorAlert, ConfirmationAlert } from '@components/Alerts';
import { StorageService, UserData } from '@utils/storage';
import { getTenantIdFromRawToken, verifyToken } from '@modules/auth/data/authService';
import { drawerStyles } from './DrawerStyles';
import { getLocalTreeCount } from '../screens/RegisterTree/data/localTreeService';

interface CustomDrawerProps {
  navigation: any;
  isOpen: boolean;
  onClose: () => void;
  currentRoute: string;
}

const CustomDrawer = memo(({ navigation, isOpen, onClose, currentRoute }: CustomDrawerProps) => {
  const { width: screenWidth, isTablet } = useScreenDimensions();
  const [userData, setUserData] = useState<UserData | null>(null);
  const [recordsCount, setRecordsCount] = useState(0);

  const slideAnim = useRef(new Animated.Value(-400)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const [hasActiveTenant, setHasActiveTenant] = useState(true);

  // Estados para alertas personalizadas
  const [sessionExpiredAlert, setSessionExpiredAlert] = useState(false);
  const [logoutConfirmAlert, setLogoutConfirmAlert] = useState(false);
  const [logoutErrorAlert, setLogoutErrorAlert] = useState(false);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => gestureState.dx < -10,
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dx < 0) slideAnim.setValue(gestureState.dx);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx < -100 || gestureState.vx < -0.5) {
          closeDrawer();
        } else {
          Animated.spring(slideAnim, {
            toValue: 0,
            useNativeDriver: true,
            tension: 65,
            friction: 11,
          }).start();
        }
      },
    })
  ).current;

  const closeDrawer = () => {
    // Determine closed value based on drawer width (approx)
    const closedValue = isTablet ? -400 : -300;
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: closedValue, duration: 250, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(() => onClose());
  };

  useEffect(() => {
    let mounted = true;

    const loadData = async () => {
      try {
        const [data, token, selectedTenantId] = await Promise.all([
          StorageService.getUserData(),
          StorageService.getToken(),
          StorageService.getSelectedTenantId()
        ]);

        if (!mounted) return;
        
        // Batch updates to minimize renders
        setUserData(data);

        if (token) {
          const tokenTenantId = getTenantIdFromRawToken(token);
          setHasActiveTenant(Boolean(tokenTenantId));
          
          const verifyResponse = await verifyToken(token);
          if (mounted && !verifyResponse.auth) {
            setSessionExpiredAlert(true);
          }
        } else {
          setHasActiveTenant(false);
        }

        const count = await getLocalTreeCount(selectedTenantId ?? undefined);
        if (mounted) setRecordsCount(count);

      } catch (error) {
        console.error('Error loading data in drawer:', error);
      }
    };

    if (isOpen) {
      loadData();
      Animated.parallel([
        Animated.spring(slideAnim, { 
          toValue: 0, 
          useNativeDriver: true, 
          tension: 65, 
          friction: 11 
        }),
        Animated.timing(fadeAnim, { 
          toValue: 1, 
          duration: 300, 
          useNativeDriver: true 
        }),
      ]).start();
    } else {
        const closedValue = isTablet ? -400 : -300;
        slideAnim.setValue(closedValue);
        fadeAnim.setValue(0);
    }

    return () => {
      mounted = false;
    };
  }, [isOpen, isTablet]);

  if (!isOpen) return null;

  // Responsive Styles Configuration
  const drawerWidth = isTablet ? 380 : Math.min(280, screenWidth * 0.85);
  const iconSize = isTablet ? 28 : 22;
  const avatarSize = isTablet ? 90 : 64;
  const avatarTextSize = isTablet ? 36 : 26;
  const fontSizeName = isTablet ? 22 : 16;
  const fontSizeEmail = isTablet ? 14 : 10;
  const fontSizeItem = isTablet ? 18 : 14;
  const itemPadding = isTablet ? 16 : 12;

  const drawerItems = [
    { name: 'Inicio', icon: 'home', route: 'Inicio', badge: null },
    { name: 'Lista de Árboles', icon: 'list', route: 'TreeList', badge: null },
    { name: 'Registro de Árbol', icon: 'nature', route: 'RegisterTree', badge: null },
    { name: 'Mis Registros', icon: 'list-alt', route: 'MyRecords', badge: recordsCount > 0 ? String(recordsCount) : null },
    { name: 'Edicion de Árbol', icon: 'edit', route: 'EditTree', badge: null },
    { name: 'Configuración', icon: 'settings', route: 'Settings', badge: null },
  ];
  const shouldBlockRouteWithoutTenant = (route: string) => !hasActiveTenant && route !== 'Settings';

  const getInitials = (nombre?: string, apellido?: string): string => {
    if (!nombre && !apellido) return 'U';
    return `${nombre?.charAt(0) || ''}${apellido?.charAt(0) || ''}`.toUpperCase();
  };

  const handleLogout = () => {
    setLogoutConfirmAlert(true);
  };

  const handleLogoutConfirm = async () => {
    setLogoutConfirmAlert(false);
    try {
      await StorageService.clearAll();
      closeDrawer();
      setTimeout(() => {
        navigation.reset({ index: 0, routes: [{ name: 'MainTabs', params: { screen: 'Login' } }] });
      }, 300);
    } catch (error) {
      console.error('Error during logout:', error);
      setLogoutErrorAlert(true);
    }
  };

  const handleSessionExpiredClose = async () => {
    setSessionExpiredAlert(false);
    await StorageService.clearAll();
    closeDrawer();
    setTimeout(() => {
      navigation.reset({ index: 0, routes: [{ name: 'MainTabs', params: { screen: 'Login' } }] });
    }, 300);
  };

  return (
    <>
      <Animated.View style={[drawerStyles.overlay, { opacity: fadeAnim }]}>
        <TouchableOpacity style={{ flex: 1 }} onPress={closeDrawer} activeOpacity={1} />
      </Animated.View>

      <Animated.View
        {...panResponder.panHandlers}
        style={[drawerStyles.drawerContainer, { width: drawerWidth, transform: [{ translateX: slideAnim }] }]}
      >
        <SafeAreaView edges={['left', 'top', 'bottom']} style={drawerStyles.safeArea}>
          <View style={[drawerStyles.header, isTablet && { paddingVertical: 30 }]}>
            <TouchableOpacity onPress={closeDrawer} style={[drawerStyles.closeButton, isTablet && { width: 40, height: 40, borderRadius: 20 }]}>
              <MaterialIcons name="close" size={isTablet ? 24 : 18} color={colors.text.primary} />
            </TouchableOpacity>

            <View style={drawerStyles.profileContainer}>
              <View style={[drawerStyles.avatarContainer, { width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2 }]}>
                {userData?.foto ? (
                  <Image source={{ uri: userData.foto }} style={[drawerStyles.avatarImage, { width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2 }]} />
                ) : (
                  <Text style={[drawerStyles.avatarText, { fontSize: avatarTextSize }]}>
                    {getInitials(userData?.nombre, userData?.apellido)}
                  </Text>
                )}
              </View>

              <Text style={[drawerStyles.userName, { fontSize: fontSizeName }]}>
                {userData ? `${userData.nombre} ${userData.apellido}` : 'Cargando...'}
              </Text>

              <View style={[drawerStyles.emailContainer, isTablet && { paddingHorizontal: 16, paddingVertical: 6 }]}>
                <MaterialIcons name="email" size={isTablet ? 16 : 12} color={colors.text.secondary} />
                <Text style={[drawerStyles.emailText, { fontSize: fontSizeEmail }]} numberOfLines={1}>
                  {userData?.email || 'usuario@ejemplo.com'}
                </Text>
              </View>
            </View>
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={drawerStyles.scrollContent} showsVerticalScrollIndicator={false}>
            <View style={drawerStyles.navigationSection}>
              <Text style={[drawerStyles.sectionLabel, isTablet && { fontSize: 13, marginLeft: 20 }]}>NAVEGACIÓN</Text>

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
                  }}
                >
                  <MaterialIcons name="warning-amber" size={16} color={colors.status.warning} />
                  <Text style={{ flex: 1, color: colors.status.warning, fontSize: 12 }}>
                    Debes activar un tenant en Configuración para habilitar el resto de módulos.
                  </Text>
                </View>
              )}

              {drawerItems.map((item, index) => {
                const isActive = currentRoute === item.route;
                const isDisabledByTenant = shouldBlockRouteWithoutTenant(item.route);
                return (
                  <TouchableOpacity
                    key={index}
                    style={[
                      drawerStyles.menuItem,
                      isActive ? drawerStyles.menuItemActive : drawerStyles.menuItemInactive,
                      { paddingVertical: itemPadding },
                      isDisabledByTenant && { opacity: 0.45 },
                    ]}
                    onPress={() => {
                      if (isDisabledByTenant) {
                        Alert.alert(
                          'Tenant requerido',
                          'Primero activa un tenant en Configuración para continuar.'
                        );
                        return;
                      }
                      navigation.navigate(item.route);
                      closeDrawer();
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={[
                      drawerStyles.iconContainer,
                      isActive ? drawerStyles.iconContainerActive : drawerStyles.iconContainerInactive,
                      isTablet && { width: 48, height: 48, borderRadius: 24 }
                    ]}>
                      <MaterialIcons name={item.icon as any} size={iconSize} color={isActive ? colors.primary.green : colors.text.secondary} />
                    </View>

                    <Text style={[
                      drawerStyles.menuItemText,
                      isActive ? drawerStyles.menuItemTextActive : drawerStyles.menuItemTextInactive,
                      { fontSize: fontSizeItem }
                    ]}>
                      {item.name}
                    </Text>

                    {item.badge && (
                      <View style={[
                        drawerStyles.badge, 
                        isTablet && { 
                          minWidth: 28, 
                          height: 28, 
                          borderRadius: 14,
                          paddingHorizontal: 8,
                        }
                      ]}>
                        <Text style={[
                          drawerStyles.badgeText, 
                          isTablet && { fontSize: 14, fontWeight: '700' }
                        ]}>
                          {item.badge}
                        </Text>
                      </View>
                    )}

                    {isActive && <MaterialIcons name="chevron-right" size={isTablet ? 24 : 18} color={colors.primary.green} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          <View style={[drawerStyles.footer, isTablet && { paddingVertical: 24 }]}>
            <View style={drawerStyles.logoContainer}>
              <Text style={[drawerStyles.versionText, isTablet && { fontSize: 12 }]}>v1.0.0</Text>
            </View>

            <TouchableOpacity
              style={[drawerStyles.logoutButton, isTablet && { paddingVertical: 12 }]}
              onPress={handleLogout}
              activeOpacity={0.8}
            >
              <MaterialIcons name="logout" size={isTablet ? 20 : 16} color={colors.status.error} />
              <Text style={[drawerStyles.logoutText, isTablet && { fontSize: 16 }]}>Cerrar Sesión</Text>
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
    </>
  );
});

export default CustomDrawer;
