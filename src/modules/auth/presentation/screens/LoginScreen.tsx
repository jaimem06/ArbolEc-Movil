import React, { useState } from 'react';
import { View, TextInput, TouchableOpacity, Text, Image, ImageBackground, Alert, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '@navigation/AppNavigator';
import { LoginScreenStyles as styles } from '@modules/auth/presentation/styles/LoginScreenStyles';
import { MaterialIcons } from '@expo/vector-icons';
import { login, getUserData, verifyToken } from '@modules/auth/data/authService';
import { StorageService } from '@utils/storage';
import { colors } from '@styles/theme';

const logoApp = require('../../../../assets/logo-arbol-ec.png');
const fondoLogin = require('../../../../assets/fondo_login.png');

export default function LoginScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    // Validación básica
    if (!user.trim() || !pass.trim()) {
      Alert.alert('Campos requeridos', 'Por favor ingrese su email y contraseña.');
      return;
    }

    setLoading(true);

    try {
      // 1. Intentar login
      const loginResponse = await login({ email: user.trim(), password: pass });

      // 2. Validar respuesta de login
      if (!loginResponse.auth) {
        throw new Error(loginResponse.message || 'Email o contraseña incorrectos.');
      }

      // 3. Verificar estado de la cuenta
      if (loginResponse.accountLogin !== 'approved') {
        throw new Error('Su cuenta aún no ha sido aprobada. Por favor espere la aprobación del administrador.');
      }

      // 4. Verificar que exista el token
      if (!loginResponse.token) {
        throw new Error('No se recibió el token de autenticación.');
      }

      // 5. Verificar el token con el servidor (incluye fallback offline)
      const verifyResponse = await verifyToken(loginResponse.token);
      
      if (!verifyResponse.auth) {
        throw new Error('Token inválido. Por favor intente iniciar sesión nuevamente.');
      }

      // 6. Guardar token
      await StorageService.saveToken(loginResponse.token);

      // 7. Obtener datos del usuario usando el ID del token decodificado
      const userDataResponse = await getUserData(loginResponse.token);

      if (!userDataResponse.auth || !userDataResponse.user) {
        throw new Error('Error al obtener los datos del usuario.');
      }

      // 8. Guardar datos del usuario
      await StorageService.saveUserData(userDataResponse.user);

      // 9. Mostrar mensaje de bienvenida personalizado
      const { nombre, apellido } = userDataResponse.user;
      const offlineMessage = verifyResponse.isOffline ? '\n(Modo offline)' : '';
      Alert.alert(
        'Bienvenido',
        `¡Hola ${nombre} ${apellido}! Has iniciado sesión exitosamente.${offlineMessage}`,
        [
          {
            text: 'Continuar',
            onPress: () => {
              // Usar reset para limpiar el stack de navegación
              nav.reset({
                index: 0,
                routes: [{ name: 'AppDrawer', params: { screen: 'Inicio' } }],
              });
            },
          },
        ]
      );
    } catch (error: any) {
      console.error('Error en handleLogin:', error);
      Alert.alert('Error de inicio de sesión', error?.message || 'Ocurrió un error inesperado. Por favor intente nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ImageBackground source={fondoLogin} style={styles.background} resizeMode="cover">
      <View style={styles.container}>
        <View style={styles.logoWrapper}>
          <Image source={logoApp} style={styles.logo} resizeMode="contain" />
        </View>

        {/* Tarjeta con inputs */}
        <View>
          <View style={styles.inputContainer}>
            <MaterialIcons name="person" size={18} color="#666" style={styles.inputIcon} />
            <TextInput
              style={styles.inputText}
              placeholder="Usuario"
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
            <MaterialIcons name="lock" size={18} color="#666" style={styles.inputIcon} />
            <TextInput
              style={styles.inputText}
              placeholder="Clave"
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
              accessibilityLabel={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              disabled={loading}
            >
              <MaterialIcons name={showPass ? 'visibility-off' : 'visibility'} size={18} color="#666" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.buttonContainer, loading && { opacity: 0.6 }]}
            onPress={handleLogin}
            activeOpacity={0.85}
            disabled={loading}
          >
            <View style={styles.button}>
              {loading ? (
                <ActivityIndicator color={colors.primary.dark} size="small" />
              ) : (
                <Text style={styles.buttonText}>Iniciar Sesión</Text>
              )}
            </View>
          </TouchableOpacity>
        </View>

        <View style={styles.linksRow}>
          <TouchableOpacity style={styles.linkButtonLeft} onPress={() => {}} disabled={loading}>
            <Text style={styles.linkTextLight}>¿Olvidó su contraseña?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkButtonRight} onPress={() => {}} disabled={loading}>
            <Text style={styles.linkTextLight}>Registrarse</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ImageBackground>
  );
}