import React, { useCallback, useEffect, useState } from 'react'
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  LayoutAnimation,
  ImageBackground,
  Image,
  Modal,
  ScrollView,
  ActivityIndicator,
  Alert,
  TextInput,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import PhotoCarousel from '@components/PhotoCarousel/PhotoCarousel'
import PhotoMarkerEditorModal from './RegisterTree/components/PhotoMarkerEditorModal'
import CropEditorModal from '@components/photoEditing/CropEditorModal'
import PhotoActionsSheet from '@components/photoEditing/PhotoActionsSheet'
import PhotoViewerModal from '@components/photoEditing/PhotoViewerModal'
import CustomToggle from '@components/CustomToggle'
import { ErrorAlert, ConfirmationAlert } from '@components/Alerts'
import { styles as alertStyles } from '@components/Alerts/CustomAlerts.styles'
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons'
import { colors, spacing } from '@styles/theme'
import { pickPhotosFromGallery, capturePhotoFromCamera } from '@services/treePhotoPicker'
import { adoptRemoteTreeForEdit, updateLocalTreePhotos } from './RegisterTree/data/localTreeService'
import { resolvePrincipalIndex } from './RegisterTree/data/photoPrincipal'
import { enumToLabel, parseObservaciones } from './RegisterTree/utils/registrationStatus'
import { getTreeDetailCache, resolveDetailCacheId, resolveServerTreeId } from './RegisterTree/data/treeDetailService'
import { DEFAULT_DISABLE_REASON } from './RegisterTree/data/treeStatusService'
import { RegisterTreeForm } from './RegisterTree/types'
import { useScreenDimensions } from '../hooks/useScreenDimensions'
import { useMyRecords, TabKey, DateFilter } from '../hooks/useMyRecords'
import { parseRecordDate } from '../utils/dateFilterUtils'
import HeaderBar from './RegisterTree/components/HeaderBar'
import TreeDiagnosticModal from './RegisterTree/components/TreeDiagnosticModal'
import {
  styles,
  cardStyles,
  expandedStyles,
  emptyStateStyles,
  headerStyles,
  tabBarStyles,
  codeSearchStyles,
  dateFilterStyles,
} from './MyRecordsScreen.styles'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const safeDateLabel = (value: string | null | undefined, full = false): string => {
  const d = parseRecordDate(value)
  if (!d) return '—'
  return full
    ? d.toLocaleString()
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

const getDynamicItemWidth = (contentLength: number, isTablet?: boolean) => {
  if (contentLength > 56) return '100%'
  if (contentLength > 30) return isTablet ? '48%' : '100%'
  return isTablet ? '31.8%' : '48.5%'
}

// ---------------------------------------------------------------------------
// DetailRow
// ---------------------------------------------------------------------------

interface DetailRowProps {
  label: string
  value: string | number | null | undefined
  isTablet: boolean
}

const DetailRow = ({ label, value, isTablet }: DetailRowProps) => {
  const safeValue =
    value !== null && value !== undefined && String(value).trim() !== ''
      ? String(value)
      : '—'
  const contentLength = `${label}${safeValue}`.length
  const dynamicWidth = getDynamicItemWidth(contentLength, isTablet)
  const isLongContent = contentLength > 56

  return (
    <View
      style={[
        expandedStyles.detailRow,
        { width: dynamicWidth },
        isTablet && expandedStyles.detailRowTablet,
      ]}>
      <Text
        style={[expandedStyles.detailLabel, isTablet && expandedStyles.detailLabelTablet]}
        numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={[expandedStyles.detailValue, isTablet && expandedStyles.detailValueTablet]}
        numberOfLines={isLongContent ? undefined : 2}>
        {safeValue}
      </Text>
    </View>
  )
}

// ---------------------------------------------------------------------------
// SectionHeader
// ---------------------------------------------------------------------------

interface SectionHeaderProps {
  title: string
  icon: any
  isTablet: boolean
}

const SectionHeader = ({ title, icon, isTablet }: SectionHeaderProps) => (
  <View
    style={[
      expandedStyles.sectionHeader,
      isTablet && expandedStyles.sectionHeaderTablet,
    ]}>
    <MaterialIcons name={icon} size={isTablet ? 18 : 14} color={colors.primary.dark} />
    <Text
      style={[
        expandedStyles.sectionTitle,
        isTablet && expandedStyles.sectionTitleTablet,
      ]}>
      {title}
    </Text>
  </View>
)

// ---------------------------------------------------------------------------
// StatsHeader
// ---------------------------------------------------------------------------

interface StatsHeaderProps {
  registeredCount: number
  pendingCount: number
  serverCount: number
  isTablet: boolean
  autoSync: boolean
  onToggleSync: (value: boolean) => void
  showAutoSync?: boolean
}

const StatsHeader = ({
  registeredCount,
  pendingCount,
  serverCount,
  isTablet,
  autoSync,
  onToggleSync,
  showAutoSync = false,
}: StatsHeaderProps) => (
  <View
    style={[headerStyles.statsContainer, isTablet && headerStyles.statsContainerTablet]}>
    {showAutoSync && (
      <View style={headerStyles.syncRow}>
        <Text style={[headerStyles.syncLabel, isTablet && headerStyles.syncLabelTablet]}>
          Sincronización Automática:
        </Text>
        <CustomToggle value={autoSync} onValueChange={onToggleSync} />
      </View>
    )}

    <View style={headerStyles.statsRow}>
      <View style={headerStyles.statItem}>
        <Text style={[headerStyles.statValue, isTablet && headerStyles.statValueTablet]}>
          {registeredCount}
        </Text>
        <Text style={[headerStyles.statLabel, isTablet && headerStyles.statLabelTablet]}>
          Registros enviados
        </Text>
      </View>
      <View style={headerStyles.statDivider} />
      <View style={headerStyles.statItem}>
        <Text
          style={[
            headerStyles.statValue,
            isTablet && headerStyles.statValueTablet,
            { color: colors.status.warning },
          ]}>
          {pendingCount}
        </Text>
        <Text style={[headerStyles.statLabel, isTablet && headerStyles.statLabelTablet]}>
          Por sincronizar
        </Text>
      </View>
      <View style={headerStyles.statDivider} />
      <View style={headerStyles.statItem}>
        <Text
          style={[
            headerStyles.statValue,
            isTablet && headerStyles.statValueTablet,
            { color: colors.status.success },
          ]}>
          {serverCount}
        </Text>
        <Text style={[headerStyles.statLabel, isTablet && headerStyles.statLabelTablet]}>
          Total en servidor
        </Text>
      </View>
    </View>
  </View>
)

// ---------------------------------------------------------------------------
// CodeChangedSection
// ---------------------------------------------------------------------------

interface CodeChangedSectionProps {
  records: any[]
  isTablet: boolean
  onMarkReviewed: (id: number) => void
}

const CodeChangedSection = ({
  records,
  isTablet,
  onMarkReviewed,
}: CodeChangedSectionProps) => {
  const [expanded, setExpanded] = useState(true)
  if (records.length === 0) return null

  return (
    <View
      style={{
        marginHorizontal: spacing.md,
        marginTop: spacing.md,
        borderRadius: 10,
        overflow: 'hidden',
        borderWidth: 1.5,
        borderColor: '#e67e22',
        backgroundColor: '#fff8f0',
      }}>
      <TouchableOpacity
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)
          setExpanded(v => !v)
        }}
        activeOpacity={0.8}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          padding: spacing.md,
          gap: spacing.sm,
        }}>
        <MaterialIcons name="sync-problem" size={isTablet ? 22 : 18} color="#e67e22" />
        <Text
          style={{
            flex: 1,
            fontWeight: '700',
            fontSize: isTablet ? 16 : 13,
            color: '#c0392b',
          }}>
          Códigos actualizados ({records.length})
        </Text>
        <MaterialIcons
          name={expanded ? 'expand-less' : 'expand-more'}
          size={isTablet ? 22 : 18}
          color="#e67e22"
        />
      </TouchableOpacity>
      {expanded &&
        records.map(item => (
          <View
            key={item.id}
            style={{
              borderTopWidth: 1,
              borderTopColor: '#fde8d8',
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
            }}>
            <Text
              style={{
                fontSize: isTablet ? 13 : 11,
                color: colors.text.medium,
                marginBottom: 2,
              }}>
              {item.especie || 'Árbol'} — {item.sitio || ''}
            </Text>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                flexWrap: 'wrap',
              }}>
              <Text
                style={{
                  fontWeight: '600',
                  fontSize: isTablet ? 14 : 12,
                  color: colors.text.dark,
                }}>
                {item.codigoAnterior}
              </Text>
              <MaterialIcons
                name="arrow-forward"
                size={isTablet ? 16 : 12}
                color={colors.text.medium}
              />
              <Text
                style={{
                  fontWeight: '700',
                  fontSize: isTablet ? 14 : 12,
                  color: '#27ae60',
                }}>
                {item.codigoFinal || item.codigoTemporal || '—'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => onMarkReviewed(item.id)}
              activeOpacity={0.8}
              style={{
                marginTop: spacing.xs,
                alignSelf: 'flex-start',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                borderWidth: 1,
                borderColor: '#e67e22',
                borderRadius: 6,
                paddingHorizontal: spacing.sm,
                paddingVertical: 3,
              }}>
              <MaterialIcons name="check" size={14} color="#e67e22" />
              <Text
                style={{
                  fontSize: isTablet ? 13 : 11,
                  color: '#e67e22',
                  fontWeight: '600',
                }}>
                Marcar como revisado
              </Text>
            </TouchableOpacity>
          </View>
        ))}
    </View>
  )
}

// ---------------------------------------------------------------------------
// EmptyState
// ---------------------------------------------------------------------------

