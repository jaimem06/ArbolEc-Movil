import React from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, globalTextStyles, borderRadius, shadows } from '@styles/theme';
import { useScreenDimensions } from '../hooks/useScreenDimensions';

interface CustomDrawerProps {
  navigation: any;
  isOpen: boolean;
  onClose: () => void;
  currentRoute: string;
}

export default function CustomDrawer({ navigation, isOpen, onClose, currentRoute }: CustomDrawerProps) {
  const { width: screenWidth } = useScreenDimensions();
  
  if (!isOpen) return null;

  const drawerWidth = Math.min(280, screenWidth * 0.8);
  
  const drawerItems = [
    { name: 'Inicio', icon: 'home', route: 'Inicio' },
    { name: 'Ejemplo', icon: 'explore', route: 'Ejemplo' },
    { name: 'Configuración', icon: 'settings', route: 'Ejemplo' },
    { name: 'Perfil', icon: 'person', route: 'Ejemplo' },
    { name: 'Registro de Árbol', icon: 'nature', route: 'RegisterTree' },
  ];

  return (
    <>
      {/* Overlay */}
      <TouchableOpacity 
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          zIndex: 998,
        }}
        onPress={onClose}
        activeOpacity={1}
      />
      
      {/* Drawer */}
      <SafeAreaView 
        edges={['left', 'top', 'bottom']}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          bottom: 0,
          width: drawerWidth,
          backgroundColor: colors.primary.dark,
          zIndex: 999,
          ...shadows.lg,
        }}
      >
        {/* Header del drawer */}
        <View style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.xl,
          borderBottomWidth: 1,
          borderBottomColor: colors.primary.medium,
          backgroundColor: colors.primary.medium,
        }}>
          <View style={{ flex: 1 }}>
            <Text style={[globalTextStyles.heading3, { color: colors.primary.green }]}>
              Menú Principal
            </Text>
            <Text style={[globalTextStyles.caption, { color: colors.text.secondary, marginTop: spacing.xs }]}>
              Navegación de la app
            </Text>
          </View>
          <TouchableOpacity 
            onPress={onClose} 
            style={{ 
              padding: spacing.sm,
              borderRadius: borderRadius.base,
              backgroundColor: colors.primary.dark,
            }}
          >
            <MaterialIcons name="close" size={20} color={colors.text.primary} />
          </TouchableOpacity>
        </View>

        {/* Items del drawer */}
        <ScrollView 
          style={{ flex: 1 }} 
          contentContainerStyle={{ 
            paddingTop: spacing.lg,
            paddingBottom: spacing.xl,
          }}
          showsVerticalScrollIndicator={false}
        >
          {drawerItems.map((item, index) => {
            const isActive = currentRoute === item.route;
            return (
              <TouchableOpacity
                key={index}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingVertical: spacing.md,
                  paddingHorizontal: spacing.lg,
                  marginHorizontal: spacing.md,
                  marginVertical: spacing.xs,
                  borderRadius: borderRadius.md,
                  backgroundColor: isActive ? colors.primary.medium : 'transparent',
                  borderLeftWidth: isActive ? 3 : 0,
                  borderLeftColor: colors.primary.green,
                }}
                onPress={() => {
                  navigation.navigate(item.route);
                  onClose();
                }}
                activeOpacity={0.7}
              >
                <View style={{
                  padding: spacing.sm,
                  borderRadius: borderRadius.sm,
                  backgroundColor: isActive ? colors.primary.green + '20' : 'transparent',
                }}>
                  <MaterialIcons 
                    name={item.icon as any} 
                    size={22} 
                    color={isActive ? colors.primary.green : colors.text.secondary} 
                  />
                </View>
                <Text style={[
                  globalTextStyles.bodyMedium,
                  { 
                    marginLeft: spacing.md,
                    color: isActive ? colors.primary.green : colors.text.primary,
                    fontWeight: isActive ? '600' : '400',
                  }
                ]}>
                  {item.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Footer del drawer */}
        <View style={{
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          borderTopWidth: 1,
          borderTopColor: colors.primary.medium,
          backgroundColor: colors.primary.medium,
        }}>
          <View style={{ 
            flexDirection: 'row', 
            alignItems: 'center', 
            justifyContent: 'center',
            marginBottom: spacing.sm,
          }}>
            <MaterialIcons name="eco" size={16} color={colors.primary.green} />
            <Text style={[
              globalTextStyles.caption, 
              { 
                marginLeft: spacing.sm, 
                color: colors.text.secondary,
                textAlign: 'center' 
              }
            ]}>
              App Árboles v1.0
            </Text>
          </View>
          <TouchableOpacity
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: spacing.sm,
              borderRadius: borderRadius.sm,
              backgroundColor: colors.primary.dark,
            }}
            onPress={() => {
              console.log('Cerrar sesión');
            }}
          >
            <MaterialIcons name="logout" size={16} color={colors.text.tertiary} />
            <Text style={[
              globalTextStyles.bodySmall,
              { marginLeft: spacing.sm, color: colors.text.tertiary }
            ]}>
              Cerrar Sesión
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </>
  );
}
