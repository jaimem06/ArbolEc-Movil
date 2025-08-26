import React from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, globalTextStyles, globalComponentStyles, borderRadius } from '@styles/theme';
import { useScreenDimensions } from '../hooks/useScreenDimensions';

interface InicioScreenProps {
  navigation: any;
  onToggleDrawer: () => void;
}

export default function InicioScreen({ navigation, onToggleDrawer }: InicioScreenProps) {
  const { width: screenWidth } = useScreenDimensions();

  return (
    <View style={globalComponentStyles.container}>
      {/* Header */}
      <SafeAreaView edges={['top']} style={{ backgroundColor: colors.primary.dark }}>
        <View style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
        }}>
          <TouchableOpacity 
            onPress={onToggleDrawer}
            style={{ 
              padding: spacing.sm,
              borderRadius: borderRadius.sm,
              backgroundColor: colors.primary.medium,
            }}
          >
            <MaterialIcons name="menu" size={24} color={colors.text.primary} />
          </TouchableOpacity>
          
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <MaterialIcons name="home" size={20} color={colors.primary.green} />
            <Text style={[globalTextStyles.heading3, { marginLeft: spacing.sm }]}>
              Inicio
            </Text>
          </View>
          
          <View style={{ width: 40 }} />
        </View>
      </SafeAreaView>

      {/* Content */}
      <ScrollView 
        contentContainerStyle={{ 
          flexGrow: 1,
          justifyContent: 'center',
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.xl,
        }}
      >
        <View style={[
          globalComponentStyles.card,
          {
            maxWidth: screenWidth > 600 ? 500 : '100%',
            alignSelf: 'center',
            width: '100%',
          }
        ]}>
          <View style={{ alignItems: 'center', marginBottom: spacing.lg }}>
            <MaterialIcons name="check-circle" size={48} color={colors.primary.green} />
          </View>
          <Text style={[globalTextStyles.heading2, { textAlign: 'center', marginBottom: spacing.md }]}>
            ¡Bienvenido!
          </Text>
          <Text style={[globalTextStyles.bodyMedium, { textAlign: 'center', marginBottom: spacing.lg }]}>
            Login exitoso. Explora las funcionalidades de la aplicación usando el menú lateral.
          </Text>
          <TouchableOpacity 
            style={[globalComponentStyles.primaryButton, { backgroundColor: colors.primary.green }]}
            onPress={() => navigation.navigate('Ejemplo')}
          >
            <Text style={[globalComponentStyles.primaryButtonText, { color: colors.primary.dark }]}>
              Ir a Ejemplo
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}