interface EmptyStateProps {
  tab: TabKey
  onCreateNew: () => void
  isTablet: boolean
  isFiltered?: boolean
  appliedCodeQuery?: string
}

const TAB_EMPTY_CONFIG: Record<TabKey, { icon: any; title: string; subtitle: string }> = {
  synced: {
    icon: 'cloud-done',
    title: 'Sin Registros Sincronizados',
    subtitle:
      'Aún no has sincronizado ningún árbol con el servidor. Registra árboles en campo y sincronízalos cuando tengas conexión.',
  },
  pending: {
    icon: 'schedule',
    title: 'Sin Pendientes',
    subtitle: 'No tienes registros esperando sincronización. ¡Todo al día!',
  },
  draft: {
    icon: 'edit-note',
    title: 'Sin Borradores',
    subtitle:
      'No tienes borradores guardados. Usa "Guardar como borrador" para completar registros más tarde.',
  },
  disabled: {
    icon: 'block',
    title: 'Sin Árboles Deshabilitados',
    subtitle:
      'No tienes árboles deshabilitados (eliminados lógicos). Al eliminar un árbol sincronizado aparecerá aquí y podrás rehabilitarlo.',
  },
}

const EmptyState = ({
  tab,
  onCreateNew,
  isTablet,
  isFiltered = false,
  appliedCodeQuery = '',
}: EmptyStateProps) => {
  const trimmedCodeQuery = appliedCodeQuery.trim()
  const config = trimmedCodeQuery
    ? {
        icon: 'search-off',
        title: 'No se encontraron árboles',
        subtitle: `No hay árboles sincronizados que coincidan con el código "${trimmedCodeQuery}".`,
      }
    : isFiltered
    ? {
        icon: 'search-off',
        title: 'Sin coincidencias',
        subtitle: 'Ajusta los filtros o límpialos para ver todos los registros.',
      }
    : TAB_EMPTY_CONFIG[tab]
  const showCreateBtn = tab === 'draft' && !isFiltered

  return (
    <View
      style={[emptyStateStyles.container, isTablet && emptyStateStyles.containerTablet]}>
      <View
        style={[emptyStateStyles.mainCard, isTablet && emptyStateStyles.mainCardTablet]}>
        <View
          style={[
            emptyStateStyles.illustrationContainer,
            isTablet && emptyStateStyles.illustrationContainerTablet,
          ]}>
          <View
            style={[
              emptyStateStyles.illustrationInner,
              isTablet && emptyStateStyles.illustrationInnerTablet,
            ]}>
            <MaterialIcons
              name={config.icon}
              size={isTablet ? 64 : 48}
              color={colors.primary.dark}
            />
          </View>
        </View>

        <Text style={[emptyStateStyles.title, isTablet && emptyStateStyles.titleTablet]}>
          {config.title}
        </Text>
        <Text
          style={[
            emptyStateStyles.subtitle,
            isTablet && emptyStateStyles.subtitleTablet,
          ]}>
          {config.subtitle}
        </Text>

        {showCreateBtn && (
          <TouchableOpacity
            style={[
              emptyStateStyles.createButton,
              isTablet && emptyStateStyles.createButtonTablet,
            ]}
            onPress={onCreateNew}
            activeOpacity={0.8}>
            <MaterialIcons
              name="add-circle-outline"
              size={isTablet ? 28 : 20}
              color={colors.primary.green}
            />
            <Text
              style={[
                emptyStateStyles.createButtonText,
                isTablet && emptyStateStyles.createButtonTextTablet,
              ]}>
              Registrar Nuevo Árbol
            </Text>
          </TouchableOpacity>
        )}

        {!isFiltered && (
          <View
            style={[
              emptyStateStyles.tipContainer,
              isTablet && emptyStateStyles.tipContainerTablet,
            ]}>
            <MaterialIcons
              name="lightbulb-outline"
              size={isTablet ? 18 : 14}
              color={colors.primary.green}
            />
            <Text
              style={[
                emptyStateStyles.tipText,
                isTablet && emptyStateStyles.tipTextTablet,
              ]}>
              {tab === 'draft'
                ? 'Tip: Guarda como borrador para completar después'
                : tab === 'pending'
                  ? 'Tip: Activa la sincronización automática por WiFi'
                  : 'Tip: Sincroniza tus registros cuando tengas conexión'}
            </Text>
          </View>
        )}
      </View>
    </View>
  )
}

// ---------------------------------------------------------------------------
// TabBar
// ---------------------------------------------------------------------------

interface TabBarProps {
  activeTab: TabKey
  counts: { synced: number; pending: number; draft: number; disabled: number }
  onSelect: (tab: TabKey) => void
  isTablet: boolean
}

const TABS: { key: TabKey; label: string; shortLabel?: string; icon: any }[] = [
  { key: 'synced', label: 'Sincronizados', shortLabel: 'Sincron.', icon: 'cloud-done' },
  { key: 'pending', label: 'Pendientes', icon: 'schedule' },
  { key: 'draft', label: 'Borradores', icon: 'edit-note' },
  { key: 'disabled', label: 'Deshabilitados', shortLabel: 'Deshab.', icon: 'block' },
]

const TabBar = ({ activeTab, counts, onSelect, isTablet }: TabBarProps) => (
  <View style={[tabBarStyles.container, isTablet && tabBarStyles.containerTablet]}>
    {TABS.map(({ key, label, shortLabel, icon }) => {
      const isActive = activeTab === key
      const count = counts[key]
      const badgeStyle =
        key === 'synced'
          ? tabBarStyles.badgeSynced
          : key === 'pending'
            ? tabBarStyles.badgePending
            : tabBarStyles.badgeDraft
      const badgeTextStyle =
        key === 'synced'
          ? tabBarStyles.badgeTextSynced
          : key === 'pending'
            ? tabBarStyles.badgeTextPending
            : tabBarStyles.badgeTextDraft
      return (
        <TouchableOpacity
          key={key}
          style={[tabBarStyles.tab, isActive && tabBarStyles.tabActive]}
          onPress={() => {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)
            onSelect(key)
          }}
          activeOpacity={0.7}>
          <View style={tabBarStyles.tabRow}>
            <MaterialIcons
              name={icon}
              size={isTablet ? 16 : 14}
              color={isActive ? colors.primary.dark : colors.text.medium}
            />
            <View style={[tabBarStyles.badge, isActive && badgeStyle]}>
              <Text style={[tabBarStyles.badgeText, isActive && badgeTextStyle]}>
                {count}
              </Text>
            </View>
          </View>
          <Text
            style={[
              tabBarStyles.tabLabel,
              isTablet && tabBarStyles.tabLabelTablet,
              isActive && tabBarStyles.tabLabelActive,
            ]}
            numberOfLines={1}>
            {isTablet ? label : (shortLabel ?? label)}
          </Text>
        </TouchableOpacity>
      )
    })}
  </View>
)

// CodeSearchRow
// ---------------------------------------------------------------------------

interface CodeSearchRowProps {
  value: string
  onChangeText: (value: string) => void
  onSearch: () => void
  onClear: () => void
  isTablet: boolean
  hasActiveQuery: boolean
  isSearching: boolean
}

const CodeSearchRow = ({
  value,
  onChangeText,
  onSearch,
  onClear,
  isTablet,
  hasActiveQuery,
  isSearching,
}: CodeSearchRowProps) => {
  const canSearch = value.trim().length > 0 && !isSearching

  return (
    <View
      style={[
        codeSearchStyles.container,
        isTablet && codeSearchStyles.containerTablet,
      ]}>
      <View style={codeSearchStyles.icon}>
        <MaterialIcons
          name="search"
          size={16}
          color={colors.primary.dark}
        />
      </View>
      <TextInput
        style={codeSearchStyles.input}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={canSearch ? onSearch : undefined}
        placeholder="Buscar por código"
        placeholderTextColor={colors.text.medium}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="search"
        underlineColorAndroid="transparent"
      />
      {(value.length > 0 || hasActiveQuery) && (
        <TouchableOpacity
          style={codeSearchStyles.clearBtn}
          onPress={onClear}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <MaterialIcons name="close" size={18} color={colors.text.medium} />
        </TouchableOpacity>
      )}
      <TouchableOpacity
        style={[
          codeSearchStyles.searchBtn,
          !canSearch && codeSearchStyles.searchBtnDisabled,
        ]}
        onPress={onSearch}
        disabled={!canSearch}
        activeOpacity={0.8}>
        {isSearching ? (
          <ActivityIndicator size="small" color={colors.primary.green} />
        ) : (
          <MaterialIcons
            name="search"
            size={14}
            color={canSearch ? colors.primary.green : colors.text.medium}
          />
        )}
        <Text
          style={[
            codeSearchStyles.searchBtnText,
            !canSearch && codeSearchStyles.searchBtnTextDisabled,
          ]}>
          {isSearching ? 'Buscando…' : 'Buscar'}
        </Text>
      </TouchableOpacity>
    </View>
  )
}

// ---------------------------------------------------------------------------
// SyncHealthBanner — estado de resiliencia de envío (reintentos / error terminal)
// ---------------------------------------------------------------------------

type SyncHealthValue = 'pending' | 'retrying' | 'needs_attention' | 'tenant_blocked'

const SYNC_HEALTH_VISUALS: Record<
  Exclude<SyncHealthValue, 'pending'>,
  { bg: string; fg: string; icon: any; title: string }
> = {
  retrying: {
    bg: 'rgba(245, 124, 0, 0.08)',
    fg: colors.status.warningDark,
    icon: 'sync',
    title: 'Reintentando',
  },
  needs_attention: {
    bg: 'rgba(211, 47, 47, 0.08)',
    fg: colors.status.errorDark,
    icon: 'error-outline',
    title: 'Error de envío — acción requerida',
  },
  tenant_blocked: {
    bg: 'rgba(2, 136, 209, 0.08)',
    fg: colors.status.infoDark,
    icon: 'info-outline',
    title: 'Pendiente: pertenece a otro tenant',
  },
}

