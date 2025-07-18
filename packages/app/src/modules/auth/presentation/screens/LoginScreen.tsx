import React from 'react';
import { View, TextInput, TouchableOpacity, Text, Image } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '@navigation/AppNavigator';
import { LoginScreenStyles as styles } from '@modules/auth/presentation/styles/LoginScreenStyles';

const logoApp = require('../../../../assets/logo.png');
const userIcon = require('../../../../assets/login_account_icon.png');
const passIcon = require('../../../../assets/lock_icon.png');

export default function LoginScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [user, setUser] = React.useState('');
  const [pass, setPass] = React.useState('');

  const handleLogin = () => {
    // Aquí iría tu lógica de autenticación
    console.log('Usuario:', user);
    console.log('Clave:', pass);
    nav.replace('MainTabs');
  };

  const handleForgotPassword = () => {
    console.log('Olvidó su contraseña');
    // nav.navigate('ForgotPasswordScreen');
  };

  const handleRegister = () => {
    console.log('Registrarse');
    // nav.navigate('RegisterScreen');
  };

  return (
    <View style={styles.container}>
      <Image source={logoApp} style={[styles.logo, { width: 100, height: 100, marginBottom: 24 }]} />

      <View style={{ flexDirection: 'row', alignItems: 'center', ...styles.input, height: 38, marginBottom: 12, borderRadius: 10, paddingHorizontal: 10 }}>
        <Image source={userIcon} style={{ width: 16, height: 16, marginRight: 6 }} />
        <TextInput
          style={{ flex: 1, color: styles.input?.color ?? '#222', fontSize: 14 }}
          placeholder="Usuario"
          placeholderTextColor={styles.placeholderText.color}
          value={user}
          onChangeText={setUser}
          autoCapitalize="none"
          keyboardType="email-address"
        />
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', ...styles.input, height: 38, marginBottom: 12, borderRadius: 10, paddingHorizontal: 10 }}>
        <Image source={passIcon} style={{ width: 16, height: 16, marginRight: 6 }} />
        <TextInput
          style={{ flex: 1, color: styles.input?.color ?? '#222', fontSize: 14 }}
          placeholder="Clave"
          placeholderTextColor={styles.placeholderText.color}
          secureTextEntry
          value={pass}
          onChangeText={setPass}
        />
      </View>

      <TouchableOpacity
        style={[styles.buttonContainer, { marginTop: 12 }]}
        onPress={handleLogin}
        activeOpacity={0.7}
      >
        <View style={[styles.button, { paddingVertical: 10, borderRadius: 10 }]}>
          <Text style={[styles.buttonText, { fontSize: 15 }]}>Iniciar Sesión</Text>
        </View>
      </TouchableOpacity>

      <View style={{ flexDirection: 'row', justifyContent: 'center', width: '100%', marginTop: 10 }}>
        <TouchableOpacity style={[styles.linkButton, { marginTop: 0, marginRight: 12 }]} onPress={handleForgotPassword}>
          <Text style={[styles.linkText, { fontSize: 13 }]}>¿Olvidó su contraseña?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.linkButton, { marginTop: 0 }]} onPress={handleRegister}>
          <Text style={[styles.linkText, { fontSize: 13 }]}>Registrarse</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}