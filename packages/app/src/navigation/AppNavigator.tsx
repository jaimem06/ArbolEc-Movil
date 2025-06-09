import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import SplashScreen from '@modules/splash/presentation/screens/SplashScreen';
import MapScreen from '@modules/map/presentation/screens/MapScreen';
import LoginScreen from '@modules/auth/presentation/screens/LoginScreen';
import QRScannerScreen from '@modules/qr/presentation/screens/QRScannerScreen';

export type RootStackParamList = {
  Splash: undefined;
  Map: undefined;
  Login: undefined;
  QRScanner: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="Map" component={MapScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="QRScanner" component={QRScannerScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}