const SyncHealthBanner = ({
  item,
  onRetry,
  onExport,
  onDiscard,
  isSyncing,
}: {
  item: any
  onRetry: (id: number) => void
  onExport: (id: number) => void
  onDiscard: (item: any) => void
  isSyncing: boolean
}) => {
  const health: SyncHealthValue = item.syncHealth || 'pending'
  if (health === 'pending') return null

  const visual = SYNC_HEALTH_VISUALS[health]
  const retryCount = item.syncRetryCount ?? 0
  const maxRetries = item.syncMaxRetries ?? 5
  const title =
    health === 'retrying' ? `Reintentando (${retryCount}/${maxRetries})…` : visual.title

  return (
    <View style={[cardStyles.syncHealthBanner, { backgroundColor: visual.bg, borderLeftColor: visual.fg }]}>
      <View style={cardStyles.syncHealthHeaderRow}>
        <MaterialIcons name={visual.icon} size={15} color={visual.fg} />
        <Text style={[cardStyles.syncHealthTitle, { color: visual.fg }]}>{title}</Text>
      </View>
      {item.syncErrorMessage ? (
        <Text style={cardStyles.syncHealthMessage}>{item.syncErrorMessage}</Text>
      ) : null}

      {health === 'needs_attention' && (
        <View style={cardStyles.syncHealthActionsRow}>
          <TouchableOpacity
            onPress={() => onRetry(item.id)}
            disabled={isSyncing}
            style={[
              cardStyles.syncHealthActionBtn,
              { borderColor: colors.status.successDark },
              isSyncing && { opacity: 0.5 },
            ]}>
            <MaterialIcons name="refresh" size={15} color={colors.status.successDark} />
            <Text style={[cardStyles.syncHealthActionText, { color: colors.status.successDark }]}>
              Reintentar
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onExport(item.id)}
            style={[cardStyles.syncHealthActionBtn, { borderColor: colors.status.infoDark }]}>
            <MaterialIcons name="file-download" size={15} color={colors.status.infoDark} />
            <Text style={[cardStyles.syncHealthActionText, { color: colors.status.infoDark }]}>
              {item.exported ? 'Exportar de nuevo' : 'Exportar JSON'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onDiscard(item)}
            style={[cardStyles.syncHealthActionBtn, { borderColor: colors.status.errorDark }]}>
            <MaterialIcons name="delete-outline" size={15} color={colors.status.errorDark} />
            <Text style={[cardStyles.syncHealthActionText, { color: colors.status.errorDark }]}>
              Descartar
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  )
}

// ---------------------------------------------------------------------------
// RecordItem
// ---------------------------------------------------------------------------

const RecordItem = React.memo(
  ({
    item,
    onDelete,
    onEnable,
    onSync,
    onExport,
    onEdit,
    onManagePhotos,
    onPrepare,
    isSyncing,
    isReady,
    isPreparing,
  }: {
    item: any
    onDelete: (item: any) => void
    onEnable: (item: any) => void
    onSync: (id: number) => void
    onExport: (id: number) => void
    onEdit: (item: any) => void
    onManagePhotos: (item: any) => void
    onPrepare: (item: any) => void
    isSyncing: boolean
    isReady: boolean
    isPreparing: boolean
  }) => {
    const [expanded, setExpanded] = useState(false)
    const { isTablet } = useScreenDimensions()

    const withUnit = (raw: any, unit: string) => {
      if (raw === null || raw === undefined || String(raw).trim() === '') return undefined
      return `${raw} ${unit}`
    }

    const isPendingPhotos = item.syncStatus === 'pending_photos'
    const isPendingDraft = item.syncStatus === 'pending_draft'
    const isPendingUpdate = item.syncStatus === 'pending_update'
    const isPendingDisable = item.syncStatus === 'pending_disable' || item.pendingStatusAction === 'disable'
    const isPendingEnable = item.syncStatus === 'pending_enable' || item.pendingStatusAction === 'enable'
    const isPendingStatusChange = isPendingDisable || isPendingEnable
    const isSynced = !isPendingStatusChange && (item.syncStatus === 'synced' || item.sincronizado)
    // Árbol del servidor con eliminado lógico (tab Deshabilitados): solo lectura + rehabilitar.
    const isDisabledTree = !isPendingStatusChange && item.habilitado === false
    const pendingActionLabel = isPendingDisable
      ? 'Eliminación pendiente'
      : isPendingEnable
        ? 'Rehabilitación pendiente'
        : 'Actualización pendiente'
    const pendingActionIcon = isPendingDisable
      ? 'delete-outline'
      : isPendingEnable
        ? 'restore-from-trash'
        : 'update'
    const pendingActionColor = isPendingDisable
      ? colors.status.errorDark
      : isPendingEnable
        ? colors.status.successDark
        : colors.status.infoDark
    const badgeStyle = isSynced
      ? cardStyles.badgeSincronizado
      : isPendingPhotos
        ? cardStyles.badgeFotosPendientes
        : cardStyles.badgePendiente
    const badgeTextStyle = isSynced
      ? cardStyles.badgeSincronizadoText
      : isPendingPhotos
        ? cardStyles.badgeFotosPendientesText
        : cardStyles.badgePendienteText
    const badgeIcon = isSynced
      ? 'check-circle'
      : isPendingPhotos
        ? 'add-photo-alternate'
        : isPendingDraft
        ? 'edit-note'
        : isPendingDisable
          ? 'delete-outline'
          : isPendingEnable
            ? 'restore-from-trash'
            : isPendingUpdate
              ? 'update'
              : 'schedule'
    const badgeColor = isSynced
      ? colors.status.successDark
      : isPendingPhotos
        ? colors.status.infoDark
        : isPendingEnable
          ? colors.status.successDark
          : colors.status.warningDark
    const badgeLabel = isSynced
      ? 'Sincronizado'
      : isPendingPhotos
        ? 'Fotos pendientes'
        : isPendingDraft
          ? 'Borrador'
          : isPendingDisable
            ? 'Eliminación pendiente'
            : isPendingEnable
              ? 'Rehabilitación pendiente'
              : isPendingUpdate
                ? 'Actualización pendiente'
                : 'Pendiente'
    const displayTreeCode =
      item.codigoFinal || item.codigoTemporal || item.acronimo || '—'
    const treeCodeLabel = item.codigoFinal ? 'CÓDIGO FINAL' : 'CÓDIGO TEMPORAL'

    const toggleExpand = () => {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)
      setExpanded(!expanded)
    }

    return (
      <View
        style={[
          cardStyles.card,
          isTablet && cardStyles.cardTablet,
        ]}>
        {/* IMAGE AREA */}
        {item.photoUris?.length > 0 ? (
          <View
            style={[
              cardStyles.cardImageContainer,
              isTablet && cardStyles.cardImageContainerTablet,
            ]}>
            <PhotoCarousel uris={item.photoUris} previewHeight={isTablet ? 240 : 170} />
            <View pointerEvents="none" style={[cardStyles.badgeContainer, badgeStyle]}>
              <MaterialIcons name={isDisabledTree ? 'block' : badgeIcon} size={12} color={isDisabledTree ? colors.status.errorDark : badgeColor} />
              <Text style={badgeTextStyle}>{isDisabledTree ? 'Deshabilitado' : badgeLabel}</Text>
            </View>
          </View>
        ) : (
          <View style={cardStyles.noImageBadgeRow}>
            <View style={[cardStyles.badgeInline, badgeStyle]}>
              <MaterialIcons name={isDisabledTree ? 'block' : badgeIcon} size={12} color={isDisabledTree ? colors.status.errorDark : badgeColor} />
              <Text style={badgeTextStyle}>{isDisabledTree ? 'Deshabilitado' : badgeLabel}</Text>
            </View>
          </View>
        )}

        <View style={cardStyles.cardHeader}>
          {/* CONTENT AREA */}
          <View
            style={[
              cardStyles.contentContainer,
              isTablet && cardStyles.contentContainerTablet,
            ]}>
            <View style={{ paddingBottom: spacing.sm }}>
              <Text
                style={[cardStyles.eyebrowText, isTablet && cardStyles.eyebrowTextTablet]}
                numberOfLines={1}>
                {item.nombreComun || 'DESCONOCIDO'}
              </Text>
              <Text
                style={[
                  cardStyles.mainTitleText,
                  isTablet && cardStyles.mainTitleTextTablet,
                ]}
                numberOfLines={1}>
                {item.especie || 'Especie desconocida'}
              </Text>

              <View
                style={[
                  cardStyles.minimalDivider,
                  isTablet && cardStyles.minimalDividerTablet,
                ]}
              />

              <View style={cardStyles.infoRow}>
                <View
                  style={[
                    cardStyles.infoColumn,
                    cardStyles.infoColumnCode,
                    isTablet && cardStyles.infoColumnTablet,
                  ]}>
                  <Text
                    style={[
                      cardStyles.infoLabel,
                      isTablet && cardStyles.infoLabelTablet,
                    ]}>
                    {treeCodeLabel}
                  </Text>
                  <View style={cardStyles.infoValueContainer}>
                    <MaterialIcons
                      name="tag"
                      size={isTablet ? 16 : 14}
                      color={colors.text.dark}
                    />
                    <Text
                      style={[
                        cardStyles.infoValue,
                        isTablet && cardStyles.infoValueTablet,
                      ]}
                      numberOfLines={1}>
                      {displayTreeCode}
                    </Text>
                  </View>
                </View>
                <View
                  style={[
                    cardStyles.infoColumn,
                    cardStyles.infoColumnHalf,
                    isTablet && cardStyles.infoColumnTablet,
                  ]}>
                  <Text
                    style={[
                      cardStyles.infoLabel,
                      isTablet && cardStyles.infoLabelTablet,
                    ]}>
                    UBICACIÓN
                  </Text>
                  <View style={cardStyles.infoValueContainer}>
                    <MaterialIcons
                      name="place"
                      size={isTablet ? 16 : 14}
                      color={colors.text.dark}
                    />
                    <Text
                      style={[
                        cardStyles.infoValue,
                        isTablet && cardStyles.infoValueTablet,
                      ]}
                      numberOfLines={1}>
                      {item.sitio}
                    </Text>
                  </View>
                </View>
                <View
                  style={[
                    cardStyles.infoColumn,
                    cardStyles.infoColumnHalf,
                    isTablet && cardStyles.infoColumnTablet,
                  ]}>
                  <Text
                    style={[
                      cardStyles.infoLabel,
                      isTablet && cardStyles.infoLabelTablet,
                    ]}>
                    FECHA
                  </Text>
                  <View style={cardStyles.infoValueContainer}>
                    <MaterialIcons
                      name="event"
                      size={isTablet ? 16 : 14}
                      color={colors.text.dark}
                    />
                    <Text
                      style={[
                        cardStyles.infoValue,
                        isTablet && cardStyles.infoValueTablet,
                      ]}>
                      {safeDateLabel(item.fechaRegistro)}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Observaciones/comentario visibles en la card sin desplegar "Más info" (todas las cards). */}
            {item.comentario ? (
              <View style={cardStyles.draftObservationsBox}>
                <View style={cardStyles.draftObservationsHeader}>
                  <MaterialIcons
                    name="sticky-note-2"
                    size={13}
                    color={colors.status.warningDark}
                  />
                  <Text style={cardStyles.draftObservationsLabel}>OBSERVACIONES</Text>
                </View>
                <Text style={cardStyles.draftObservationsText} numberOfLines={4}>
                  {item.comentario}
                </Text>
              </View>
            ) : null}

            {(isPendingUpdate || isPendingStatusChange) && (
              <View style={cardStyles.pendingActionChipRow}>
                <View
                  style={[
                    cardStyles.pendingActionChip,
                    isPendingDisable
                      ? cardStyles.pendingActionChipDelete
                      : isPendingEnable
                        ? cardStyles.pendingActionChipEnable
                      : cardStyles.pendingActionChipUpdate,
                  ]}>
                  <MaterialIcons
                    name={pendingActionIcon}
                    size={13}
                    color={pendingActionColor}
                  />
                  <Text
                    style={[
                      cardStyles.pendingActionChipText,
                      isPendingDisable
                        ? cardStyles.pendingActionChipTextDelete
                        : isPendingEnable
                          ? cardStyles.pendingActionChipTextEnable
                        : cardStyles.pendingActionChipTextUpdate,
                    ]}
                    numberOfLines={1}>
                    {pendingActionLabel}
                  </Text>
                </View>
              </View>
            )}

            {/* Motivo del eliminado lógico (tab Deshabilitados) */}
            {isDisabledTree && item.reasonDeleted ? (
              <View style={cardStyles.editReadinessRow}>
                <MaterialIcons name="info-outline" size={13} color={colors.status.errorDark} />
                <Text style={cardStyles.editReadinessText} numberOfLines={2}>
                  {`Motivo: ${item.reasonDeleted}`}
                </Text>
              </View>
            ) : null}

            {/* Eliminación lógica en cola: aún no está confirmada por el servidor. */}
            {isPendingDisable ? (
              <View style={cardStyles.editReadinessRow}>
                <MaterialIcons name="schedule" size={13} color={colors.status.warningDark} />
                <Text style={cardStyles.editReadinessText} numberOfLines={2}>
                  {item.pendingDeleteReason
                    ? `Pendiente de sincronizar. Motivo: ${item.pendingDeleteReason}`
                    : 'Pendiente de sincronizar la deshabilitación.'}
                </Text>
              </View>
            ) : null}

            {/* Rehabilitación en cola: aún no está confirmada por el servidor. */}
            {isPendingEnable ? (
              <View style={cardStyles.editReadinessRow}>
                <MaterialIcons name="schedule" size={13} color={colors.status.warningDark} />
                <Text style={cardStyles.editReadinessText} numberOfLines={2}>
                  Pendiente de sincronizar la rehabilitación.
                </Text>
              </View>
            ) : null}

            {/* Estado de preparación para edición (solo árboles sincronizados activos) */}
            {isSynced && !isDisabledTree && (
              <View style={cardStyles.editReadinessRow}>
                <MaterialIcons
                  name={isReady ? 'edit' : 'cloud-download'}
                  size={13}
                  color={isReady ? colors.status.successDark : colors.status.infoDark}
                />
                <Text style={cardStyles.editReadinessText}>
                  {isReady
                    ? 'Listo para editar'
                    : isPreparing
                      ? 'Descargando datos…'
                      : 'Descarga los datos para editar'}
                </Text>
              </View>
            )}

            {/* Salud de envío: reintentos en curso o error terminal con acciones (reintentar/exportar/descartar). */}
            {!isSynced && !isDisabledTree && !isPendingStatusChange && (
              <SyncHealthBanner
                item={item}
                onRetry={onSync}
                onExport={onExport}
                onDiscard={onDelete}
                isSyncing={isSyncing}
              />
            )}

            {/* ACTION BAR */}
            <View style={cardStyles.actionBar}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={cardStyles.actionsScroll}>
                  {isPendingStatusChange ? (
                    <View style={[cardStyles.actionPill, cardStyles.actionSync]}>
                      <MaterialIcons name="cloud-sync" size={16} color={colors.status.warningDark} />
                      <Text style={[cardStyles.actionText, { color: colors.status.warningDark }]}>Se enviará al sincronizar</Text>
                    </View>
                  ) : isDisabledTree ? (
                    // Deshabilitado: solo lectura + rehabilitar.
                    <TouchableOpacity
                      onPress={() => onEnable(item)}
                      style={[cardStyles.actionPill, cardStyles.actionEdit]}>
                      <MaterialIcons name="restore-from-trash" size={16} color={colors.status.successDark} />
                      <Text style={[cardStyles.actionText, cardStyles.actionEditText, { color: colors.status.successDark }]}>Rehabilitar</Text>
                    </TouchableOpacity>
                  ) : (
                    <>
                      <TouchableOpacity
                        onPress={() => onDelete(item)}
                        accessibilityRole="button"
                        accessibilityLabel="Eliminar registro"
                        style={[cardStyles.actionPill, cardStyles.actionDelete]}>
                        <MaterialIcons name="delete-outline" size={16} color={colors.status.errorDark} />
                      </TouchableOpacity>
                      
                      {!isPendingPhotos && (
                        isSynced && !isReady ? (
                          <TouchableOpacity
                            onPress={() => onPrepare(item)}
                            disabled={isPreparing}
                            accessibilityRole="button"
                            accessibilityLabel={isPreparing ? 'Descargando datos para editar' : 'Descargar para editar'}
                            style={[cardStyles.actionPill, cardStyles.actionEdit, isPreparing && { opacity: 0.6 }]}>
                            {isPreparing ? (
                              <ActivityIndicator size="small" color={colors.status.infoDark} />
                            ) : (
                              <MaterialIcons name="cloud-download" size={16} color={colors.status.infoDark} />
                            )}
                          </TouchableOpacity>
                        ) : (
                          <TouchableOpacity
                            onPress={() => onEdit(item)}
                            accessibilityRole="button"
                            accessibilityLabel="Editar árbol"
                            style={[cardStyles.actionPill, cardStyles.actionEdit]}>
                            <MaterialIcons name="edit" size={16} color={colors.status.infoDark} />
                          </TouchableOpacity>
                        )
                      )}

                      <TouchableOpacity
                        onPress={() => onManagePhotos(item)}
                        accessibilityRole="button"
                        accessibilityLabel="Gestionar fotos"
                        style={[cardStyles.actionPill, cardStyles.actionPhotos]}>
                        <MaterialIcons name="photo-library" size={16} color={colors.primary.dark} />
                      </TouchableOpacity>

                      {!isSynced && !isPendingUpdate && !isPendingDraft && (
                        <TouchableOpacity
                          onPress={() => onSync(item.id)}
                          disabled={isSyncing}
                          style={[cardStyles.actionPill, cardStyles.actionSync, isSyncing && { opacity: 0.5 }]}>
                          <MaterialIcons name="sync" size={16} color={isSyncing ? colors.text.medium : colors.status.successDark} />
                          <Text style={[cardStyles.actionText, cardStyles.actionSyncText, isSyncing && { color: colors.text.medium }]}>
                            {isSyncing ? 'Sincronizando...' : 'Sincronizar'}
                          </Text>
                        </TouchableOpacity>
                      )}

                      {isPendingUpdate && (
                        <TouchableOpacity
                          onPress={() => onSync(item.id)}
                          disabled={isSyncing}
                          style={[cardStyles.actionPill, cardStyles.actionSync, isSyncing && { opacity: 0.5 }]}>
                          <MaterialIcons name="cloud-upload" size={16} color={isSyncing ? colors.text.medium : colors.status.infoDark} />
                          <Text style={[cardStyles.actionText, { color: isSyncing ? colors.text.medium : colors.status.infoDark }]}>
                            {isSyncing ? 'Actualizando...' : 'Actualizar'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </>
                  )}
                </ScrollView>
              </View>

              <TouchableOpacity
                onPress={toggleExpand}
                activeOpacity={0.7}
                style={cardStyles.actionExpand}
                hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '700',
                    color: colors.primary.dark,
                    marginRight: 4,
                  }}>
                  {expanded ? 'Menos info' : 'Más info'}
                </Text>
                <MaterialIcons
                  name={expanded ? 'expand-less' : 'expand-more'}
                  size={isTablet ? 22 : 18}
                  color={colors.primary.dark}
                />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {expanded && (
          <View
            style={[
              expandedStyles.expandedContent,
              isTablet && expandedStyles.expandedContentTablet,
            ]}>
            <SectionHeader title="Ubicación" icon="location-on" isTablet={isTablet} />
            <View
              style={[
                expandedStyles.detailGrid,
                isTablet && expandedStyles.detailGridTablet,
              ]}>
              <DetailRow label="Sitio" value={item.sitio} isTablet={isTablet} />
              <DetailRow
                label="Referencia"
                value={item.referencia_ubicacion}
                isTablet={isTablet}
              />
              <DetailRow label="Latitud" value={item.lat} isTablet={isTablet} />
              <DetailRow label="Longitud" value={item.lng} isTablet={isTablet} />
              <DetailRow
                label="Altitud"
                value={withUnit(item.altitud, 'msnm')}
                isTablet={isTablet}
              />
            </View>

            <View
              style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]}
            />
            <SectionHeader
              title="Información General"
              icon="nature"
              isTablet={isTablet}
            />
            <View
              style={[
                expandedStyles.detailGrid,
                isTablet && expandedStyles.detailGridTablet,
              ]}>
              <DetailRow label="Familia" value={item.familia} isTablet={isTablet} />
              <DetailRow label="Especie" value={item.especie} isTablet={isTablet} />
              <DetailRow
                label="Nombre Común"
                value={item.nombreComun}
                isTablet={isTablet}
              />
              <DetailRow
                label="Estado Actual"
                value={item.estadoActual}
                isTablet={isTablet}
              />
              <DetailRow
                label="Estado Registro"
                value={item.estadoRegistro}
                isTablet={isTablet}
              />
              <DetailRow label="Colector" value={item.colector} isTablet={isTablet} />
              <DetailRow
                label="Comentarios"
                value={item.comentario}
                isTablet={isTablet}
              />
              <DetailRow
                label="Prioridad"
                value={item.prioridadAtencion}
                isTablet={isTablet}
              />
            </View>

            <View
              style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]}
            />
            <SectionHeader title="Mediciones" icon="straighten" isTablet={isTablet} />
            <View
              style={[
                expandedStyles.detailGrid,
                isTablet && expandedStyles.detailGridTablet,
              ]}>
              <DetailRow
                label="Altura Total"
                value={withUnit(item.alturaTotal, 'm')}
                isTablet={isTablet}
              />
              <DetailRow
                label="Altura Comercial"
                value={withUnit(item.alturaComercial, 'm')}
                isTablet={isTablet}
              />
              <DetailRow
                label="Circunferencia Fuste"
                value={withUnit(item.circunferencia, 'cm')}
                isTablet={isTablet}
              />
              <DetailRow
                label="Diámetro"
                value={withUnit(item.diametro, 'cm')}
                isTablet={isTablet}
              />
              <DetailRow
                label="Bifurcaciones raíz"
                value={item.bifurcaciones}
                isTablet={isTablet}
              />
              <DetailRow
                label="Inclinación Fuste"
                value={withUnit(item.inclArbol, 'grados')}
                isTablet={isTablet}
              />
              <DetailRow
                label="Compensación Inclinación"
                value={withUnit(item.compInclArbol, 'm')}
                isTablet={isTablet}
              />
              <DetailRow
                label="Copa N-S"
                value={withUnit(item.copaNS, 'm')}
                isTablet={isTablet}
              />
              <DetailRow
                label="Copa E-O"
                value={withUnit(item.copaEO, 'm')}
                isTablet={isTablet}
              />
              <DetailRow
                label="Follaje"
                value={withUnit(item.follaje, '%')}
                isTablet={isTablet}
              />
              <DetailRow label="Madurez" value={item.madurez} isTablet={isTablet} />
              <DetailRow label="Floración" value={item.floracion} isTablet={isTablet} />
              <DetailRow
                label="Fructificación"
                value={item.fructificacion}
                isTablet={isTablet}
              />
              <DetailRow label="Rectitud" value={item.rectitud} isTablet={isTablet} />
              <DetailRow
                label="Espacio Crecimiento"
                value={item.espacioCrec}
                isTablet={isTablet}
              />
            </View>

            <View
              style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]}
            />
            <SectionHeader
              title="Estado Fitosanitario"
              icon="health-and-safety"
              isTablet={isTablet}
            />
            <View
              style={[
                expandedStyles.detailGrid,
                isTablet && expandedStyles.detailGridTablet,
              ]}>
              <DetailRow label="Raíz" value={item.fitoRaiz} isTablet={isTablet} />
              <DetailRow label="Fuste" value={item.fitoFuste} isTablet={isTablet} />
              <DetailRow label="Corteza" value={item.fitoCorteza} isTablet={isTablet} />
              <DetailRow label="Ramas" value={item.fitoRamas} isTablet={isTablet} />
              <DetailRow label="Hojas" value={item.fitoHojas} isTablet={isTablet} />
              <DetailRow label="Copa" value={item.fitoCopa} isTablet={isTablet} />
              <DetailRow label="Cima" value={item.fitoCima} isTablet={isTablet} />
            </View>

            {(item.enfermedades || item.plagas || item.problemasFisicos) && (
              <>
                <View
                  style={[
                    expandedStyles.divider,
                    isTablet && expandedStyles.dividerTablet,
                  ]}
                />
                <SectionHeader
                  title="Enfermedades y Plagas"
                  icon="bug-report"
                  isTablet={isTablet}
                />
                <View
                  style={[
                    expandedStyles.detailGrid,
                    isTablet && expandedStyles.detailGridTablet,
                  ]}>
                  <DetailRow
                    label="Enfermedades"
                    value={item.enfermedades}
                    isTablet={isTablet}
                  />
                  <DetailRow
                    label="Ubicación Enfermedades"
                    value={item.ubicEnfermedades}
                    isTablet={isTablet}
                  />
                  <DetailRow label="Plagas" value={item.plagas} isTablet={isTablet} />
                  <DetailRow
                    label="Ubicación Plagas"
                    value={item.ubicPlagas}
                    isTablet={isTablet}
                  />
                  <DetailRow
                    label="Problemas Físicos"
                    value={item.problemasFisicos}
                    isTablet={isTablet}
                  />
                </View>
              </>
            )}

            <View
              style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]}
            />
            <SectionHeader
              title="Riesgos Potenciales"
              icon="warning"
              isTablet={isTablet}
            />
            <View
              style={[
                expandedStyles.detailGrid,
                isTablet && expandedStyles.detailGridTablet,
              ]}>
              <DetailRow
                label="Caída de ramas"
                value={item.riesgoCaida}
                isTablet={isTablet}
              />
              <DetailRow
                label="Afect. Construcciones"
                value={item.riesgoConstrucciones}
                isTablet={isTablet}
              />
              <DetailRow
                label="Interf. Circulación"
                value={item.riesgoCirculacion}
                isTablet={isTablet}
              />
              <DetailRow
                label="Interf. Redes Aéreas"
                value={item.riesgoRedesAereas}
                isTablet={isTablet}
              />
              <DetailRow
                label="Daño por Raíces"
                value={item.riesgoDanoRaices}
                isTablet={isTablet}
              />
              <DetailRow
                label="Otros Riesgos"
                value={item.riesgoOtros}
                isTablet={isTablet}
              />
            </View>

            <View
              style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]}
            />
            <SectionHeader
              title="Acciones Recomendadas"
              icon="build"
              isTablet={isTablet}
            />
            <View
              style={[
                expandedStyles.detailGrid,
                isTablet && expandedStyles.detailGridTablet,
              ]}>
              <DetailRow label="Acciones" value={item.acciones} isTablet={isTablet} />
            </View>

            <View
              style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]}
            />
            <SectionHeader title="Auditoría" icon="update" isTablet={isTablet} />
            <View
              style={[
                expandedStyles.detailGrid,
                isTablet && expandedStyles.detailGridTablet,
              ]}>
              <DetailRow
                label="Última modificación"
                value={safeDateLabel(item.fechaActualizacion, true)}
                isTablet={isTablet}
              />
              <DetailRow
                label="Sincronizaciones"
                value={item.totalSincronizaciones ?? 0}
                isTablet={isTablet}
              />
            </View>

            <View
              style={[
                expandedStyles.footerExpanded,
                isTablet && expandedStyles.footerExpandedTablet,
              ]}>
              <Text
                style={[
                  expandedStyles.dateText,
                  isTablet && expandedStyles.dateTextTablet,
                ]}>
                Registrado: {safeDateLabel(item.fechaRegistro, true)}
              </Text>
              <View
                style={[
                  expandedStyles.statusBadge,
                  isTablet && expandedStyles.statusBadgeTablet,
                ]}>
                <Text
                  style={[
                    expandedStyles.statusText,
                    isTablet && expandedStyles.statusTextTablet,
                  ]}>
                  {isSynced
                    ? 'SINCRONIZADO'
                    : isPendingPhotos
                      ? 'FOTOS PENDIENTES'
                      : 'PENDIENTE DE SINCRONIZACIÓN'}
                </Text>
              </View>
            </View>
          </View>
        )}

      </View>
    )
  },
)

