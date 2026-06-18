import React, { useState } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Keyboard,
} from 'react-native'
import { MaterialIcons } from '@expo/vector-icons'
import {
  colors,
  spacing,
  globalTextStyles,
  globalComponentStyles,
  borderRadius,
  shadows,
} from '@styles/theme'
import { useScreenDimensions } from '../../../hooks/useScreenDimensions'

export const Label = ({
  text,
  help,
  required,
}: {
  text: string
  help?: string
  required?: boolean
}) => {
  const { isTablet } = useScreenDimensions()
  return (
    <View style={{ margin: isTablet ? 10 : spacing.xs }}>
      <Text
        style={[
          globalTextStyles.bodySmall,
          {
            color: colors.text.primary,
            fontWeight: '600',
            fontSize: isTablet ? 18 : 13,
            lineHeight: isTablet ? 18 : undefined,
          },
        ]}>
        {text}
        {required && <Text style={{ color: colors.primary.green }}> *</Text>}
      </Text>
      {!!help && (
        <Text
          style={[
            globalTextStyles.caption,
            {
              color: colors.text.tertiary,
              marginTop: 2,
              fontSize: isTablet ? 14 : undefined,
            },
          ]}>
          {help}
        </Text>
      )}
    </View>
  )
}

export const Input = (props: any) => {
  const [isFocused, setIsFocused] = React.useState(false)
  const { isTablet } = useScreenDimensions()

  return (
    <View
      style={[
        globalComponentStyles.inputContainer,
        isFocused && {
          borderWidth: 1.5,
          borderColor: colors.primary.green,
          shadowColor: colors.primary.green,
          shadowOpacity: 0.2,
          shadowRadius: 4,
          elevation: 3,
        },
        isTablet && { paddingVertical: 8, marginBottom: 10 }, // Reduce height/margin on tablet
      ]}>
      <TextInput
        {...props}
        style={[
          globalComponentStyles.inputText,
          { paddingVertical: isTablet ? 8 : spacing.sm + 2 },
          isTablet && { fontSize: 18 }, // Override huge scaled font
        ]}
        placeholderTextColor={colors.text.medium}
        onFocus={e => {
          setIsFocused(true)
          props.onFocus?.(e)
        }}
        onBlur={e => {
          setIsFocused(false)
          props.onBlur?.(e)
        }}
      />
    </View>
  )
}

/**
 * Chip reutilizable de catálogo (mismo estilo que el selector de nombre común). Se usa para
 * mostrar el valor seleccionado/autollenado (p.ej. familia) y para las especies candidatas
 * cuando un nombre común pertenece a varias especies.
 */
export const CatalogChip = ({
  label,
  selected = false,
  onPress,
  size = 'sm',
}: {
  label: string
  selected?: boolean
  onPress?: () => void
  /** 'md' agranda fuente/padding para texto legible (p.ej. resultado de especie en modo Común). */
  size?: 'sm' | 'md'
}) => {
  const { isTablet } = useScreenDimensions()
  const isMd = size === 'md'
  const content = (
    <View
      style={{
        borderRadius: borderRadius.full,
        paddingHorizontal: isTablet ? spacing.md : isMd ? spacing.md : spacing.sm,
        paddingVertical: isTablet ? (isMd ? 8 : 6) : isMd ? 7 : 4,
        backgroundColor: selected ? colors.primary.green : 'rgba(160, 230, 126, 0.16)',
        borderWidth: 1,
        borderColor: selected ? colors.primary.green : 'rgba(160, 230, 126, 0.35)',
      }}>
      <Text
        numberOfLines={1}
        style={{
          color: selected ? colors.primary.dark : colors.text.dark,
          fontSize: isTablet ? (isMd ? 18 : 16) : isMd ? 15 : 12,
          fontWeight: selected ? '700' : '600',
        }}>
        {label}
      </Text>
    </View>
  )
  if (!onPress) return content
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.75}>
      {content}
    </TouchableOpacity>
  )
}

/**
 * Control segmentado de dos o más opciones (pills), p.ej. "Especie | Familia".
 * La opción activa va resaltada (mismo verde que CatalogChip).
 */
