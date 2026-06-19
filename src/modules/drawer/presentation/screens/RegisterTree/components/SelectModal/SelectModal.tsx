import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Animated,
  FlatList,
  Keyboard,
  LayoutChangeEvent,
  Modal,
  PanResponder,
  Platform,
  ScrollView,
  SectionList,
  TouchableOpacity,
  View,
  Text,
  TextInput,
  ActivityIndicator,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { showAlert, showConfirm } from '@components/Alerts'
import { colors, spacing } from '@styles/theme'
import { PickerState } from '../../types'
import { useNestedSetter } from '../../useNestedSetter'
import { MaterialIcons } from '@expo/vector-icons'
import { StorageService } from '@utils/storage'
import {
  getLocalFamilies,
  getLocalSpecies,
  insertLocalFamily,
  insertLocalSpecie,
  insertLocalCommonName,
  insertLocalSite,
  deleteUnusedPendingLocalSite,
  deleteUnusedPendingLocalFamily,
  deleteUnusedPendingLocalSpecie,
  deleteUnusedPendingLocalCommonName,
  renamePendingLocalFamily,
  renamePendingLocalSpecie,
  renamePendingLocalCommonName,
  renamePendingLocalSite,
  getRecentLocalSiteNames,
  getRecentLocalSiteTypeNames,
  type DeletePendingResult,
} from '../../data/localSelectService'
import AddNewItemModal from '../AddNewItemModal'
import { useScreenDimensions } from '../../../../hooks/useScreenDimensions'
import { createSelectModalStyles, getIconSizes } from './SelectModal.styles'
import MultiSelectModal from './MultiSelectModal'
import {
  MAX_VISIBLE_OPTIONS,
  buildOptionSections,
  getVisibleOptions,
  normalizeText,
  optionKey,
  shouldUseTwoColumnOptions,
} from './SelectModal.helpers'
import type { SelectOption } from './SelectModal.helpers'

const TAXONOMY_FIELDS = ['familia', 'especie', 'nombreComun']
const TAXONOMY_COLUMN_COUNT = 3

const chunkOptions = (options: SelectOption[], columnCount: number) => {
  const rows: SelectOption[][] = []
  for (let index = 0; index < options.length; index += columnCount) {
    rows.push(options.slice(index, index + columnCount))
  }
  return rows
}

const siteDeleteKey = (option: SelectOption) => `${String(option.value)}-${option.label}`

const getMatchingRecentOptions = (
  recentLabels: string[],
  options: SelectOption[],
  limit: number,
) => {
  if (recentLabels.length === 0) return []

  const usedOptionKeys = new Set<string>()
  const matchedOptions: SelectOption[] = []
  for (const label of recentLabels) {
    const normalizedLabel = normalizeText(label)
    if (!normalizedLabel || usedOptionKeys.has(normalizedLabel)) continue

    const option = options.find(candidate => normalizeText(candidate.label) === normalizedLabel)
    if (!option) continue

    usedOptionKeys.add(normalizedLabel)
    matchedOptions.push(option)
    if (matchedOptions.length >= limit) break
  }

  return matchedOptions
}

const getValueByPath = (source: any, path?: string) => {
  if (!source || !path) return undefined
  return path.split('.').reduce((current, key) => (current == null ? undefined : current[key]), source)
}

