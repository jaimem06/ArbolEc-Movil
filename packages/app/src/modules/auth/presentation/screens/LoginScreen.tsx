import React from 'react';
import { View, TextInput, TouchableOpacity, Text, Image, ImageBackground } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '@navigation/AppNavigator';
import { LoginScreenStyles as styles } from '@modules/auth/presentation/styles/LoginScreenStyles';
import { MaterialIcons } from '@expo/vector-icons';

const logoApp = require('../../../../assets/logo-arbol-ec.png');
const fondoLogin = require('../../../../assets/fondo_login.png');

export default function LoginScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [user, setUser] = React.useState('');
  const [pass, setPass] = React.useState('');
  const [showPass, setShowPass] = React.useState(false);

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
    <ImageBackground source={fondoLogin} style={styles.background} resizeMode="cover">
      <View style={styles.container}>
        <Image source={logoApp} style={styles.logo} />
        <View style={{ height: 120 }} />
        <View style={styles.inputContainer}>
          <MaterialIcons name="person" size={16} color="#666" style={styles.inputIcon} />
          <TextInput
            style={styles.inputText}
            placeholder="Usuario"
            placeholderTextColor={styles.placeholderText.color}
            value={user}
            onChangeText={setUser}
            autoCapitalize="none"
            keyboardType="email-address"
          />
        </View>
        <View style={styles.inputContainer}>
          <MaterialIcons name="lock" size={16} color="#666" style={styles.inputIcon} />
          <TextInput
            style={styles.inputText}
            placeholder="Clave"
            placeholderTextColor={styles.placeholderText.color}
            secureTextEntry={!showPass}
            value={pass}
            onChangeText={setPass}
          />
          <TouchableOpacity
            onPress={() => setShowPass(!showPass)}
            style={{ padding: 4 }}
            accessibilityLabel={showPass ? "Ocultar contraseña" : "Mostrar contraseña"}
          >
            <MaterialIcons name={showPass ? "visibility-off" : "visibility"} size={18} color="#666"
            />
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          style={styles.buttonContainer}
          onPress={handleLogin}
          activeOpacity={0.7}
        >
          <View style={styles.button}>
            <Text style={styles.buttonText}>Iniciar Sesión</Text>
          </View>
        </TouchableOpacity>
        <View style={styles.linksRow}>
          <TouchableOpacity style={styles.linkButtonLeft} onPress={handleForgotPassword}>
            <Text style={styles.linkTextLight}>¿Olvidó su contraseña?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkButtonRight} onPress={handleRegister}>
            <Text style={styles.linkTextLight}>Registrarse</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ImageBackground>
  );
}