export const SegmentedToggle = ({
  value,
  options,
  onChange,
}: {
  value: string
  options: { label: string; value: string }[]
  onChange: (value: string) => void
}) => {
  const { isTablet } = useScreenDimensions()
  return (
    <View
      style={{
        flexDirection: 'row',
        alignSelf: 'stretch',
        backgroundColor: 'rgba(160, 230, 126, 0.10)',
        borderRadius: borderRadius.full,
        borderWidth: 1,
        borderColor: 'rgba(160, 230, 126, 0.35)',
        padding: 3,
        gap: 3,
      }}>
      {options.map(option => {
        const active = option.value === value
        return (
          <TouchableOpacity
            key={option.value}
            onPress={() => {
              Keyboard.dismiss()
              onChange(option.value)
            }}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: isTablet ? 8 : 6,
              borderRadius: borderRadius.full,
              backgroundColor: active ? colors.primary.green : 'transparent',
            }}>
            <Text
              numberOfLines={1}
              style={{
                // No seleccionado en crema/claro para que no se pierda con el fondo oscuro.
                color: active ? colors.primary.dark : '#d2c8b0',
                fontSize: isTablet ? 16 : 13,
                fontWeight: active ? '700' : '600',
              }}>
              {option.label}
            </Text>
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

/**
 * Selector por chips: muestra todas las opciones como CatalogChip tappables (la seleccionada
 * resaltada) + un botón final para abrir el modal (buscar entre muchas / agregar nueva).
 */
export const ChipOptionsSelect = ({
  options,
  selectedValue,
  onSelect,
  onMore,
  addEnabled = false,
  emptyText = 'Sin opciones disponibles',
}: {
  options: { label: string; value: number | string }[]
  selectedValue?: string
  onSelect: (option: { label: string; value: number | string }) => void
  onMore?: () => void
  addEnabled?: boolean
  emptyText?: string
}) => {
  const { isTablet } = useScreenDimensions()
  const normalizedSelected = String(selectedValue || '')
    .trim()
    .toLowerCase()
  return (
    <View
      style={[
        globalComponentStyles.inputContainer,
        {
          alignItems: 'flex-start',
          minHeight: isTablet ? 64 : 56,
          paddingVertical: spacing.sm,
        },
      ]}>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: spacing.xs,
          alignItems: 'center',
        }}>
        {options.length === 0 && (
          <Text
            style={[
              globalComponentStyles.inputText,
              { color: colors.text.medium, fontWeight: '400' },
              isTablet && { fontSize: 18 },
            ]}>
            {emptyText}
          </Text>
        )}
        {options.map(option => (
          <CatalogChip
            key={String(option.value)}
            label={option.label}
            selected={
              !!selectedValue && option.label.trim().toLowerCase() === normalizedSelected
            }
            onPress={() => onSelect(option)}
          />
        ))}
        {onMore && (
          <TouchableOpacity
            onPress={() => {
              Keyboard.dismiss()
              onMore()
            }}
            activeOpacity={0.75}
            accessibilityRole="button"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              borderRadius: borderRadius.full,
              paddingHorizontal: isTablet ? spacing.md : spacing.sm,
              paddingVertical: isTablet ? 6 : 4,
              borderWidth: 1,
              borderStyle: 'dashed',
              borderColor: 'rgba(160, 230, 126, 0.6)',
            }}>
            <MaterialIcons
              name={addEnabled ? 'add' : 'search'}
              size={isTablet ? 18 : 14}
              color={colors.primary.green}
            />
            <Text
              style={{
                color: colors.primary.green,
                fontSize: isTablet ? 16 : 12,
                fontWeight: '600',
              }}>
              {addEnabled ? 'Buscar / Agregar' : 'Buscar'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  )
}

export const Select = ({
  value,
  placeholder,
  onPress,
  disabled,
  onClear,
  badgeLabel,
  showValueAsChip,
}: any) => {
  const { isTablet } = useScreenDimensions()

  const handlePress = () => {
    Keyboard.dismiss()
    onPress?.()
  }

  return (
    <TouchableOpacity
      onPress={handlePress}
      disabled={disabled}
      activeOpacity={0.7}
      style={[
        globalComponentStyles.inputContainer,
        {
          justifyContent: 'space-between',
          opacity: disabled ? 0.5 : 1,
          paddingVertical: isTablet ? 8 : spacing.sm + 2,
        },
        isTablet && { marginBottom: 10 },
      ]}>
      {value && showValueAsChip ? (
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
          }}>
          <CatalogChip label={String(value)} selected />
        </View>
      ) : (
        <Text
          numberOfLines={1}
          style={[
            globalComponentStyles.inputText,
            {
              flex: 1,
              color: value ? colors.text.dark : colors.text.medium,
              fontWeight: value ? '500' : '400',
            },
            isTablet && { fontSize: 18 },
          ]}>
          {value || placeholder}
        </Text>
      )}
      {value && badgeLabel ? (
        <View
          style={{
            marginLeft: spacing.xs,
            marginRight: spacing.xs,
            paddingHorizontal: spacing.sm + 2,
            paddingVertical: 1,
            borderRadius: borderRadius.sm,
            backgroundColor: 'rgba(230, 126, 0, 0.14)',
            borderWidth: 1,
            borderColor: 'rgba(230, 126, 0, 0.45)',
          }}>
          <Text
            style={{
              fontSize: isTablet ? 12 : 10,
              color: '#e67e00',
              fontWeight: '700',
            }}>
            {badgeLabel}
          </Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {value && onClear && !disabled ? (
          <TouchableOpacity
            onPress={onClear}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={{ marginRight: spacing.xs }}>
            <MaterialIcons
              name="close"
              size={isTablet ? 24 : 18}
              color={colors.text.medium}
            />
          </TouchableOpacity>
        ) : null}
        <MaterialIcons
          name="arrow-drop-down"
          size={isTablet ? 32 : 24}
          color={value ? colors.primary.green : colors.text.dark}
        />
      </View>
    </TouchableOpacity>
  )
}

export const CommonNameChipSelect = ({
  value,
  placeholder,
  lockedOptions = [],
  onPress,
  disabled,
  onClear,
  searchActionLabel = 'Buscar o agregar',
}: {
  value?: string
  placeholder?: string
  lockedOptions?: string[]
  onPress?: () => void
  disabled?: boolean
  onClear?: () => void
  /** Texto que se muestra cuando ya hay valor/chips (default 'Buscar o agregar'; en Común 'Buscar'). */
  searchActionLabel?: string
}) => {
  const { isTablet } = useScreenDimensions()
  const selectedValue = String(value || '').trim()
  const normalizedSelected = selectedValue.toLowerCase()
  const chipLabels = Array.from(
    new Map(
      lockedOptions
        .map(option => String(option || '').trim())
        .filter(Boolean)
        .map(option => [option.toLowerCase(), option]),
    ).values(),
  )
  const selectedIsCatalog = chipLabels.some(
    option => option.toLowerCase() === normalizedSelected,
  )
  const displayChips =
    selectedValue && !selectedIsCatalog ? [selectedValue, ...chipLabels] : chipLabels

  const handlePress = () => {
    Keyboard.dismiss()
    onPress?.()
  }

  return (
    <TouchableOpacity
      onPress={handlePress}
      disabled={disabled}
      activeOpacity={0.75}
      style={[
        globalComponentStyles.inputContainer,
        {
          alignItems: 'flex-start',
          gap: spacing.xs,
          minHeight: isTablet ? 64 : 56,
          opacity: disabled ? 0.5 : 1,
          paddingVertical: isTablet ? spacing.sm : spacing.sm,
        },
        isTablet && { marginBottom: 10 },
      ]}>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: spacing.xs,
          paddingRight:
            selectedValue && onClear ? (isTablet ? 76 : 58) : isTablet ? 36 : 28,
        }}>
        {displayChips.map(label => (
          <CatalogChip
            key={label}
            label={label}
            selected={!!selectedValue && label.toLowerCase() === normalizedSelected}
          />
        ))}
        <Text
          numberOfLines={1}
          style={[
            globalComponentStyles.inputText,
            {
              color:
                selectedValue || displayChips.length
                  ? colors.text.medium
                  : colors.text.medium,
              fontWeight: '400',
              paddingVertical: isTablet ? 4 : 3,
              maxWidth: '100%',
            },
            isTablet && { fontSize: 18 },
          ]}>
          {selectedValue || displayChips.length ? searchActionLabel : placeholder}
        </Text>
      </View>
      {selectedValue && onClear && !disabled ? (
        <TouchableOpacity
          onPress={onClear}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={{
            position: 'absolute',
            right: isTablet ? 48 : 36,
            top: isTablet ? 16 : 13,
          }}>
          <MaterialIcons
            name="close"
            size={isTablet ? 22 : 18}
            color={colors.text.medium}
          />
        </TouchableOpacity>
      ) : null}
      <MaterialIcons
        name="arrow-drop-down"
        size={isTablet ? 32 : 24}
        color={selectedValue ? colors.primary.green : colors.text.dark}
        style={{ position: 'absolute', right: spacing.sm, top: isTablet ? 14 : 12 }}
      />
    </TouchableOpacity>
  )
}

/**
 * Campo INFORMATIVO de nombres comunes (modos Especie/Familia): muestra los nombres de la especie
 * como chips — verificados = seleccionados (decorativos); pendientes = no seleccionados y tappables
 * (abren el modal para editar/eliminar) — más un chip "+ Agregar" para crear uno nuevo. Seleccionar
 * es decorativo; solo crear nuevo tiene efecto.
 */
export const CommonNameInfoChips = ({
  options = [],
  onMore,
  disabled,
  emptyHint = 'Sin nombres comunes. Usa "+ Agregar".',
}: {
  options?: { label: string; value: number | string; estadoValidacion?: string }[]
  onMore?: () => void
  disabled?: boolean
  emptyHint?: string
}) => {
  const { isTablet } = useScreenDimensions()
  return (
    <View
      style={[
        globalComponentStyles.inputContainer,
        {
          alignItems: 'flex-start',
          minHeight: isTablet ? 64 : 56,
          paddingVertical: spacing.sm,
          opacity: disabled ? 0.6 : 1,
        },
      ]}>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: spacing.xs,
          alignItems: 'center',
        }}>
        {options.length === 0 && (
          <Text
            style={[
              globalComponentStyles.inputText,
              { color: colors.text.medium, fontWeight: '400' },
              isTablet && { fontSize: 18 },
            ]}>
            {disabled ? 'Primero elige la especie' : emptyHint}
          </Text>
        )}
        {options.map(option => {
          const isPending = option.estadoValidacion === 'pendiente'
          return (
            <CatalogChip
              key={String(option.value)}
              label={option.label}
              selected={!isPending}
              onPress={!disabled && isPending ? onMore : undefined}
            />
          )
        })}
        {!disabled && onMore && (
          <TouchableOpacity
            onPress={() => {
              Keyboard.dismiss()
              onMore()
            }}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Agregar nombre común"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              borderRadius: borderRadius.full,
              paddingHorizontal: isTablet ? spacing.md : spacing.sm,
              paddingVertical: isTablet ? 6 : 4,
              borderWidth: 1,
              borderStyle: 'dashed',
              borderColor: 'rgba(160, 230, 126, 0.6)',
            }}>
            <MaterialIcons name="add" size={isTablet ? 18 : 14} color={colors.primary.green} />
            <Text
              style={{
                color: colors.primary.green,
                fontSize: isTablet ? 16 : 12,
                fontWeight: '600',
              }}>
              Agregar
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  )
}

