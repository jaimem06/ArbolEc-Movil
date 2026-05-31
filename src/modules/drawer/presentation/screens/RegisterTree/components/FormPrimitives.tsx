import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Keyboard } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, globalTextStyles, globalComponentStyles, borderRadius } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import { useCollabStore } from '@store/slices/collabSlice';


export const Label = React.memo(({ text, help, required }: { text: string; help?: string; required?: boolean }) => {
  const { isTablet } = useScreenDimensions();
  return (
    <View style={{ margin: isTablet ? 10 : spacing.xs }}>
      <Text style={[globalTextStyles.bodySmall, { color: colors.text.primary, fontWeight: '600', fontSize: isTablet ? 18 : 13, lineHeight: isTablet ? 18 : undefined }]}>
        {text}{required && <Text style={{ color: colors.primary.green }}> *</Text>}
      </Text>
      {!!help && <Text style={[globalTextStyles.caption, { color: colors.text.tertiary, marginTop: 2, fontSize: isTablet ? 14 : undefined }]}>{help}</Text>}
    </View>
  );
});

export const Input = React.memo((props: any) => {
  const [isFocused, setIsFocused] = React.useState(false);
  const { isTablet } = useScreenDimensions();
  const { locks, myName, role } = useCollabStore();
  
  const isLocked = role !== 'none' && props.section && locks[props.section] && locks[props.section] !== '' && locks[props.section] !== myName;
  const lockOwner = props.section ? locks[props.section] : null;

  return (
    <View style={[
      globalComponentStyles.inputContainer,
      isFocused && !isLocked && {
        borderWidth: 1.5,
        borderColor: colors.primary.green,
        shadowColor: colors.primary.green,
        shadowOpacity: 0.2,
        shadowRadius: 4,
        elevation: 3,
      },
      isTablet && { paddingVertical: 8, marginBottom: 10 }, // Reduce height/margin on tablet
      isLocked && { opacity: 0.6, backgroundColor: 'rgba(0,0,0,0.1)' }
    ]}>
      <TextInput
        {...props}
        editable={!isLocked && props.editable !== false}
        style={[
          globalComponentStyles.inputText,
          { paddingVertical: isTablet ? 8 : spacing.sm + 2 },
          isTablet && { fontSize: 18 } // Override huge scaled font
        ]}
        placeholderTextColor={colors.text.medium}
        onFocus={(e) => { setIsFocused(true); props.onFocus?.(e); }}
        onBlur={(e) => { setIsFocused(false); props.onBlur?.(e); }}
      />
      {isLocked && (
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 8 }}>
            <MaterialIcons name="lock" size={16} color={colors.primary.green} />
            <Text style={{ fontSize: 10, color: colors.primary.green, marginLeft: 4 }}>{lockOwner}</Text>
        </View>
      )}
    </View>
  );
});

export const Select = React.memo(({ value, placeholder, onPress, disabled, section }: any) => {
  const { isTablet } = useScreenDimensions();
  const { locks, myName, role } = useCollabStore();
  
  const isLocked = role !== 'none' && section && locks[section] && locks[section] !== '' && locks[section] !== myName;
  const lockOwner = section ? locks[section] : null;

  const handlePress = () => {
    if (isLocked) return;
    Keyboard.dismiss();
    onPress?.();
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      disabled={disabled || isLocked}
      activeOpacity={0.7}
      style={[
        globalComponentStyles.inputContainer,
        {
          justifyContent: 'space-between',
          opacity: (disabled || isLocked) ? 0.5 : 1,
          paddingVertical: isTablet ? 8 : spacing.sm + 2,
        },
        isTablet && { marginBottom: 10 },
        isLocked && { backgroundColor: 'rgba(0,0,0,0.1)' }
      ]}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text
            numberOfLines={1}
            style={[
            globalComponentStyles.inputText,
            {
                color: value ? colors.text.dark : colors.text.medium,
                fontWeight: value ? '500' : '400',
            },
            isTablet && { fontSize: 18 }
            ]}>
            {typeof value === 'object' && value !== null ? (value.label || value.nombre_cientifico || value.descripcion || value.nombre || String(value)) : (value || placeholder)}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {isLocked && (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 8 }}>
                    <MaterialIcons name="lock" size={16} color={colors.primary.green} />
                    <Text style={{ fontSize: 10, color: colors.primary.green, marginLeft: 4 }}>{lockOwner}</Text>
                </View>
            )}
            <MaterialIcons name="arrow-drop-down" size={isTablet ? 32 : 24} color={value ? colors.primary.green : colors.text.dark} />
        </View>
      </View>
    </TouchableOpacity>
  );
});

export const Row = React.memo(({ children, style }: any) => {
  const { isTablet } = useScreenDimensions();
  return (
    <View style={[{ flexDirection: 'row', gap: isTablet ? 15 : spacing.md, marginBottom: isTablet ? 10 : spacing.xs }, style]}>
      {children}
    </View>
  );
});

export const Col = React.memo(({ children, flex = 1, style }: any) => (
  <View style={[{ flex, minWidth: 0 }, style]}>
    {children}
  </View>
));

export const Accordion = React.memo(({ title, children, defaultOpen = false }: any) => {
  const [open, setOpen] = useState(defaultOpen);
  const { isTablet } = useScreenDimensions();

  return (
    <View style={[
      globalComponentStyles.card,
      {
        padding: spacing.md,
        marginBottom: spacing.md,
        borderWidth: 1,
        borderColor: open ? colors.primary.green : 'rgba(160, 230, 126, 0.2)',
      }
    ]}>
      <TouchableOpacity
        onPress={() => setOpen(!open)}
        activeOpacity={0.7}
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingVertical: spacing.xs,
        }}>
        <Text style={[globalTextStyles.bodyLarge, { color: colors.text.primary, fontWeight: '600', fontSize: isTablet ? 20 : undefined }]}>
          {title}
        </Text>
        <View style={{
          backgroundColor: open ? colors.primary.green : 'rgba(160, 230, 126, 0.2)',
          borderRadius: borderRadius.full,
          padding: 4,
        }}>
          <MaterialIcons
            name={open ? 'expand-less' : 'expand-more'}
            size={isTablet ? 28 : 20}
            color={open ? colors.primary.dark : colors.primary.green}
          />
        </View>
      </TouchableOpacity>
      {open && (
        <View style={{
          marginTop: spacing.md,
          paddingTop: spacing.md,
          borderTopWidth: 1,
          borderTopColor: 'rgba(160, 230, 126, 0.2)',
        }}>
          {children}
        </View>
      )}
    </View>
  );
});
