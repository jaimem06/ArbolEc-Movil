import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Image, StyleSheet, ImageSourcePropType } from 'react-native';

// Pantallas:
import SplashScreen from '@modules/splash/presentation/screens/SplashScreen';
import MapScreen from '@modules/map/presentation/screens/MapScreen';
import LoginScreen from '@modules/auth/presentation/screens/LoginScreen';
import QRScannerScreen from '@modules/qr/presentation/screens/QRScannerScreen';

export type RootStackParamList = {
  Splash: undefined;
  MainTabs: { screen?: keyof MainTabParamList } | undefined;
};

export type MainTabParamList = {
  Map: undefined;
  Login: undefined;
  QRScanner: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

interface TabRouteConfig {
  name: keyof MainTabParamList;
  component: React.ComponentType<any>;
  icon: ImageSourcePropType;
  title: string;
}

const tabRoutes: TabRouteConfig[] = [
  {
    name: 'Map',
    component: MapScreen,
    icon: require('../assets/map_icon.png'),
    title: 'Mapa',
  },
  {
    name: 'QRScanner',
    component: QRScannerScreen,
    icon: require('../assets/qr_code_icon.png'),
    title: 'Escanear QR',
  },
  {
    name: 'Login',
    component: LoginScreen,
    icon: require('../assets/login_account_icon.png'),
    title: 'Iniciar Sesión',
  },
];

const iconSize = 26;

const styles = StyleSheet.create({
  tabIcon: {
    width: iconSize,
    height: iconSize,
    resizeMode: 'contain',
  },
});


function MainTabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarShowLabel: false,
        tabBarIcon: ({ focused }) => {
          const config = tabRoutes.find(r => r.name === route.name);
          if (!config) return null;

          return (
            <Image
              source={config.icon}
              style={[
                styles.tabIcon,
                { tintColor: focused ? '#A0E67E' : 'gray' }
              ]}
            />
          );
        },
        tabBarActiveTintColor: '#A0E67E',
        tabBarInactiveTintColor: 'gray',
        tabBarStyle: {
          backgroundColor: '#1E3B4F',
          height: 40,
          borderTopWidth: 0, 
          justifyContent: 'space-around',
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
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="MainTabs" component={MainTabNavigator} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}