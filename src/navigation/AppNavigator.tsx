import React from 'react';
import { NavigationContainer, NavigatorScreenParams } from '@react-navigation/native';
import { navigationRef } from './navigationRef';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StyleSheet, Pressable } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Pantallas:
import SplashScreen from '@modules/splash/presentation/screens/SplashScreen';
import MapScreen from '@modules/map/presentation/screens/MapScreen';
import LoginScreen from '@modules/auth/presentation/screens/LoginScreen';
import DeveloperScreen from '@modules/about/presentation/screens/DeveloperScreen';
import QRScannerScreen from '@modules/qr/presentation/screens/QRScannerScreen';
import QRInfoScreen from '@modules/qr-infoTree/presentation/screens/QRInfoScreen';
import CitizenReportScreen from '@modules/citizenReport/presentation/screens/CitizenReportScreen';
import DrawerNavigator, { DrawerParamList } from '@navigation/DrawerNavigator';

export type MainTabParamList = {
  Map:
    | {
        centerLat?: number;
        centerLng?: number;
        targetId?: string;
        targetCode?: string;
        /** Marca de tiempo del destino: permite volver a centrar aunque sea el mismo árbol. */
        targetAt?: number;
        /** Llega desde "Reportar sin QR": el mapa pide tocar el árbol a reportar. */
        selectForReport?: boolean;
      }
    | undefined;
  Login: undefined;
  QRScanner: undefined;
};

export type RootStackParamList = {
  Developer: undefined;
  Splash: undefined;
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  AppDrawer: NavigatorScreenParams<DrawerParamList> | undefined;
  QRInfo: {
    treeData: {
      properties: {
        id: string;
        code: string;
        specie: {
          commonName: string;
          scientificName: string;
          family: string;
        };
        site: {
          name: string;
          section: string;
        };
        diameter: string;
        totalHeight: string;
        carbonStored: string;
        carbon?: { biomassKg: number; carbonKg: number } | null;
        location?: { lat: number; lng: number } | null;
        health: {
          disease: number;
          pest: number;
          physicalProblem: number;
          risks: string;
        };
      };
    };
    /** Abierto desde la bandeja de reportes: no se ofrece crear otro reporte. */
    hideReport?: boolean;
  };
  /** Formulario público de reporte ciudadano (no requiere sesión). */
  CitizenReport: {
    treeId: string;
    treeCode?: string;
    specieName?: string;
    treeLat?: number;
    treeLng?: number;
  };
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

interface TabRouteConfig {
  name: keyof MainTabParamList;
  component: React.ComponentType<any>;
  iconName: keyof typeof MaterialIcons.glyphMap;
  title: string;
}

const tabRoutes: TabRouteConfig[] = [
  {
    name: 'Map',
    component: MapScreen,
    iconName: 'map',
    title: 'Mapa',
  },
  {
    name: 'QRScanner',
    component: QRScannerScreen,
    iconName: 'qr-code-scanner',
    title: 'Escanear QR',
  },
  {
    name: 'Login',
    component: LoginScreen,
    iconName: 'person',
    title: 'Iniciar Sesión',
  },
];

const iconSize = 32;

const styles = StyleSheet.create({
  // No longer need tabIcon style
});

function MainTabNavigator() {
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarShowLabel: false,
        tabBarButton: (props) => {
          return (
            <Pressable
              onPress={props.onPress}
              accessibilityState={props.accessibilityState}
              style={{
                alignItems: 'center',
                justifyContent: 'center',
                flex: 1,
              }}
            >
              {props.children}
            </Pressable>
          );
        },
        tabBarIcon: ({ focused }) => {
          const config = tabRoutes.find(r => r.name === route.name);
          if (!config) return null;
          return (
            <MaterialIcons
              name={config.iconName}
              size={iconSize}
              color={focused ? colors.primary.green : colors.text.tertiary}
            />
          );
        },
        tabBarActiveTintColor: colors.primary.green,
        tabBarInactiveTintColor: colors.text.tertiary,
        tabBarStyle: {
          backgroundColor: colors.primary.dark,
          paddingBottom: insets.bottom,
        },
        tabBarItemStyle: {
          alignItems: 'center',
          justifyContent: 'center',
        }
      })}
    >
      {tabRoutes.map(tab => (
        <Tab.Screen
          key={tab.name}
          name={tab.name}
          component={tab.component}
          options={{
            tabBarLabel: () => null,
          }}
        />
      ))}
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator 
        screenOptions={{ headerShown: false, animation: 'fade' }}
      >
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="MainTabs" component={MainTabNavigator} />
        <Stack.Screen name="AppDrawer" component={DrawerNavigator} />
        <Stack.Screen name="QRInfo" component={QRInfoScreen} />
        <Stack.Screen name="CitizenReport" component={CitizenReportScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="Developer" component={DeveloperScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