export default function SelectModal({
  picker,
  setPicker,
  setForm,
  form,
  lookupFamilyBySpecie,
  lookupSpecieByCommonName,
  onCatalogMutation,
}: {
  picker: PickerState
  setPicker: (p: PickerState) => void
  setForm: React.Dispatch<any>
  form?: any
  lookupFamilyBySpecie?: (specieId?: number) => any
  lookupSpecieByCommonName?: (commonNameId?: number) => any
  /** Notifica al provider de catálogos tras persistir un ítem nuevo offline, para refrescar selects. */
  onCatalogMutation?: () => void | Promise<void>
}) {
  const { isTablet, isLandscape, height } = useScreenDimensions()
  const iconSizes = getIconSizes(isTablet)
  const insets = useSafeAreaInsets()

  const setField = useNestedSetter(setForm)
  const [query, setQuery] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [deletingSiteKey, setDeletingSiteKey] = useState<string | null>(null)
  // Opción pendiente en edición (renombrar). Cuando está set, el cuerpo del modal muestra el panel.
  const [editingOption, setEditingOption] = useState<SelectOption | null>(null)
  // Opción cuyo menú de acciones (3 puntos → Editar/Eliminar) está abierto.
  const [actionMenuOption, setActionMenuOption] = useState<SelectOption | null>(null)
  const [recentSiteNames, setRecentSiteNames] = useState<string[]>([])
  const [recentSiteTypeNames, setRecentSiteTypeNames] = useState<string[]>([])
  const [keyboardOffset, setKeyboardOffset] = useState(0)
  const [modalVisible, setModalVisible] = useState(false)
  // Altura real del chrome superior (handle+header y buscador fijo) medida con onLayout.
  // 0 = aún sin medir → se usa un fallback conservador hasta el primer layout.
  const [topChromeH, setTopChromeH] = useState(0)
  // Altura real del contenido de la lista (incluye opciones que envuelven a varias líneas en grids),
  // medida con onContentSizeChange. El estimado por fila solo sirve de fallback hasta medir.
  const [measuredContentH, setMeasuredContentH] = useState(0)
  const fadeAnim = useRef(new Animated.Value(0)).current

  const handleTopChromeLayout = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.height)
    setTopChromeH(prev => (prev === next ? prev : next))
  }

  const handleContentSizeChange = (_width: number, contentHeight: number) =>
    setMeasuredContentH(prev => (Math.abs(prev - contentHeight) < 1 ? prev : contentHeight))

  useEffect(() => {
    if (picker.open) {
      dragY.setValue(0)
      setModalVisible(true)
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }).start()
    } else {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 120,
        useNativeDriver: true,
      }).start(() => setModalVisible(false))
    }
  }, [picker.open])

  useEffect(() => {
    const handleKeyboardShow = (event: any) => {
      const keyboardTop = event?.endCoordinates?.screenY
      const keyboardHeight = event?.endCoordinates?.height ?? 0
      const measuredOffset =
        typeof keyboardTop === 'number'
          ? Math.max(0, height - keyboardTop)
          : keyboardHeight

      setKeyboardOffset(Math.max(0, measuredOffset - insets.bottom))
    }

    const handleKeyboardHide = () => setKeyboardOffset(0)
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const showSubscription = Keyboard.addListener(showEvent, handleKeyboardShow)
    const hideSubscription = Keyboard.addListener(hideEvent, handleKeyboardHide)

    return () => {
      showSubscription.remove()
      hideSubscription.remove()
    }
  }, [height, insets.bottom])

  useEffect(() => {
    let active = true

    if (!picker.open || picker.field !== 'sitio') {
      setRecentSiteNames([])
      return () => {
        active = false
      }
    }

    getRecentLocalSiteNames(undefined, 3)
      .then(names => {
        if (active) setRecentSiteNames(names)
      })
      .catch(error => {
        console.error('Error loading recent sites for selector:', error)
        if (active) setRecentSiteNames([])
      })

    return () => {
      active = false
    }
  }, [picker.open, picker.field])

  useEffect(() => {
    let active = true

    if (!picker.open || picker.field !== 'emplazamiento') {
      setRecentSiteTypeNames([])
      return () => {
        active = false
      }
    }

    getRecentLocalSiteTypeNames(undefined, 2)
      .then(names => {
        if (active) setRecentSiteTypeNames(names)
      })
      .catch(error => {
        console.error('Error loading recent site types for selector:', error)
        if (active) setRecentSiteTypeNames([])
      })

    return () => {
      active = false
    }
  }, [picker.open, picker.field])

  // Descarta la medición previa al cambiar de campo, búsqueda o panel de edición: cada conjunto de
  // opciones tiene su propia altura real y no debe arrastrar la del anterior.
  useEffect(() => {
    setMeasuredContentH(0)
  }, [picker.field, query, editingOption])

  const filteredOptions = useMemo(() => {
    const baseOptions = query && picker.allOptions ? picker.allOptions : picker.options
    return getVisibleOptions(baseOptions, query)
  }, [picker.options, picker.allOptions, query])

  const queryValue = query.trim()
  const isTaxonomyField = TAXONOMY_FIELDS.includes(picker.field || '')
  // Grid de 3 columnas: taxonomía (familia/especie/nombre) o campos que lo piden con icono
  // (ej. Estado de Copa con optionLayout 'grid3'). Comparten el mismo renderer de filas.
  const isColumnGrid =
    isTaxonomyField || picker.optionLayout === 'grid3' || picker.optionLayout === 'grid4'
  // Grids finitos con icono (Copa, Rectitud, Madurez, Floración, Fructificación, Espacio):
  // pocas opciones fijas, sin búsqueda. Se renderizan con flujo natural (flex-wrap) en vez de
  // la SectionList de altura fija, que recortaba las opciones en celulares Android.
  const isIconGrid = picker.optionLayout === 'grid3' || picker.optionLayout === 'grid4'
  const gridColumnCount = picker.optionLayout === 'grid4' ? 4 : TAXONOMY_COLUMN_COUNT
  const gridCellMaxWidth = gridColumnCount === 4 ? '23.5%' : '32%'
  // Ancho de celda para el grid con wrap: relativo al contenedor (responsive) con holgura para
  // que el columnGap no fuerce un wrap por redondeo.
  const iconGridCellWidth = gridColumnCount === 4 ? '23%' : '31.5%'
  const currentFieldValue = useMemo(() => {
    const directValue = getValueByPath(form, picker.field)
    return picker.field === 'sitio' ? (form?.sitioLabel || directValue) : directValue
  }, [form, picker.field])
  const isSelectedOption = useCallback(
    (option: SelectOption) => {
      const currentValue = String(currentFieldValue ?? '').trim()
      if (!currentValue) return false

      const optionLabel = String(option.label ?? '').trim()
      const optionValue = String(option.value ?? '').trim()

      return (
        normalizeText(currentValue) === normalizeText(optionLabel) ||
        currentValue === optionValue
      )
    },
    [currentFieldValue],
  )
  const shouldShowRecentSites = picker.field === 'sitio' && queryValue.length === 0
  const shouldShowRecentSiteTypes =
    picker.field === 'emplazamiento' && queryValue.length === 0
  const shouldShowRecentOptions = shouldShowRecentSites || shouldShowRecentSiteTypes
  const recentSiteOptions = useMemo(() => {
    if (!shouldShowRecentSites || recentSiteNames.length === 0) return []

    return getMatchingRecentOptions(recentSiteNames, filteredOptions, 3)
  }, [filteredOptions, recentSiteNames, shouldShowRecentSites])
  const recentSiteTypeOptions = useMemo(() => {
    if (!shouldShowRecentSiteTypes || recentSiteTypeNames.length === 0) return []

    return getMatchingRecentOptions(recentSiteTypeNames, filteredOptions, 2)
  }, [filteredOptions, recentSiteTypeNames, shouldShowRecentSiteTypes])
  const recentOptions = shouldShowRecentSites ? recentSiteOptions : recentSiteTypeOptions
  const recentOptionKeys = useMemo(
    () => new Set(recentOptions.map(option => normalizeText(option.label))),
    [recentOptions],
  )
  const groupedOptions = useMemo(
    () =>
      recentOptionKeys.size > 0
        ? filteredOptions.filter(option => !recentOptionKeys.has(normalizeText(option.label)))
        : filteredOptions,
    [filteredOptions, recentOptionKeys],
  )
  const optionSections = useMemo(
    () => {
      const alphabetSections = buildOptionSections(
        groupedOptions,
        isTaxonomyField || shouldShowRecentOptions ? 0 : undefined,
      )

      return recentOptions.length > 0
        ? [
            { title: 'Recientes', data: recentOptions, showHeader: true },
            ...alphabetSections,
          ]
        : alphabetSections
    },
    [groupedOptions, isTaxonomyField, recentOptions, shouldShowRecentOptions],
  )
  const taxonomyGridSections = useMemo(
    () =>
      optionSections.map(section => ({
        ...section,
        data: chunkOptions(section.data, gridColumnCount),
      })),
    [optionSections, gridColumnCount],
  )
  const normalizedQueryValue = normalizeText(queryValue)
  const canCreateFromSearch = Boolean(picker.allowAddNew || picker.isAdminField)
  const searchPlaceholder =
    picker.searchPlaceholder ?? (canCreateFromSearch ? 'Buscar o crear nuevo...' : 'Buscar...')
  const hasExactOptionMatch =
    normalizedQueryValue.length > 0 &&
    [...(picker.options ?? []), ...(picker.allOptions ?? [])].some(
      option =>
        option?.label &&
        option.value !== undefined &&
        normalizeText(option.label) === normalizedQueryValue,
    )
  const showInlineAddNew =
    !picker.hideSearch &&
    canCreateFromSearch &&
    queryValue.length > 0 &&
    !hasExactOptionMatch &&
    !editingOption
  const useTwoColumnOptions =
    !isColumnGrid &&
    !shouldShowRecentOptions &&
    shouldUseTwoColumnOptions(picker, filteredOptions.length)
  // Celdas con icono (grid3 + icono) apilan icono sobre texto → fila más alta que un option simple.
  const hasOptionIcons = filteredOptions.some(option => Boolean(option.icon))
  // Derivado de los tokens reales del optionItem (minHeight + paddingVertical escalado + lineHeight).
  // Sigue siendo una estimación de la altura *natural*; la garantía de scroll viene del criterio
  // compuesto (cuenta de opciones), no de este valor.
  const optionRowHeight = hasOptionIcons
    ? (isTablet ? 108 : 92)
    : Math.max(
        isTablet ? 48 : 40,
        (isTablet ? 20 : 18) + 2 * (isTablet ? spacing.md : spacing.sm),
      )
  const sectionHeaderHeight = isTablet ? 24 : 20
  const visibleOptionCount = filteredOptions.length
  const visibleRowCount = isColumnGrid
    ? optionSections.reduce(
        (sum, section) => sum + Math.ceil(section.data.length / gridColumnCount),
        0,
      )
    : useTwoColumnOptions
      ? Math.ceil(visibleOptionCount / 2)
      : visibleOptionCount
  const estimatedHeaderHeight =
    (filteredOptions.length > MAX_VISIBLE_OPTIONS || isTaxonomyField || shouldShowRecentOptions) &&
    !useTwoColumnOptions
      ? optionSections.filter(s => s.showHeader).length * sectionHeaderHeight
      : 0
  const rawOptionListHeight =
    filteredOptions.length === 0
      ? isTablet
        ? 104
        : 80
      : Math.max(
          optionRowHeight,
          visibleRowCount * optionRowHeight +
            Math.max(visibleRowCount - 1, 0) * spacing.sm +
            estimatedHeaderHeight,
        ) + (isTablet ? spacing.xl : spacing.lg)
  const keyboardOpen = keyboardOffset > 0
  // Los grids con icono usan filas altas; se sube el tope de altura (solo el cap, no fuerza altura)
  // para que campos con 2 filas (ej. 4 opciones) se vean completos sin scroll.
  const noKeyboardRatio = hasOptionIcons
    ? (isTablet ? 0.62 : isLandscape ? 0.85 : 0.65)
    : (isTablet ? 0.5 : isLandscape ? 0.78 : 0.6)
  const showSearchField = !picker.hideSearch
  const spaceAboveKeyboard = height - keyboardOffset
  const modalMaxHeight = keyboardOpen
    ? Math.max(0, spaceAboveKeyboard)
    : Math.max(
        isTablet ? 320 : 220,
        Math.min(height * noKeyboardRatio, spaceAboveKeyboard),
      )
  // Gap inferior estándar de los slices: safe-area + colchón cómodo para el pulgar, así las
  // opciones nunca quedan pegadas al borde del dispositivo. Mismo criterio en MultiSelectModal.
  const listBottomGap = insets.bottom + (isTablet ? spacing.xl : spacing.lg)
  // Chrome no-lista medido con onLayout. Padding vertical del contentWrapper se toma de los tokens
  // reales (escalan). Fallback conservador (sobreestima) hasta el primer layout.
  const contentPadV = (isTablet ? spacing.lg : spacing.md) + listBottomGap
  const fallbackTopChrome = isTablet
    ? showSearchField
      ? showInlineAddNew
        ? 244
        : 196
      : 132
    : showSearchField
      ? showInlineAddNew
        ? 196
        : 156
      : 100
  const effectiveTop = topChromeH > 0 ? topChromeH : fallbackTopChrome
  const availableListHeight = modalMaxHeight - effectiveTop - contentPadV
  // Clamp a >= 0: si ni una fila cabe (teclado + landscape + safe area), se prioriza mantener el
  // buscador visible y la lista hace scroll, en vez de forzar una fila que desborde el maxHeight.
  // Altura natural real: medición de contenido cuando existe, estimado por fila como fallback.
  // Robusto ante opciones que envuelven a varias líneas (el estimado por fila las subestima).
  const naturalOptionListHeight = measuredContentH > 0 ? measuredContentH : rawOptionListHeight
  const optionListHeight = Math.min(naturalOptionListHeight, Math.max(0, availableListHeight))
  const shouldScrollOptions =
    isTaxonomyField ||
    filteredOptions.length > MAX_VISIBLE_OPTIONS ||
    naturalOptionListHeight > optionListHeight + 1
  const styles = createSelectModalStyles(isTablet, modalMaxHeight, optionListHeight)
  const keyboardPanelOffset = keyboardOpen ? keyboardOffset : 0

  const handleSelect = (option: SelectOption) => {
    if (!picker.field) return

    // Override de selección (p.ej. modo Común): delega al callback y cierra, sin la limpieza
    // por-campo que borraría el nombre común al cambiar de especie.
    if (picker.onSelectOption) {
      picker.onSelectOption(option)
      handleClose()
      return
    }

    setField(picker.field, option.label)

    if (picker.field === 'familia') {
      setField('familiaId', option.value)
      setField('especie', '')
      setField('especieId', undefined)
      setField('nombreComun', '')
      setField('nombreComunId', undefined)
    } else if (picker.field === 'especie' && lookupFamilyBySpecie) {
      setField('especieId', option.value)
      const fam = lookupFamilyBySpecie(option.value)
      if (fam) {
        setField('familia', fam.name)
        setField('familiaId', fam.id)
      }
      setField('nombreComun', '')
      setField('nombreComunId', undefined)
    } else if (
      picker.field === 'nombreComun' &&
      lookupSpecieByCommonName &&
      lookupFamilyBySpecie
    ) {
      const hasSpecie = !!(form?.especieId || form?.especie)
      if (!hasSpecie) {
        // Búsqueda inversa (sin especie elegida): fijar solo el texto del nombre común y dejar que
        // StepGeneral desambigüe la especie por chips (un nombre común puede ser de varias especies).
        setField('nombreComunId', undefined)
      } else {
        setField('nombreComunId', option.value)
        const specie = lookupSpecieByCommonName(option.value)
        if (specie) {
          setField('especie', specie.scientificName)
          setField('especieId', specie.id)
          const fam = lookupFamilyBySpecie(specie.id)
          if (fam) {
            setField('familia', fam.name)
            setField('familiaId', fam.id)
          }
        }
      }
    } else {
      switch (picker.field) {
        case 'familia':
          setField('familiaId', option.value)
          if (picker.relatedFields) {
            picker.relatedFields.forEach((field: string) => {
              setField(field, '')
              if (field === 'especie') setField('especieId', undefined)
              if (field === 'nombreComun') setField('nombreComunId', undefined)
            })
          }
          break
        case 'especie':
          setField('especieId', option.value)
          if (picker.relatedFields) {
            picker.relatedFields.forEach((field: string) => {
              setField(field, '')
              if (field === 'nombreComun') setField('nombreComunId', undefined)
            })
          }
          break
        case 'nombreComun':
          setField('nombreComunId', option.value)
          break
        case 'parroquia':
          setField('parroquiaId', option.value)
          if (picker.relatedFields) {
            picker.relatedFields.forEach((field: string) => setField(field, ''))
          }
          break
        case 'sitio':
          setField('sitio', option.label)
          setField('sitioLabel', option.label)
          setField('sitioEstadoValidacion', option.estadoValidacion ?? 'verificado')
          break
        case 'ejeVerde':
          setField('ejeVerde', option.label)
          setField('ejeVerdeId', option.value)
          break
        case 'emplazamiento':
          setField('emplazamiento', option.label)
          setField('emplazamientoId', option.value)
          break
        default:
          setField(picker.field, option.value)
          break
      }
    }

    handleClose()
  }

  const handleAddNew = async (value: string) => {
    if (!picker.field) return

    if (picker.allowAddNew || picker.isAdminField) {
      setIsCreating(true)
      try {
        const estadoValidacion: 'pendiente' | 'verificado' = picker.isAdminField
          ? 'verificado'
          : 'pendiente'

        // Se refresca el catálogo del provider SOLO tras persistir en SQLite (no fire-and-forget),
        // para que la opción nueva ya exista cuando refrescamos los selects compartidos.
        let didPersistCatalog = false

        switch (picker.field) {
          case 'familia': {
            // Persistir primero: solo si la fila local existe fijamos el form. Así el id reservado
            // (negativo) queda en familiaId y el filtro de especies por familia funciona; ante fallo
            // avisamos y NO dejamos una familia "fantasma" seleccionada sin id.
            const newFamilyId = await insertLocalFamily(value, estadoValidacion)
            if (newFamilyId == null) {
              showAlert({
                title: 'Error',
                message: 'No se pudo crear la familia. Intenta de nuevo.',
                variant: 'error',
              })
              setIsCreating(false)
              return
            }
            setField('familia', value)
            setField('familiaId', newFamilyId)
            // Reset en cascada: una familia nueva invalida la especie y el nombre común previos.
            setField('especie', '')
            setField('especieId', undefined)
            setField('nombreComun', '')
            setField('nombreComunId', undefined)
            didPersistCatalog = true
            break
          }

          case 'especie': {
            // Id de familia explícito (más robusto que buscar por nombre); fallback por nombre solo
            // cuando el id no llegó (edición/adopción donde mapLocalRecordToForm deja familiaId undefined).
            let familyId = form?.familiaId
            if (familyId == null && form?.familia) {
              const families = await getLocalFamilies()
              familyId = families.find(
                f => normalizeText(f.name) === normalizeText(String(form.familia)),
              )?.id
            }
            if (familyId == null) {
              showAlert({
                title: 'Familia requerida',
                message: 'Selecciona o crea una familia antes de agregar una especie.',
                variant: 'error',
              })
              setIsCreating(false)
              return
            }
            const newSpecieId = await insertLocalSpecie(value, familyId, estadoValidacion)
            if (newSpecieId == null) {
              showAlert({
                title: 'Error',
                message: 'No se pudo crear la especie. Intenta de nuevo.',
                variant: 'error',
              })
              setIsCreating(false)
              return
            }
            setField('especie', value)
            setField('especieId', newSpecieId)
            // Una especie nueva invalida el nombre común previo.
            setField('nombreComun', '')
            setField('nombreComunId', undefined)
            didPersistCatalog = true
            break
          }

          case 'nombreComun': {
            // Id de especie explícito; fallback por nombre solo si el id no está disponible.
            let specieId = form?.especieId
            if (specieId == null && form?.especie) {
              const species = await getLocalSpecies()
              specieId = species.find(
                s => normalizeText(s.scientificName) === normalizeText(String(form.especie)),
              )?.id
            }
            if (specieId == null) {
              showAlert({
                title: 'Especie requerida',
                message: 'Selecciona o crea una especie antes de agregar un nombre común.',
                variant: 'error',
              })
              setIsCreating(false)
              return
            }
            // Fijar el id reservado (negativo) del nuevo pseudónimo: el push lo crea (id no
            // confirmado) y el reconcile al eliminarlo limpia el form (evita nombre fantasma).
            const newCommonNameId = await insertLocalCommonName(value, specieId, estadoValidacion)
            if (newCommonNameId == null) {
              showAlert({
                title: 'Error',
                message: 'No se pudo crear el nombre común. Intenta de nuevo.',
                variant: 'error',
              })
              setIsCreating(false)
              return
            }
            setField('nombreComun', value)
            setField('nombreComunId', newCommonNameId)
            didPersistCatalog = true
            break
          }

          case 'parroquia':
            setField('parroquia', value)
            setField('parroquiaId', undefined)
            if (picker.relatedFields) {
              picker.relatedFields.forEach((field: string) => {
                setField(field, '')
              })
            }
            break

          case 'sitio': {
            const selectedTenantId = await StorageService.getSelectedTenantId()
            // Sin tenant activo no se crea el sitio: evita relaciones huerfanas en backend/local.
            if (selectedTenantId == null) {
              showAlert({
                title: 'Tenant requerido',
                message: 'Selecciona un tenant activo antes de crear un sitio.',
                variant: 'error',
              })
              setIsCreating(false)
              return
            }

            setField('sitioId', undefined)
            setField('sitio', value)
            setField('sitioLabel', value)
            setField('sitioEstadoValidacion', estadoValidacion)
            try {
              await insertLocalSite(value, selectedTenantId, {
                estadoValidacion,
              })
              didPersistCatalog = true
            } catch (e) {
              console.warn('insertLocalSite error:', e)
            }
            break
          }

          case 'seccion':
            setField('seccion', value)
            break

          default:
            setField(picker.field, value)
            break
        }

        // Refresco del catálogo compartido tras persistir (la opción nueva ya está en SQLite).
        if (didPersistCatalog) {
          try {
            await onCatalogMutation?.()
          } catch (e) {
            console.warn('onCatalogMutation error:', e)
          }
        }

        setIsCreating(false)
        handleClose()
      } catch (error) {
        console.error('Error creating new item:', error)
        showAlert({
          title: 'Error',
          message: 'Ocurrió un error al crear el elemento',
          variant: 'error',
        })
        setIsCreating(false)
      }
      return
    }

    setField(picker.field, value)
    if (picker.field === 'nombreComun') {
      setField('nombreComunId', undefined)
    }
    handleClose()
  }

  const handleInlineAddNew = () => {
    if (!queryValue || isCreating) return
    Keyboard.dismiss()
    void handleAddNew(queryValue)
  }

  // --- Editar/eliminar entradas PENDIENTES (familia/especie/nombre común/sitio) antes del push ---
  const PENDING_EDITABLE_FIELDS = ['familia', 'especie', 'nombreComun', 'sitio']
  const isPendingActionField = PENDING_EDITABLE_FIELDS.includes(String(picker.field))
  const isPendingOption = (option: SelectOption) =>
    isPendingActionField && option.estadoValidacion === 'pendiente'
  // Eliminar excluye la selección actual (espejo del patrón de sitios): para corregir lo seleccionado
  // se usa Editar (renombrar), que sí actualiza el form.
  const canDeletePendingOption = (option: SelectOption) =>
    isPendingOption(option) && !isSelectedOption(option)

  const deleteReasonMessage = (reason?: string) =>
    reason === 'in_use'
      ? 'Está en uso por un árbol guardado o borrador. Renómbralo, o edita/elimina ese árbol primero.'
      : reason === 'not_pending'
        ? 'Solo se pueden eliminar entradas marcadas como Nuevo.'
        : 'No se encontró esta entrada en el catálogo local.'

  // Limpia el form si la entrada borrada (o un descendiente en cascada) estaba seleccionada.
  const reconcileFormAfterDelete = (result: DeletePendingResult) => {
    const familyHit = result.deletedFamilyId != null && form?.familiaId === result.deletedFamilyId
    const specieHit = result.deletedSpecieIds?.some(id => id === form?.especieId)
    const commonHit = result.deletedCommonNameIds?.some(id => id === form?.nombreComunId)
    if (familyHit) {
      setField('familia', ''); setField('familiaId', undefined)
      setField('especie', ''); setField('especieId', undefined)
      setField('nombreComun', ''); setField('nombreComunId', undefined)
    } else if (specieHit) {
      setField('especie', ''); setField('especieId', undefined)
      setField('nombreComun', ''); setField('nombreComunId', undefined)
    } else if (commonHit) {
      setField('nombreComun', ''); setField('nombreComunId', undefined)
    }
  }

  const removeOptionFromPicker = (option: SelectOption) => {
    const isSame = (candidate: SelectOption) =>
      String(candidate.value) === String(option.value) &&
      normalizeText(candidate.label) === normalizeText(option.label)
    setPicker({
      ...picker,
      options: picker.options?.filter(candidate => !isSame(candidate)),
      allOptions: picker.allOptions?.filter(candidate => !isSame(candidate)),
    })
  }

  const handleDeletePendingOption = async (option: SelectOption) => {
    if (!canDeletePendingOption(option) || deletingSiteKey) return
    const id = typeof option.value === 'number' ? option.value : undefined
    if (id == null) return

    const confirmed = await showConfirm({
      title: 'Eliminar',
      message: `¿Eliminar "${option.label}" del catálogo local? Esta acción no se puede deshacer.`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      variant: 'warning',
    })
    if (!confirmed) return

    setDeletingSiteKey(siteDeleteKey(option))
    try {
      let result: DeletePendingResult
      if (picker.field === 'sitio') {
        const tenantId = await StorageService.getSelectedTenantId()
        result = await deleteUnusedPendingLocalSite({ siteId: id, name: option.label, tenantId })
      } else if (picker.field === 'familia') {
        result = await deleteUnusedPendingLocalFamily({ id })
      } else if (picker.field === 'especie') {
        result = await deleteUnusedPendingLocalSpecie({ id })
      } else if (picker.field === 'nombreComun') {
        result = await deleteUnusedPendingLocalCommonName({ id })
      } else {
        return
      }

      if (result.deleted) {
        if (normalizeText(query) === normalizeText(option.label)) setQuery('')
        removeOptionFromPicker(option)
        reconcileFormAfterDelete(result)
        await onCatalogMutation?.()
        showAlert({
          title: 'Eliminado',
          message: `"${option.label}" se eliminó del catálogo local.`,
          variant: 'success',
        })
        return
      }

      showAlert({ title: 'No se puede eliminar', message: deleteReasonMessage(result.reason), variant: 'warning' })
    } catch (error) {
      console.warn('handleDeletePendingOption error:', error)
      showAlert({ title: 'No se puede eliminar', message: 'Ocurrió un error al eliminar.', variant: 'error' })
    } finally {
      setDeletingSiteKey(null)
    }
  }

  const handleEditPendingOption = (option: SelectOption) => {
    if (!isPendingOption(option)) return
    Keyboard.dismiss()
    setEditingOption(option)
  }

  // Aplica el nuevo nombre al form si la entrada renombrada está seleccionada.
  const applyRenameToForm = (option: SelectOption, newName: string) => {
    switch (picker.field) {
      case 'familia':
        if (form?.familiaId === option.value) setField('familia', newName)
        break
      case 'especie':
        if (form?.especieId === option.value) setField('especie', newName)
        break
      case 'nombreComun':
        if (form?.nombreComunId === option.value) setField('nombreComun', newName)
        break
      case 'sitio':
        if (normalizeText(String(form?.sitioLabel || form?.sitio || '')) === normalizeText(option.label)) {
          setField('sitio', newName)
          setField('sitioLabel', newName)
        }
        break
    }
  }

  const handleRenameOption = async (option: SelectOption, rawName: string) => {
    const id = typeof option.value === 'number' ? option.value : undefined
    const newName = rawName.trim()
    if (id == null || !newName) { setEditingOption(null); return }

    let result: { ok: boolean; reason?: string }
    if (picker.field === 'familia') result = await renamePendingLocalFamily({ id, newName })
    else if (picker.field === 'especie') result = await renamePendingLocalSpecie({ id, newName })
    else if (picker.field === 'nombreComun') result = await renamePendingLocalCommonName({ id, newName })
    else if (picker.field === 'sitio') result = await renamePendingLocalSite({ id, newName })
    else { setEditingOption(null); return }

    if (!result.ok) {
      showAlert({
        title: 'No se pudo actualizar',
        message: result.reason === 'duplicate'
          ? `Ya existe "${newName}". Selecciónalo en la lista en vez de crear uno nuevo.`
          : result.reason === 'not_pending'
            ? 'Solo se pueden editar entradas marcadas como Nuevo.'
            : 'No se encontró esta entrada en el catálogo local.',
        variant: 'warning',
      })
      return
    }

    // Refrescar el picker abierto (snapshot) y el form, luego el catálogo compartido.
    const renameInList = (list?: SelectOption[]) =>
      list?.map(candidate =>
        (String(candidate.value) === String(option.value) && normalizeText(candidate.label) === normalizeText(option.label))
          ? { ...candidate, label: newName }
          : candidate,
      )
    setPicker({ ...picker, options: renameInList(picker.options), allOptions: renameInList(picker.allOptions) })
    applyRenameToForm(option, newName)
    await onCatalogMutation?.()
    setEditingOption(null)
    showAlert({ title: 'Actualizado', message: `Se renombró a "${newName}".`, variant: 'success' })
  }

  // Botón de 3 puntos (kebab): abre el menú Editar/Eliminar para la opción pendiente.
  const renderPendingActions = (option: SelectOption) => {
    if (!isPendingOption(option)) return null
    const isDeleting = deletingSiteKey === siteDeleteKey(option)
    return (
      <TouchableOpacity
        onPress={event => {
          event.stopPropagation()
          setActionMenuOption(option)
        }}
        disabled={isDeleting}
        style={styles.pendingMenuButton}
        activeOpacity={0.7}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel={`Opciones de ${option.label}`}>
        {isDeleting ? (
          <ActivityIndicator size="small" color={colors.status.error} />
        ) : (
          <MaterialIcons name="more-vert" size={iconSizes.searchIcon} color={colors.text.medium} />
        )}
      </TouchableOpacity>
    )
  }

  const handleClose = () => {
    Keyboard.dismiss()
    setKeyboardOffset(0)
    setQuery('')
    setEditingOption(null)
    setActionMenuOption(null)
    setPicker({ open: false })
  }

  const handleCloseRef = useRef(handleClose)
  handleCloseRef.current = handleClose

  const dragY = useRef(new Animated.Value(0)).current

  const dragSnapBack = useRef(() => {
    Animated.spring(dragY, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start()
  })

  const dragClose = useRef(() => {
    Animated.timing(dragY, { toValue: 600, duration: 200, useNativeDriver: true }).start(
      () => {
        handleCloseRef.current()
      },
    )
  })

  // HandleBar: reclama el responder desde el inicio (sin botones hijos que interferir)
  const handleBarPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderMove: (_, { dy }) => {
        if (dy > 0) dragY.setValue(dy)
      },
      onPanResponderRelease: (_, { dy, vy }) => {
        const goingUp = vy < 0
        if (!goingUp && (vy > 0.5 || dy > 80)) dragClose.current()
        else dragSnapBack.current()
      },
    }),
  ).current

  // Header: solo activa en movimiento hacia abajo para no bloquear botones
  const headerSwipePan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, { dy, dx }) => dy > 10 && dy > Math.abs(dx),
      onMoveShouldSetPanResponderCapture: (_, { dy, dx }) =>
        dy > 10 && dy > Math.abs(dx),
      onPanResponderMove: (_, { dy }) => {
        if (dy > 0) dragY.setValue(dy)
      },
      onPanResponderRelease: (_, { dy, vy }) => {
        const goingUp = vy < 0
        if (!goingUp && (vy > 0.5 || dy > 80)) dragClose.current()
        else dragSnapBack.current()
      },
    }),
  ).current

  const renderOption = ({ item }: { item: SelectOption }) => {
    const isPending = item.estadoValidacion === 'pendiente'
    const isRecommended = item.guidanceTone === 'recommended'
    const isUsual = item.guidanceTone === 'usual'
    const isUnusual = item.guidanceTone === 'unusual'
    // markOptionsSelected (nombre común informativo): verificadas se ven seleccionadas; pendientes no.
    const isSelected = picker.markOptionsSelected ? !isPending : isSelectedOption(item)

    return (
      <TouchableOpacity
        onPress={() => handleSelect(item)}
        style={[
          styles.optionItem,
          isRecommended && styles.optionItemRecommended,
          isUsual && styles.optionItemUsual,
          isUnusual && styles.optionItemUnusual,
          useTwoColumnOptions && styles.optionItemGrid,
          isSelected && styles.optionItemSelected,
        ]}
        activeOpacity={0.7}>
        <Text
          style={[
            styles.optionText,
            isUnusual && !isSelected && styles.optionTextUnusual,
            isSelected && styles.optionTextSelected,
          ]}
          numberOfLines={2}>
          {item.label}
        </Text>
        {isPending && (
          <View style={styles.pendingBadge}>
            <Text style={styles.pendingBadgeText}>Nuevo</Text>
          </View>
        )}
        {renderPendingActions(item)}
      </TouchableOpacity>
    )
  }

  // Celda compartida por la taxonomía (fila de ancho fijo) y el grid con icono (wrap). El sizing
  // se inyecta por parámetro porque difiere: taxonomía usa flex:1 + maxWidth; el wrap usa width.
  const renderGridCell = (
    option: SelectOption,
    index: number,
    sizeStyle: any,
  ) => {
    const isPending = option.estadoValidacion === 'pendiente'
    const optionIcon = option.icon
    const isRecommended = option.guidanceTone === 'recommended'
    const isUsual = option.guidanceTone === 'usual'
    const isUnusual = option.guidanceTone === 'unusual'
    const isSelected = picker.markOptionsSelected ? !isPending : isSelectedOption(option)

    return (
      <TouchableOpacity
        key={optionKey(option, index)}
        onPress={() => handleSelect(option)}
        style={[
          styles.optionItem,
          sizeStyle,
          optionIcon ? styles.iconOptionItem : null,
          isRecommended && styles.optionItemRecommended,
          isUsual && styles.optionItemUsual,
          isUnusual && styles.optionItemUnusual,
          isSelected && styles.optionItemSelected,
        ]}
        activeOpacity={0.7}>
        {optionIcon ? (
          <View
            style={[
              styles.iconOptionIconWrap,
              isUnusual && !isSelected && styles.iconOptionIconMuted,
            ]}>
            {optionIcon}
          </View>
        ) : null}
        <View style={styles.taxonomyHeaderRow}>
          <Text
            style={[
              styles.optionText,
              styles.taxonomyOptionText,
              isUnusual && !isSelected && styles.optionTextUnusual,
              isSelected && styles.optionTextSelected,
            ]}
            numberOfLines={optionIcon ? 2 : 3}>
            {option.label}
          </Text>
          {renderPendingActions(option)}
        </View>
        {isPending && (
          <View style={styles.pendingBadge}>
            <Text style={styles.pendingBadgeText}>Nuevo</Text>
          </View>
        )}
      </TouchableOpacity>
    )
  }

  const renderTaxonomyRow = ({ item: row }: { item: SelectOption[] }) => (
    <View style={styles.taxonomyGridRow}>
      {row.map((option, index) =>
        renderGridCell(option, index, [
          styles.taxonomyOptionItem,
          { maxWidth: gridCellMaxWidth },
        ]),
      )}
      {row.length < gridColumnCount &&
        Array.from({ length: gridColumnCount - row.length }).map((_, index) => (
          <View
            key={`empty-${index}`}
            style={[styles.taxonomyOptionPlaceholder, { maxWidth: gridCellMaxWidth }]}
          />
        ))}
    </View>
  )

  if (picker.multiSelect) {
    return (
      <MultiSelectModal
        picker={picker}
        setPicker={setPicker}
        setForm={setForm}
        form={form}
      />
    )
  }

  return (
    <>
    <Modal
      visible={modalVisible}
      transparent
      animationType="none"
      onRequestClose={handleClose}>
      <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
        <View style={styles.overlayContainer}>
          <View style={styles.keyboardAvoidContainer}>
            <Animated.View style={{ transform: [{ translateY: dragY }] }}>
              <View
                style={[styles.modalContainer, { marginBottom: keyboardPanelOffset }]}
                onTouchStart={event => event.stopPropagation()}>
                {/* Chrome superior (handle + header) medido para reservar espacio real al buscador */}
                <View onLayout={handleTopChromeLayout}>
                  {/* Handle bar — área ampliada para arrastrar hacia abajo y cerrar */}
                  <View
                    style={{ paddingVertical: 10, width: '100%', alignItems: 'center' }}
                    {...handleBarPan.panHandlers}>
                    <View style={styles.handleBar} />
                  </View>

                  {/* Header — deslizar hacia abajo cierra sin bloquear botones */}
                  <View style={styles.headerContainer} {...headerSwipePan.panHandlers}>
                    <View style={styles.headerTitleGroup}>
                      <Text
                        style={styles.headerTitle}
                        numberOfLines={1}
                        ellipsizeMode="tail">
                        {`${picker.displayName || picker.field}`}
                      </Text>
                    </View>
                    <View style={styles.headerActions}>
                      <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
                        <MaterialIcons
                          name="close"
                          size={iconSizes.closeIcon}
                          color={colors.text.white}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                  {showSearchField && (
                    <View style={styles.topSearchWrapper}>
                      <View style={styles.searchContainer}>
                        <MaterialIcons
                          name="search"
                          size={iconSizes.searchIcon}
                          color={colors.text.secondary}
                          style={styles.searchIconContainer}
                        />
                        <TextInput
                          placeholder={searchPlaceholder}
                          placeholderTextColor="rgba(255, 255, 255, 0.4)"
                          value={query}
                          onChangeText={setQuery}
                          style={styles.searchInput}
                          returnKeyType="search"
                        />
                        {query.length > 0 && (
                          <TouchableOpacity
                            onPress={() => setQuery('')}
                            style={styles.searchCloseButton}
                            activeOpacity={0.75}
                            accessibilityRole="button"
                            accessibilityLabel="Limpiar búsqueda">
                            <MaterialIcons
                              name="close"
                              size={iconSizes.searchIcon}
                              color={colors.text.secondary}
                            />
                          </TouchableOpacity>
                        )}
                      </View>
                      {showInlineAddNew && (
                        <TouchableOpacity
                          onPress={handleInlineAddNew}
                          style={[
                            styles.inlineAddNewButton,
                            isCreating && styles.inlineAddNewButtonDisabled,
                          ]}
                          activeOpacity={0.75}
                          disabled={isCreating}
                          accessibilityRole="button"
                          accessibilityLabel={`Agregar ${queryValue}`}>
                          {isCreating ? (
                            <ActivityIndicator size="small" color={colors.primary.green} />
                          ) : (
                            <MaterialIcons
                              name="add-circle-outline"
                              size={iconSizes.addNewIcon + 4}
                              color={colors.primary.green}
                              style={styles.addNewIconContainer}
                            />
                          )}
                          <Text style={styles.inlineAddNewText}>
                            {isCreating
                              ? 'Guardando...'
                              : `${picker.searchPlaceholder === 'Crear nuevo' ? 'Crear' : 'Agregar'} "${queryValue}"`}
                          </Text>
                        </TouchableOpacity>
                      )}
                      {canCreateFromSearch && queryValue.length > 0 && hasExactOptionMatch && (
                        <Text style={styles.alreadyExistsText}>
                          «{queryValue}» ya existe (igual sin tildes ni mayúsculas).
                        </Text>
                      )}
                    </View>
                  )}
                </View>

                <View style={[styles.contentWrapper, { paddingBottom: listBottomGap }]}>
                  {editingOption ? (
                    <View style={{ padding: spacing.lg }}>
                      <Text style={styles.editPanelTitle}>
                        {`Editar ${picker.displayName || picker.field}`}
                      </Text>
                      <AddNewItemModal
                        fieldName={String(picker.displayName || picker.field)}
                        initialValue={editingOption.label}
                        confirmLabel="ACTUALIZAR"
                        onAdd={newName => void handleRenameOption(editingOption, newName)}
                        onCancel={() => setEditingOption(null)}
                      />
                    </View>
                  ) : isIconGrid ? (
                    // Grid finito con icono: flujo natural (flex-wrap). maxHeight solo acota
                    // (nunca oculta como hacía la altura fija); el ScrollView salva el caso raro
                    // de desborde (landscape o más opciones que columnas).
                    <ScrollView
                      style={{ maxHeight: Math.max(optionRowHeight, availableListHeight) }}
                      contentContainerStyle={styles.iconGridWrap}
                      showsVerticalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled">
                      {filteredOptions.length === 0 ? (
                        <View style={styles.emptyContainer}>
                          <Text style={styles.emptyText}>
                            No hay opciones disponibles
                          </Text>
                        </View>
                      ) : (
                        filteredOptions.map((option, index) =>
                          renderGridCell(option, index, [
                            styles.iconGridCell,
                            { width: iconGridCellWidth },
                          ]),
                        )
                      )}
                    </ScrollView>
                  ) : isColumnGrid ? (
                    <SectionList
                      sections={taxonomyGridSections}
                      keyExtractor={(row, index) =>
                        `${row.map(option => String(option.value)).join('-')}-${index}`
                      }
                      renderItem={renderTaxonomyRow}
                      renderSectionHeader={({ section }) =>
                        section.showHeader ? (
                          <View style={styles.sectionHeader}>
                            <Text style={styles.sectionHeaderText}>{section.title}</Text>
                          </View>
                        ) : null
                      }
                      ItemSeparatorComponent={() => (
                        <View style={styles.optionSeparator} />
                      )}
                      ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                          <Text style={styles.emptyText}>
                            No hay opciones disponibles
                          </Text>
                        </View>
                      }
                      style={styles.optionsList}
                      contentContainerStyle={styles.optionsListContent}
                      onContentSizeChange={handleContentSizeChange}
                      scrollEnabled={shouldScrollOptions}
                      showsVerticalScrollIndicator={shouldScrollOptions}
                      keyboardShouldPersistTaps="handled"
                      stickySectionHeadersEnabled={false}
                      initialNumToRender={Math.ceil(
                        MAX_VISIBLE_OPTIONS / gridColumnCount,
                      )}
                      maxToRenderPerBatch={
                        Math.ceil(MAX_VISIBLE_OPTIONS / gridColumnCount) + 3
                      }
                      windowSize={5}
                      removeClippedSubviews={Platform.OS === 'android'}
                    />
                  ) : useTwoColumnOptions ? (
                    <FlatList
                      data={filteredOptions}
                      keyExtractor={optionKey}
                      renderItem={renderOption}
                      numColumns={2}
                      columnWrapperStyle={styles.gridRow}
                      ItemSeparatorComponent={() => (
                        <View style={styles.optionSeparator} />
                      )}
                      ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                          <Text style={styles.emptyText}>
                            No hay opciones disponibles
                          </Text>
                        </View>
                      }
                      style={styles.optionsGrid}
                      contentContainerStyle={styles.optionsListContent}
                      onContentSizeChange={handleContentSizeChange}
                      scrollEnabled={shouldScrollOptions}
                      showsVerticalScrollIndicator={shouldScrollOptions}
                      keyboardShouldPersistTaps="handled"
                      removeClippedSubviews={Platform.OS === 'android'}
                    />
                  ) : (
                    <SectionList
                      sections={optionSections}
                      keyExtractor={optionKey}
                      renderItem={renderOption}
                      renderSectionHeader={({ section }) =>
                        section.showHeader ? (
                          <View style={styles.sectionHeader}>
                            <Text style={styles.sectionHeaderText}>{section.title}</Text>
                          </View>
                        ) : null
                      }
                      ItemSeparatorComponent={() => (
                        <View style={styles.optionSeparator} />
                      )}
                      ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                          <Text style={styles.emptyText}>
                            No hay opciones disponibles
                          </Text>
                        </View>
                      }
                      style={styles.optionsList}
                      contentContainerStyle={styles.optionsListContent}
                      onContentSizeChange={handleContentSizeChange}
                      scrollEnabled={shouldScrollOptions}
                      showsVerticalScrollIndicator={shouldScrollOptions}
                      keyboardShouldPersistTaps="handled"
                      stickySectionHeadersEnabled={false}
                      initialNumToRender={MAX_VISIBLE_OPTIONS}
                      maxToRenderPerBatch={MAX_VISIBLE_OPTIONS + 2}
                      windowSize={5}
                      removeClippedSubviews={Platform.OS === 'android'}
                    />
                  )}
                </View>
              </View>
            </Animated.View>
          </View>
        </View>
      </Animated.View>
    </Modal>

    <Modal
      visible={!!actionMenuOption}
      transparent
      animationType="fade"
      onRequestClose={() => setActionMenuOption(null)}>
      <TouchableOpacity
        style={styles.actionMenuBackdrop}
        activeOpacity={1}
        onPress={() => setActionMenuOption(null)}>
        <View style={styles.actionMenuCard} onStartShouldSetResponder={() => true}>
          <Text style={styles.actionMenuTitle} numberOfLines={1}>
            {actionMenuOption?.label}
          </Text>
          <TouchableOpacity
            style={styles.actionMenuItem}
            activeOpacity={0.7}
            onPress={() => {
              const option = actionMenuOption
              setActionMenuOption(null)
              if (option) handleEditPendingOption(option)
            }}>
            <MaterialIcons name="edit" size={iconSizes.searchIcon} color={colors.primary.green} />
            <Text style={styles.actionMenuItemText}>Editar</Text>
          </TouchableOpacity>
          {actionMenuOption && canDeletePendingOption(actionMenuOption) && (
            <TouchableOpacity
              style={styles.actionMenuItem}
              activeOpacity={0.7}
              onPress={() => {
                const option = actionMenuOption
                setActionMenuOption(null)
                if (option) void handleDeletePendingOption(option)
              }}>
              <MaterialIcons name="delete-outline" size={iconSizes.searchIcon} color={colors.status.error} />
              <Text style={[styles.actionMenuItemText, styles.actionMenuItemTextDanger]}>Eliminar</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.actionMenuItem, styles.actionMenuCancelItem]}
            activeOpacity={0.7}
            onPress={() => setActionMenuOption(null)}>
            <Text style={[styles.actionMenuItemText, styles.actionMenuCancelText]}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
    </>
  )
}