// ---------------------------------------------------------------------------
// Main screen
// ---------------------------------------------------------------------------

const backgroundImage = require('@assets/backgrounds/screen_registers.png')

export default function MyRecordsScreen({ navigation, route, onToggleDrawer }: any) {
  const { isTablet } = useScreenDimensions()
  const insets = useSafeAreaInsets()

  const initialTab: TabKey =
    route?.params?.initialTab === 'draft' ||
    route?.params?.initialTab === 'pending' ||
    route?.params?.initialTab === 'disabled' ||
    route?.params?.initialTab === 'synced'
      ? route.params.initialTab
      : 'synced'

  const {
    records,
    serverTrees,
    totalServerCount,
    loading,
    activeTab,
    setActiveTab,
    dateFilter,
    setDateFilter,
    dateFilterInvalid,
    codeQuery,
    setCodeQuery,
    activeRecords,
    counts,
    confirmDelete,
    setConfirmDelete,
    confirmDeleteAction,
    errorAlert,
    setErrorAlert,
    manualSyncingId,
    isTreeReady,
    preparingTreeId,
    handlePrepareTreeDetail,
    handleDelete,
    handleEnable,
    handleSync,
    handleExport,
    handleMarkReviewed,
    loadRecords,
    autoSync,
    isSyncing,
    syncingId,
    toggleAutoSync,
  } = useMyRecords(initialTab)

  const [confirmAutoSync, setConfirmAutoSync] = useState(false)
  const [photoManagerItem, setPhotoManagerItem] = useState<any | null>(null)
  // Estado de fotos del gestor elevado al screen: evita Modales anidados y reinicia por item.
  const [managedPhotos, setManagedPhotos] = useState<string[]>([])
  // Índice de la principal en el gestor. null cuando no hay fotos (no fabricar principal fantasma).
  const [managedPrincipalIndex, setManagedPrincipalIndex] = useState<number | null>(null)
  const [photoEdit, setPhotoEdit] = useState<{ index: number; mode: 'pin' | 'crop' } | null>(null)
  const [photoViewer, setPhotoViewer] = useState<number | null>(null)
  const [isPreparingEdit, setIsPreparingEdit] = useState(false)
  const [deleteReason, setDeleteReason] = useState(DEFAULT_DISABLE_REASON)

  useEffect(() => {
    const uris = photoManagerItem?.photoUris || []
    setManagedPhotos(uris)
    // Inicializar desde la principal cargada del árbol (no asumir 0 si ya hay otra principal).
    setManagedPrincipalIndex(uris.length
      ? resolvePrincipalIndex(uris, photoManagerItem?.principalPhotoUri, photoManagerItem?.principalPhotoIndex ?? 0)
      : null)
    setPhotoEdit(null)
    setPhotoViewer(null)
  }, [photoManagerItem])

  useEffect(() => {
    setDeleteReason(DEFAULT_DISABLE_REASON)
  }, [confirmDelete])

  const replaceManagedPhoto = useCallback((uri: string) => {
    setPhotoEdit(prev => {
      if (!prev) return null
      setManagedPhotos(photos => photos.map((u, i) => (i === prev.index ? uri : u)))
      return null
    })
  }, [])
  const [codeSearchText, setCodeSearchText] = useState(codeQuery)
  const [isSearching, setIsSearching] = useState(false)

  // Apaga el spinner del botón Buscar cuando la lista filtrada ya se recalculó.
  React.useEffect(() => {
    if (isSearching) setIsSearching(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codeQuery, activeRecords])

  const handleToggleSync = (value: boolean) => {
    if (value) {
      setConfirmAutoSync(true)
    } else {
      toggleAutoSync(false)
    }
  }

  const confirmAutoSyncAction = () => {
    toggleAutoSync(true)
    setConfirmAutoSync(false)
  }

  const mapToForm = (item: any): RegisterTreeForm => ({
    familia: item.familia || '',
    especie: item.especie || '',
    nombreComun: item.nombreComun || '',
    sitio: item.sitio || '',
    sitioLabel: item.sitio || '',
    ejeVerde: item.ejeVerde || '',
    ejeVerdeId: item.ejeVerdeId,
    emplazamiento: item.emplazamiento || '',
    emplazamientoId: item.emplazamientoId,
    estadoActual: item.estadoActual || 'Vivo',
    // 3 estados: no colapsar 'En revisión' a 'No verificado' (perdía estado+observaciones al reeditar).
    estadoRegistro: enumToLabel(item.estadoRegistro),
    observacionesRevision: parseObservaciones(item.observacionesRevision),
    colector: item.colector || '',
    comentario: item.comentario || '',
    photoUris: item.photoUris || [],
    // @ts-ignore
    principalPhotoIndex: resolvePrincipalIndex(
      item.photoUris ?? [],
      item.principalPhotoUri,
      item.principalPhotoIndex ?? 0,
    ),
    referencia_ubicacion: item.referencia_ubicacion || '',
    prioridadAtencion: item.prioridadAtencion || '',
    codigoTemporal: item.codigoTemporal || '',
    codigoFinal: item.codigoFinal || '',
    googleCode: item.googleCode || '',
    googleCodeSuffix: item.googleCodeSuffix || '',
    codeMode: item.codeMode || 'PLUS_CODE',
    familiaId: undefined,
    especieId: item.idEspecie !== 0 ? item.idEspecie : undefined,
    nombreComunId: undefined,
    altitud: item.altitud || '',
    lat: item.lat || '',
    lng: item.lng || '',
    circunferencia: item.circunferencia || '',
    diametro: item.diametro || '',
    alturaTotal: item.alturaTotal || '',
    alturaComercial: item.alturaComercial || '',
    bifurcaciones: item.bifurcaciones || '1',
    inclArbol: item.inclArbol || '',
    compInclArbol: item.compInclArbol || '',
    copaNS: item.copaNS || '',
    copaEO: item.copaEO || '',
    follaje: item.follaje || '',
    madurez: item.madurez || '',
    floracion: item.floracion || '',
    fructificacion: item.fructificacion || '',
    rectitud: item.rectitud || '',
    espacioCrec: item.espacioCrec || '',
    fitosanitario: {
      raiz: item.fitoRaiz || '',
      fuste: item.fitoFuste || '',
      corteza: item.fitoCorteza || '',
      ramas: item.fitoRamas || '',
      hojas: item.fitoHojas || '',
      cima: item.fitoCima || '',
      copa: item.fitoCopa || '',
    },
    tipoEnfermedad: item.tipoEnfermedad || '',
    enfermedades: item.enfermedades || '',
    ubicEnfermedades: item.ubicEnfermedades || '',
    plagas: item.plagas || '',
    ubicPlagas: item.ubicPlagas || '',
    problemasFisicos: item.problemasFisicos || '',
    nivelRiesgoGeneral: item.nivelRiesgoGeneral || '',
    riesgos: {
      caida: item.riesgoCaida || '',
      construcciones: item.riesgoConstrucciones || '',
      circulacion: item.riesgoCirculacion || '',
      redesAereas: item.riesgoRedesAereas || '',
      danoRaices: item.riesgoDanoRaices || '',
      otros: item.riesgoOtros || '',
    },
    acciones: item.acciones || '',
  })

  const handleEditLocal = useCallback(
    async (item: any) => {
      const isSynced = item.syncStatus === 'synced'

      // Cards no-synced (pending/draft): fila tb_arbol_local con datos completos en local.
      // item.id ya es un idInterno válido → edición directa (camino seguro existente).
      if (!isSynced) {
        navigation.navigate('RegisterTree', {
          localTreeId: item.id,
          initialData: mapToForm(item),
          preserveCode: false,
          editSyncStatus: item.syncStatus,
        })
        return
      }

      // Cards synced: preferir la copia LOCAL completa cuando exista (offline, sin pérdida de
      // mediciones/fitosanitario/riesgos). Solo las cards PURAS de servidor (sin draft local)
      // se editan desde el detalle descargado, que además debe estar estructuralmente completo.
      // serverTreeId (remoteTreeId primero) es el id para adoptar/sincronizar y reusar la fila local.
      const serverTreeId = resolveServerTreeId(item)
      if (!serverTreeId) {
        setErrorAlert('El árbol no tiene identificador remoto; no se puede editar.')
        return
      }

      // Fuente local editable: la card local misma, o el draft local adjuntado en el dedupe.
      const localSource = item.recordSource === 'local' ? item : (item.localDraft ?? null)

      setIsPreparingEdit(true)
      try {
        let initialData: RegisterTreeForm
        if (localSource) {
          // Datos completos desde el draft local (lo que el usuario registró, sin round-trip).
          initialData = mapToForm(localSource)
        } else {
          // Card pura de servidor: requiere detalle descargado Y estructuralmente completo.
          // detailCacheId = misma clave con que la descarga escribió la cache (id_a primero).
          const detailCacheId = resolveDetailCacheId(item)
          const cache = detailCacheId ? await getTreeDetailCache(detailCacheId) : null
          if (!cache || !cache.detailComplete) {
            Alert.alert(
              'Datos no preparados',
              'Descarga primero los datos completos de este árbol para poder editarlo sin perder información.',
            )
            return
          }
          // /feature no garantiza códigos (googleCode/suffix/codeMode); se preservan los de la
          // card sobre el detalle cacheado para no romper el flujo preserveCode.
          const cardForm = mapToForm(item)
          initialData = {
            ...cache.detalleForm,
            codigoTemporal: cardForm.codigoTemporal,
            codigoFinal: cardForm.codigoFinal,
            googleCode: cardForm.googleCode,
            googleCodeSuffix: cardForm.googleCodeSuffix,
            codeMode: cardForm.codeMode,
          }
        }

        const codePayload = {
          codigoTemporal: initialData.codigoTemporal,
          codigoFinal: initialData.codigoFinal,
          codigo: initialData.codigoFinal || initialData.codigoTemporal,
          googleCode: initialData.googleCode,
          googleCodeSuffix: initialData.googleCodeSuffix,
          codeMode: initialData.codeMode,
        }
        const localTreeId = await adoptRemoteTreeForEdit(
          serverTreeId,
          initialData,
          codePayload
          // @ts-ignore
        )
        navigation.navigate('RegisterTree', {
          localTreeId,
          initialData,
          preserveCode: true,
          editSyncStatus: item.syncStatus,
        })
      } catch (error) {
        console.error('[MyRecords] No se pudo abrir el editor del árbol synced:', error)
        Alert.alert(
          'No se pudo editar',
          'No se pudo preparar la edición del árbol. Intenta nuevamente.',
        )
      } finally {
        setIsPreparingEdit(false)
      }
    },
    [navigation, setErrorAlert],
  )

  const handleManagePhotos = useCallback((item: any) => {
    setPhotoManagerItem(item)
  }, [])

  const handleCodeSearch = useCallback(() => {
    const normalizedQuery = codeSearchText.trim()
    if (!normalizedQuery || normalizedQuery === codeQuery) return
    setIsSearching(true)
    setCodeSearchText(normalizedQuery)
    // Diferir el filtro pesado: deja pintar el spinner antes de bloquear el hilo JS
    // recalculando la lista filtrada (listas grandes).
    requestAnimationFrame(() => setCodeQuery(normalizedQuery))
  }, [codeSearchText, codeQuery, setCodeQuery])

  const handleClearCodeSearch = useCallback(() => {
    setCodeSearchText('')
    setCodeQuery('')
  }, [setCodeQuery])

  const renderHeader = () => {
    const hasAny = serverTrees.length + counts.pending + counts.draft > 0
    // codigoAnterior only exists on local records (pending/draft trees)
    const codeChangedRecords = records.filter(r => !!r.codigoAnterior)

    return (
      <View>
        {hasAny && (
          <StatsHeader
            registeredCount={counts.synced}
            pendingCount={counts.pending}
            serverCount={totalServerCount}
            isTablet={isTablet}
            autoSync={autoSync}
            onToggleSync={handleToggleSync}
            showAutoSync={activeTab === 'pending'}
          />
        )}
        <TabBar
          activeTab={activeTab}
          counts={counts}
          onSelect={setActiveTab}
          isTablet={isTablet}
        />
        {activeTab === 'synced' && (
          <>
            <CodeSearchRow
              value={codeSearchText}
              onChangeText={setCodeSearchText}
              onSearch={handleCodeSearch}
              onClear={handleClearCodeSearch}
              isTablet={isTablet}
              hasActiveQuery={codeQuery.trim() !== ''}
              isSearching={isSearching}
            />
          </>
        )}
        {codeChangedRecords.length > 0 && (
          <CodeChangedSection
            records={codeChangedRecords}
            isTablet={isTablet}
            onMarkReviewed={handleMarkReviewed}
          />
        )}
      </View>
    )
  }

  return (
    <>
      <ImageBackground
        source={backgroundImage}
        style={styles.container}
        resizeMode="cover">
        <HeaderBar
          onMenu={onToggleDrawer}
          onBack={() => navigation.goBack()}
          title="Mis Registros"
        />

        <View style={styles.contentContainer}>
          <FlatList
            data={activeRecords}
            keyExtractor={item => String(item.id)}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <RecordItem
                item={item}
                onDelete={handleDelete}
                onEnable={handleEnable}
                onSync={handleSync}
                onExport={handleExport}
                onEdit={handleEditLocal}
                onManagePhotos={handleManagePhotos}
                onPrepare={handlePrepareTreeDetail}
                isSyncing={syncingId === item.id || manualSyncingId === item.id}
                isReady={isTreeReady(item)}
                isPreparing={preparingTreeId != null && preparingTreeId === resolveDetailCacheId(item)}
              />
            )}
            ListHeaderComponent={renderHeader()}
            contentContainerStyle={[
              styles.listContent,
              isTablet && styles.listContentTablet,
              activeRecords.length === 0 && { flex: 1 },
              { paddingBottom: Math.max(insets.bottom, 24) + 80 },
            ]}
            ListEmptyComponent={
              <EmptyState
                tab={activeTab}
                onCreateNew={() =>
                  navigation.navigate('RegisterTree', {
                    formSessionKey: String(Date.now()),
                    localTreeId: undefined,
                    initialData: undefined,
                  })
                }
                isTablet={isTablet}
                appliedCodeQuery={activeTab === 'synced' ? codeQuery : ''}
                isFiltered={
                  activeTab === 'synced' && codeQuery.trim() !== ''
                }
              />
            }
            refreshControl={
              <RefreshControl
                refreshing={loading}
                onRefresh={loadRecords}
                tintColor={colors.primary.dark}
                colors={[colors.primary.dark]}
              />
            }
          />
        </View>
      </ImageBackground>

      {confirmDelete && (() => {
        const di = (confirmDelete as any).item || confirmDelete
        const isServerDelete = di?.recordSource === 'server' || (di?.syncStatus === 'synced' && di?.remoteTreeId)
        const isDeleteReasonEmpty = deleteReason.trim().length === 0
        // Descarte de un registro local que el backend no pudo recibir: avisar fuerte si aún no se
        // exportó (se perdería el dato) o confirmar que es reconstruible si ya se exportó.
        const isLocalNeedsAttention = !isServerDelete && di?.syncHealth === 'needs_attention'
        const localDeleteMessage = isLocalNeedsAttention && !di?.exported
          ? 'Este registro NO se pudo enviar y aún no lo has exportado. Si lo descartas, perderás sus datos de forma permanente. Te recomendamos "Exportar JSON" antes de continuar.'
          : isLocalNeedsAttention && di?.exported
            ? 'Ya exportaste este registro. Al descartarlo se eliminará solo del dispositivo; podrás reconstruirlo desde el archivo JSON exportado.'
            : '¿Estás seguro de que deseas eliminar este árbol de tu base de datos local?'
        return (
          // @ts-ignore
          <ConfirmationAlert
            visible={!!confirmDelete}
            title={isServerDelete ? 'Deshabilitar árbol' : isLocalNeedsAttention ? 'Descartar registro' : 'Eliminar registro'}
            message={isServerDelete
              ? '¿Deseas deshabilitar este árbol? Es un eliminado lógico: pasará a "Deshabilitados" y podrás rehabilitarlo. No se borra físicamente.'
              : localDeleteMessage}
            onCancel={() => setConfirmDelete(null)}
            onConfirm={() => confirmDeleteAction(isServerDelete ? deleteReason : undefined)}
            cancelText="Cancelar"
            confirmText={isServerDelete ? 'Deshabilitar' : 'Eliminar'}
            confirmDisabled={isServerDelete && isDeleteReasonEmpty}
            variant="error"
          >
            {isServerDelete && (
              <View style={{ marginTop: 10 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: '#333', marginBottom: 4 }}>Motivo de eliminación</Text>
                <TextInput
                  style={{ borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 8, minHeight: 60, textAlignVertical: 'top' }}
                  value={deleteReason}
                  onChangeText={setDeleteReason}
                  placeholder={DEFAULT_DISABLE_REASON}
                  placeholderTextColor={colors.text.medium}
                  multiline
                  numberOfLines={4}
                  maxLength={300}
                  autoCapitalize="sentences"
                  autoCorrect
                  returnKeyType="done"
                  underlineColorAndroid="transparent"
                />
                {isDeleteReasonEmpty && (
                  <Text style={{ fontSize: 11, color: '#e74c3c', marginTop: 4 }}>
                    El motivo es obligatorio.
                  </Text>
                )}
              </View>
            )}
          </ConfirmationAlert>
        )
      })()}
      {errorAlert && (
        <ErrorAlert
          visible={!!errorAlert}
          title="Error"
          message={errorAlert}
          onClose={() => setErrorAlert(null)}
        />
      )}
      {confirmAutoSync && (
        <ConfirmationAlert
          visible={confirmAutoSync}
          title="Sincronización Automática"
          message="Al activar esta función, los registros se enviarán automáticamente cuando haya conexión WiFi. ¿Deseas continuar?"
          onCancel={() => setConfirmAutoSync(false)}
          onConfirm={confirmAutoSyncAction}
          cancelText="Cancelar"
          confirmText="Activar"
          variant="warning"
        />
      )}
      {photoManagerItem && (
        <>
          <PhotoManagerModal
            item={photoManagerItem}
            visible={!photoEdit && photoViewer === null}
            photos={managedPhotos}
            onPhotosChange={setManagedPhotos}
            principalIndex={managedPrincipalIndex}
            onPrincipalChange={setManagedPrincipalIndex}
            onRequestEdit={(index, mode) => setPhotoEdit({ index, mode })}
            onRequestView={index => setPhotoViewer(index)}
            onClose={() => setPhotoManagerItem(null)}
            onSaved={() => {
              setPhotoManagerItem(null)
              loadRecords()
            }}
            onError={msg => setErrorAlert(msg)}
          />
          {/* Los editores/visor usan Reanimated (worklets). Se montan SOLO cuando se usan: montarlos
              siempre (visible=false) hacía correr sus mappers durante el picker externo (pausa/reanuda
              Activity) y disparaba el crash de worklets al re-adjuntar/soltar listeners. */}
          {photoEdit?.mode === 'pin' && (
            <PhotoMarkerEditorModal
              visible
              sourceUri={managedPhotos[photoEdit.index] ?? null}
              onSaveMarked={replaceManagedPhoto}
              onCancel={() => setPhotoEdit(null)}
              onError={(msg: string) => setErrorAlert(msg)}
            />
          )}
          {photoEdit?.mode === 'crop' && (
            <CropEditorModal
              visible
              sourceUri={managedPhotos[photoEdit.index] ?? null}
              onSave={replaceManagedPhoto}
              onCancel={() => setPhotoEdit(null)}
              onError={(msg: string) => setErrorAlert(msg)}
            />
          )}
          {photoViewer !== null && (
            <PhotoViewerModal
              visible
              uris={managedPhotos}
              index={photoViewer ?? 0}
              onClose={() => setPhotoViewer(null)}
            />
          )}
        </>
      )}
      {isPreparingEdit && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.35)',
            justifyContent: 'center',
            alignItems: 'center',
          }}>
          <ActivityIndicator size="large" color="#fff" />
          <Text style={{ marginTop: spacing.md, color: '#fff', fontWeight: '600' }}>
            Cargando datos del árbol...
          </Text>
        </View>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// PhotoManagerModal
