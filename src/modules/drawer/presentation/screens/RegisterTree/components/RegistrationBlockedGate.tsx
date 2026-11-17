import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, globalComponentStyles, spacing } from '@styles/theme';
import HeaderBar from './HeaderBar';

interface RegistrationBlockedGateProps {
  onMenu: () => void;
  onBack: () => void;
  tenantName?: string | null;
}

/**
 * La asignación de la cuenta en el tenant activo no permite registrar (`canRegister: false`). La API
 * rechazaría el envío con 422 registerNotAllowed, así que no se abre el formulario: solo un
 * administrador puede ampliar el permiso desde la web.
 */
export default function RegistrationBlockedGate({ onMenu, onBack, tenantName }: RegistrationBlockedGateProps) {
  return (
    <View style={[globalComponentStyles.container, { backgroundColor: '#F0F4F8' }]}>
      <HeaderBar onMenu={onMenu} onBack={onBack} title="Registro de Árbol" />
      <View style={styles.body}>
        <MaterialCommunityIcons name="account-lock-outline" size={52} color={colors.primary.dark} />
        <Text style={styles.title}>Registro no permitido</Text>
        <Text style={styles.message}>
          Tu asignación en {tenantName ? `"${tenantName}"` : 'este tenant'} no incluye el permiso de registrar
          árboles. Puedes consultar el inventario y tus registros anteriores; para registrar, pide al
          administrador que amplíe tu asignación.
        </Text>
        <TouchableOpacity style={styles.button} onPress={onBack} activeOpacity={0.85}>
          <Text style={styles.buttonText}>Volver</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = {
  body: {
    flex: 1,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    paddingHorizontal: spacing.xl,
  },
  title: {
    marginTop: spacing.md,
    fontSize: 18,
    fontWeight: '700' as const,
    color: colors.text.dark,
    textAlign: 'center' as const,
  },
  message: {
    marginTop: spacing.sm,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text.medium,
    textAlign: 'center' as const,
    maxWidth: 420,
  },
  button: {
    marginTop: spacing.lg,
    paddingVertical: 12,
    paddingHorizontal: spacing.xl,
    borderRadius: 12,
    backgroundColor: colors.primary.dark,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700' as const,
    fontSize: 15,
  },
};
