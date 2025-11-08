import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, globalTextStyles, globalComponentStyles, borderRadius } from '@styles/theme';
import { useScreenDimensions } from '../hooks/useScreenDimensions';

interface EditTreeScreenProps {
  navigation: any;
  onToggleDrawer: () => void;
}

export default function EditTreeScreen({ navigation, onToggleDrawer }: EditTreeScreenProps) {
  const { width: screenWidth } = useScreenDimensions();

  const [treeName, setTreeName] = useState('');
  const [treeSpecies, setTreeSpecies] = useState('');

  const handleRegister = () => {
    console.log('Registering tree:', { name: treeName, species: treeSpecies });
    navigation.goBack();
  };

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
            <MaterialIcons name="park" size={20} color={colors.primary.green} />
            <Text style={[globalTextStyles.heading3, { marginLeft: spacing.sm }]}>
              Registro de Árbol
            </Text>
          </View>

          <TouchableOpacity onPress={() => navigation.goBack()}>
            <MaterialIcons name="arrow-back" size={24} color={colors.text.primary} />
          </TouchableOpacity>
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
          <View style={{ alignItems: 'center', marginBottom: spacing.xl }}>
            <MaterialIcons name="park" size={64} color={colors.primary.green} />
            <Text style={[globalTextStyles.heading2, { marginTop: spacing.md, textAlign: 'center' }]}>
              Registrar Nuevo Árbol
            </Text>
            <Text style={[globalTextStyles.bodyMedium, { marginTop: spacing.sm, textAlign: 'center', color: colors.text.secondary }]}>
              Ingresa la información básica del árbol
            </Text>
          </View>

          {/* Form Fields */}
          <View style={{ gap: spacing.lg }}>
            <View>
              <Text style={[globalTextStyles.bodyMedium, { marginBottom: spacing.xs, color: colors.text.secondary }]}>
                Nombre del Árbol
              </Text>
              <TextInput
                style={{
                  backgroundColor: colors.background.dark,
                  borderRadius: borderRadius.md,
                  padding: spacing.md,
                  color: colors.text.primary,
                  fontSize: 16,
                  borderWidth: 1,
                  borderColor: colors.primary.medium,
                }}
                placeholder="Ej: Árbol del parque"
                placeholderTextColor={colors.text.tertiary}
                value={treeName}
                onChangeText={setTreeName}
              />
            </View>

            <View>
              <Text style={[globalTextStyles.bodyMedium, { marginBottom: spacing.xs, color: colors.text.secondary }]}>
                Especie
              </Text>
              <TextInput
                style={{
                  backgroundColor: colors.background.dark,
                  borderRadius: borderRadius.md,
                  padding: spacing.md,
                  color: colors.text.primary,
                  fontSize: 16,
                  borderWidth: 1,
                  borderColor: colors.primary.medium,
                }}
                placeholder="Ej: Ceiba pentandra"
                placeholderTextColor={colors.text.tertiary}
                value={treeSpecies}
                onChangeText={setTreeSpecies}
              />
            </View>
          </View>
          <TouchableOpacity
            style={[globalComponentStyles.primaryButton, { backgroundColor: colors.primary.green, marginTop: spacing.xl }]}
            onPress={handleRegister}
          >
            <Text style={[globalComponentStyles.primaryButtonText, { color: colors.primary.dark }]}>
              Registrar Árbol
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}