// ---------------------------------------------------------------------------

interface PhotoManagerModalProps {
  item: any
  visible: boolean
  photos: string[]
  onPhotosChange: (photos: string[]) => void
  principalIndex: number | null
  onPrincipalChange: (index: number | null) => void
  onRequestEdit: (index: number, mode: 'pin' | 'crop') => void
  onRequestView: (index: number) => void
  onClose: () => void
  onSaved: () => void
  onError: (msg: string) => void
}

function PhotoManagerModal({
  item,
  visible,
  photos,
  onPhotosChange,
  principalIndex,
  onPrincipalChange,
  onRequestEdit,
  onRequestView,
  onClose,
  onSaved,
  onError,
}: PhotoManagerModalProps) {
  const { isTablet } = useScreenDimensions()
  const [isSaving, setIsSaving] = useState(false)
  const [menuIndex, setMenuIndex] = useState<number | null>(null)
  const isSynced = item.syncStatus === 'synced'
  // Índice de la principal a pintar (default 0 cuando hay fotos).
  const effectivePrincipal = principalIndex ?? 0

  // Dedupe al agregar: el array debe ser único para que el índice principal sea estable.
  const addUris = (newUris: string[]) => {
    const merged = Array.from(new Set([...photos, ...newUris])).slice(0, 6)
    onPhotosChange(merged)
    if (principalIndex === null && merged.length > 0) onPrincipalChange(0)
  }

  const pickFromGallery = async () => {
    // Selección múltiple blindada + resize/recompresión (OOM) vía servicio compartido.
    const availableSlots = Math.max(1, 6 - photos.length)
    const result = await pickPhotosFromGallery(availableSlots)
    if (result.status === 'ok') {
      addUris(result.uris)
      return
    }
    if (result.status === 'canceled') return
    onError(result.message ?? 'No se pudieron cargar las fotos.')
  }

  const pickFromCamera = async () => {
    // Captura blindada + resize/recompresión (OOM) vía servicio compartido.
    const result = await capturePhotoFromCamera()
    if (result.status === 'ok') {
      addUris(result.uris)
      return
    }
    if (result.status === 'canceled') return
    onError(result.message ?? 'No se pudo tomar la foto.')
  }

  const handleMenuAction = (mode: 'crop' | 'pin' | 'delete' | 'principal') => {
    if (menuIndex === null) return
    const index = menuIndex
    const uri = photos[index]
    setMenuIndex(null)
    if (!uri) return // el array cambió mientras el menú estaba abierto
    if (mode === 'delete') {
      const nextPhotos = photos.filter((_, i) => i !== index)
      onPhotosChange(nextPhotos)
      // Ajustar la principal: anterior → -1; era la principal → 0; vacío → null.
      const current = principalIndex ?? 0
      let next: number | null = current
      if (index < current) next = current - 1
      else if (index === current) next = 0
      next = nextPhotos.length === 0 ? null : Math.min(Math.max(next, 0), nextPhotos.length - 1)
      onPrincipalChange(next)
    } else if (mode === 'principal') {
      onPrincipalChange(index)
    } else {
      onRequestEdit(index, mode)
    }
  }

  const handleSave = async () => {
    setIsSaving(true)
    try {
      const localTreeId = item.recordSource === 'server' ? item.localDraft?.id : item.id
      if (typeof localTreeId !== 'number') {
        onError('No se encontró la copia local para guardar las fotos de este árbol.')
        return
      }
      await updateLocalTreePhotos(localTreeId, photos, principalIndex ?? 0)
      onSaved()
    } catch {
      onError('No se pudieron guardar los cambios en las fotos.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.5)',
          justifyContent: 'flex-end',
        }}>
        <View
          style={{
            backgroundColor: '#fff',
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            maxHeight: '85%',
          }}>
          {/* Header */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              padding: spacing.md,
              borderBottomWidth: 1,
              borderBottomColor: '#eee',
            }}>
            <MaterialIcons
              name="photo-library"
              size={isTablet ? 24 : 20}
              color={colors.primary.dark}
            />
            <Text
              style={{
                flex: 1,
                marginLeft: spacing.sm,
                fontWeight: '700',
                fontSize: isTablet ? 18 : 15,
                color: colors.text.dark,
              }}>
              Gestionar Fotos
            </Text>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <MaterialIcons
                name="close"
                size={isTablet ? 26 : 22}
                color={colors.text.medium}
              />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: spacing.md }}>
            {isSynced && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: 6,
                  backgroundColor: '#fff8e1',
                  borderRadius: 8,
                  padding: spacing.sm,
                  marginBottom: spacing.md,
                }}>
                <MaterialIcons
                  name="info-outline"
                  size={16}
                  color="#f59e0b"
                  style={{ marginTop: 1 }}
                />
                <Text style={{ flex: 1, fontSize: isTablet ? 13 : 11, color: '#92400e' }}>
                  Las fotos eliminadas se quitarán también del servidor al sincronizar.
                </Text>
              </View>
            )}

            {photos.length === 0 ? (
              <View style={{ alignItems: 'center', paddingVertical: spacing.lg }}>
                <MaterialIcons
                  name="photo-library"
                  size={48}
                  color={colors.text.medium}
                />
                <Text
                  style={{
                    marginTop: spacing.sm,
                    color: colors.text.medium,
                    fontSize: isTablet ? 15 : 13,
                  }}>
                  Sin fotos
                </Text>
              </View>
            ) : (
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginBottom: spacing.md,
                }}>
                {photos.map((uri, index) => {
                  const isPrincipal = index === effectivePrincipal
                  return (
                  <View
                    key={`${uri}-${index}`}
                    style={{ width: isTablet ? 120 : 90, height: isTablet ? 120 : 90 }}>
                    <TouchableOpacity activeOpacity={0.85} onPress={() => onRequestView(index)}>
                      <Image
                        source={{ uri }}
                        style={{
                          width: '100%',
                          height: '100%',
                          borderRadius: 8,
                          borderWidth: isPrincipal ? 2 : 0,
                          borderColor: isPrincipal ? '#FFC107' : 'transparent',
                        }}
                      />
                    </TouchableOpacity>
                    {/* Badge estrella con nº: clara = principal, oscura = no principal */}
                    <View style={{
                      position: 'absolute',
                      bottom: 2,
                      left: 2,
                      width: 24,
                      height: 24,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                      <MaterialCommunityIcons
                        name="star"
                        size={24}
                        color={isPrincipal ? '#FFC107' : 'rgba(30,59,79,0.88)'}
                      />
                      <Text style={{
                        position: 'absolute',
                        color: isPrincipal ? colors.primary.dark : '#fff',
                        fontWeight: '800',
                        fontSize: 9,
                      }}>{index + 1}</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => setMenuIndex(index)}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      style={{
                        position: 'absolute',
                        top: 4,
                        right: 4,
                        backgroundColor: 'rgba(30,59,79,0.85)',
                        borderRadius: 12,
                        padding: 2,
                      }}>
                      <MaterialIcons name="more-vert" size={16} color="#fff" />
                    </TouchableOpacity>
                  </View>
                  )
                })}
              </View>
            )}

            <Text
              style={{
                fontSize: isTablet ? 13 : 11,
                color: colors.text.medium,
                marginBottom: spacing.sm,
              }}>
              {photos.length}/6 fotos
            </Text>

            {photos.length < 6 && (
              <View
                style={{
                  flexDirection: 'row',
                  gap: spacing.sm,
                  marginBottom: spacing.md,
                }}>
                <TouchableOpacity
                  onPress={pickFromCamera}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    borderWidth: 1.5,
                    borderColor: colors.primary.dark,
                    borderRadius: 8,
                    paddingVertical: spacing.sm,
                  }}>
                  <MaterialIcons
                    name="camera-alt"
                    size={isTablet ? 20 : 18}
                    color={colors.primary.dark}
                  />
                  <Text
                    style={{
                      fontSize: isTablet ? 14 : 12,
                      fontWeight: '600',
                      color: colors.primary.dark,
                    }}>
                    Cámara
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={pickFromGallery}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    borderWidth: 1.5,
                    borderColor: colors.primary.dark,
                    borderRadius: 8,
                    paddingVertical: spacing.sm,
                  }}>
                  <MaterialIcons
                    name="photo"
                    size={isTablet ? 20 : 18}
                    color={colors.primary.dark}
                  />
                  <Text
                    style={{
                      fontSize: isTablet ? 14 : 12,
                      fontWeight: '600',
                      color: colors.primary.dark,
                    }}>
                    Galería
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity
              onPress={handleSave}
              disabled={isSaving}
              style={{
                backgroundColor: colors.primary.dark,
                borderRadius: 10,
                paddingVertical: spacing.md,
                alignItems: 'center',
                opacity: isSaving ? 0.6 : 1,
              }}>
              {isSaving ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text
                  style={{
                    color: '#fff',
                    fontWeight: '700',
                    fontSize: isTablet ? 16 : 14,
                  }}>
                  Guardar cambios
                </Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>

        <PhotoActionsSheet
          visible={menuIndex !== null}
          onCrop={() => handleMenuAction('crop')}
          onPin={() => handleMenuAction('pin')}
          onDelete={() => handleMenuAction('delete')}
          onSetPrincipal={() => handleMenuAction('principal')}
          isPrincipal={menuIndex !== null && menuIndex === effectivePrincipal}
          onClose={() => setMenuIndex(null)}
        />
      </View>
    </Modal>
  )
}
