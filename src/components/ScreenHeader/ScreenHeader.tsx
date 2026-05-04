import React, { ReactNode } from 'react';
import { View, Text, TouchableOpacity, ViewStyle, TextStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { useScreenDimensions } from '@modules/drawer/presentation/hooks/useScreenDimensions';
import { styles, TitleSize, getTitleFontSize } from './ScreenHeader.styles';

interface ScreenHeaderProps {
  /** Título de la pantalla */
  title: string;
  /** Callback para abrir/cerrar el drawer (opcional) */
  onToggleDrawer?: () => void;
  /** Icono del título (opcional) */
  icon?: string;
  /** Color del icono */
  iconColor?: string;
  /** Tamaño del título: 'sm' | 'md' | 'lg' */
  titleSize?: TitleSize;
  /** Color del título */
  titleColor?: string;
  /** Estilos adicionales para el texto del título */
  titleStyle?: TextStyle;
  /** Componente personalizado para la acción derecha (opcional) */
  rightAction?: ReactNode;
  /** Callback para el botón de volver (opcional, muestra flecha si se proporciona) */
  onBack?: () => void;
  /** Contenido adicional debajo del header (ej: subtítulo, filtros activos) */
  children?: ReactNode;
  /** Estilos adicionales para el contenedor del header */
  containerStyle?: ViewStyle;
}

export default function ScreenHeader({
  title,
  onToggleDrawer,
  icon,
  iconColor = colors.primary.green,
  titleSize = 'sm',
  titleColor = colors.primary.white,
  titleStyle,
  rightAction,
  onBack,
  children,
  containerStyle,
}: ScreenHeaderProps) {
  const { isTablet } = useScreenDimensions();
  const fontSize = getTitleFontSize(titleSize, isTablet);
  const iconSize = fontSize + 1;

  const renderIcon = () => {
    if (!icon) return null;
    return (
      <MaterialIcons
        name={icon as any}
        size={iconSize}
        color={iconColor}
        style={styles.titleIcon}
      />
    );
  };

  const renderRightAction = () => {
    if (rightAction) {
      return <View style={styles.rightAction}>{rightAction}</View>;
    }

    if (onBack) {
      return (
        <TouchableOpacity onPress={onBack} style={styles.rightButton}>
          <MaterialIcons name="arrow-back" size={22} color={colors.text.primary} />
        </TouchableOpacity>
      );
    }
    return <View style={styles.rightAction} />;
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, containerStyle]}>
      <View style={styles.header}>
        {onToggleDrawer ? (
          <TouchableOpacity onPress={onToggleDrawer} style={styles.menuButton}>
            <MaterialIcons name="menu" size={22} color={colors.text.primary} />
          </TouchableOpacity>
        ) : (
          <View style={styles.menuButton} />
        )}

        <View style={styles.titleContainer}>
          <View style={styles.titleWrapper}>
            {renderIcon()}
            <Text
              style={[
                { fontSize, fontWeight: '700', color: titleColor, letterSpacing: 0.3 },
                titleStyle,
              ]}
            >
              {title}
            </Text>
          </View>
        </View>

        {renderRightAction()}
      </View>
      {children}
    </SafeAreaView>
  );
}
