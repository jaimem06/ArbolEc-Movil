import React, { useEffect } from 'react';
import { View, Image, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '@navigation/AppNavigator';
import { colors } from '@styles/theme';

export default function SplashScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  useEffect(() => {
    const timeout = setTimeout(() => navigation.replace('MainTabs', { screen: 'Map' }), 3000);
    return () => clearTimeout(timeout);
  }, []);
  return (
    <View style={styles.container}>
      <Image source={require('@assets/logo.png')} style={styles.logo} />
    </View>
  );
}
const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    alignItems: 'center', 
    justifyContent: 'center',
    backgroundColor: colors.background.primary,
  },
  logo: { 
    width: 200, 
    height: 200, 
    resizeMode: 'contain',
  },
});