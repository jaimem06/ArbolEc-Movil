import React from 'react';
import { Modal, View, Text, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { theme, globalTextStyles, globalComponentStyles } from '../../styles/theme';
import { styles } from './CustomAlerts.styles';
import { useScreenDimensions } from '../../modules/drawer/presentation/hooks/useScreenDimensions';

// Tipos de alertas
type AlertVariant = 'success' | 'error' | 'warning';

interface BaseAlertProps {
  visible: boolean;
  title: string;
  message: string;
  onClose: () => void;
  buttonText?: string;
}

// Configuración visual por variante
const alertConfig: Record<AlertVariant, {
  icon: keyof typeof MaterialIcons.glyphMap;
  primaryColor: string;
  lightColor: string;
  iconBgColor: string;
  buttonBgColor: string;
}> = {
  success: {
    icon: 'check-circle',
    primaryColor: '#4CAF50',
    lightColor: '#66BB6A',
    iconBgColor: 'rgba(76, 175, 80, 0.15)',
    buttonBgColor: '#4CAF50',
  },
  error: {
    icon: 'error',
    primaryColor: '#F44336',
    lightColor: '#EF5350',
    iconBgColor: 'rgba(244, 67, 54, 0.15)',
    buttonBgColor: '#F44336',
  },
  warning: {
    icon: 'warning',
    primaryColor: '#FF9800',
    lightColor: '#FFA726',
    iconBgColor: 'rgba(255, 152, 0, 0.15)',
    buttonBgColor: '#FF9800',
  },
};

// Componente Base Interno
const BaseAlert = ({
  visible,
  title,
  message,
  onClose,
  buttonText = 'Aceptar',
  variant
}: BaseAlertProps & { variant: AlertVariant }) => {
  const config = alertConfig[variant] ?? alertConfig['warning'];
  const { isTablet } = useScreenDimensions();

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={globalComponentStyles.overlay}>
        <View style={[globalComponentStyles.modal, styles.container, isTablet && styles.tabletContainer]}>
          {/* Barra superior decorativa */}
          <View style={[styles.topBar, { backgroundColor: config.primaryColor }]} />

          {/* Contenedor horizontal: Icono + Título */}
          <View style={styles.headerRow}>
            <View style={[styles.iconContainer, { backgroundColor: config.iconBgColor }, isTablet && styles.tabletIconContainer]}>
              <MaterialIcons
                name={config.icon}
                size={isTablet ? 40 : 32}
                color={config.primaryColor}
              />
            </View>

            <Text style={[globalTextStyles.heading3, styles.title, { color: config.primaryColor }, isTablet && styles.tabletTitle]}>
              {title}
            </Text>
          </View>

          {/* Mensaje */}
          <Text style={[globalTextStyles.bodyMedium, styles.message, isTablet && styles.tabletMessage]}>
            {message}
          </Text>

          {/* Contenedor del botón */}
          <View style={styles.buttonContainer}>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: config.buttonBgColor }, isTablet && styles.tabletButton]}
              onPress={onClose}
              activeOpacity={0.85}
            >
              <Text style={[globalComponentStyles.primaryButtonText, styles.buttonText, isTablet && styles.tabletButtonText]}>
                {buttonText}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export const SuccessAlert = (props: BaseAlertProps) => (
  <BaseAlert {...props} variant="success" />
);

export const ErrorAlert = (props: BaseAlertProps) => (
  <BaseAlert {...props} variant="error" />
);

export const WarningAlert = (props: BaseAlertProps) => (
  <BaseAlert {...props} variant="warning" />
);

// ConfirmationAlert - Alert con dos botones (Cancelar/Confirmar)
interface ConfirmationAlertProps {
  visible: boolean;
  title: string;
  message: string;
  onCancel: () => void;
  onConfirm: () => void;
  /** Contenido custom bajo el mensaje (p. ej. TextInput de motivo de eliminación). */
  children?: React.ReactNode;
  cancelText?: string;
  confirmText?: string;
  /** Deshabilita Confirmar (p. ej. mientras el motivo obligatorio esté vacío). */
  confirmDisabled?: boolean;
  variant?: 'warning' | 'error';
}

export const ConfirmationAlert = ({
  visible,
  title,
  message,
  onCancel,
  onConfirm,
  children,
  cancelText = 'Cancelar',
  confirmText = 'Confirmar',
  confirmDisabled = false,
  variant = 'warning'
}: ConfirmationAlertProps) => {
  const config = alertConfig[variant ?? 'warning'] ?? alertConfig['warning'];
  const { isTablet } = useScreenDimensions();

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={globalComponentStyles.overlay}>
        <View style={[globalComponentStyles.modal, styles.container, isTablet && styles.tabletContainer]}>
          {/* Barra superior decorativa */}
          <View style={[styles.topBar, { backgroundColor: config.primaryColor }]} />

          {/* Contenedor horizontal: Icono + Título */}
          <View style={styles.headerRow}>
            <View style={[styles.iconContainer, { backgroundColor: config.iconBgColor }, isTablet && styles.tabletIconContainer]}>
              <MaterialIcons
                name={config.icon}
                size={isTablet ? 40 : 32}
                color={config.primaryColor}
              />
            </View>

            <Text style={[globalTextStyles.heading3, styles.title, { color: config.primaryColor }, isTablet && styles.tabletTitle]}>
              {title}
            </Text>
          </View>

          {/* Mensaje */}
          <Text style={[globalTextStyles.bodyMedium, styles.message, isTablet && styles.tabletMessage]}>
            {message}
          </Text>

          {children ? <View style={styles.contentSlot}>{children}</View> : null}

          {/* Contenedor de botones */}
          <View style={styles.confirmButtonContainer}>
            <TouchableOpacity
              style={[styles.confirmButton, styles.cancelButton, isTablet && styles.tabletButton]}
              onPress={onCancel}
              activeOpacity={0.85}
            >
              <Text style={[styles.buttonText, styles.cancelButtonText, isTablet && styles.tabletButtonText]}>
                {cancelText}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.confirmButton,
                styles.confirmButtonPrimary,
                { backgroundColor: config.buttonBgColor },
                confirmDisabled && styles.confirmButtonDisabled,
                isTablet && styles.tabletButton,
              ]}
              onPress={onConfirm}
              disabled={confirmDisabled}
              activeOpacity={0.85}
            >
              <Text style={[globalComponentStyles.primaryButtonText, styles.buttonText, isTablet && styles.tabletButtonText]}>
                {confirmText}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};