export const Row = ({ children, style }: any) => {
  const { isTablet } = useScreenDimensions()
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          gap: isTablet ? 15 : spacing.md,
          marginBottom: isTablet ? 10 : spacing.xs,
        },
        style,
      ]}>
      {children}
    </View>
  )
}

export const Col = ({ children, flex = 1, style, ...rest }: any) => (
  <View {...rest} style={[{ flex, minWidth: 0 }, style]}>
    {children}
  </View>
)

export const Accordion = ({ title, children, defaultOpen = false }: any) => {
  const [open, setOpen] = useState(defaultOpen)
  const { isTablet } = useScreenDimensions()

  return (
    <View
      style={[
        globalComponentStyles.card,
        {
          padding: spacing.md,
          marginBottom: spacing.md,
          borderWidth: 1,
          borderColor: open ? colors.primary.green : 'rgba(160, 230, 126, 0.2)',
        },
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
        <Text
          style={[
            globalTextStyles.bodyLarge,
            {
              color: colors.text.primary,
              fontWeight: '600',
              fontSize: isTablet ? 20 : undefined,
            },
          ]}>
          {title}
        </Text>
        <View
          style={{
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
        <View
          style={{
            marginTop: spacing.md,
            paddingTop: spacing.md,
            borderTopWidth: 1,
            borderTopColor: 'rgba(160, 230, 126, 0.2)',
          }}>
          {children}
        </View>
      )}
    </View>
  )
}
