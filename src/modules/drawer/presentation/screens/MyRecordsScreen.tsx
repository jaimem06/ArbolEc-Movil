import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, RefreshControl, LayoutAnimation, Platform, UIManager, ImageBackground, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PhotoCarousel from '@components/PhotoCarousel/PhotoCarousel';
import CustomToggle from '@components/CustomToggle';
import { ErrorAlert, ConfirmationAlert } from '@components/Alerts';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing } from '@styles/theme';
import { getLocalTrees, deleteLocalTree, syncLocalTree, markCodeChangeReviewed } from './RegisterTree/data/localTreeService';
import { RegisterTreeForm } from './RegisterTree/types';
import { useScreenDimensions } from '../hooks/useScreenDimensions';
import HeaderBar from './RegisterTree/components/HeaderBar';
import { styles, cardStyles, expandedStyles, emptyStateStyles, headerStyles } from './MyRecordsScreen.styles';
import { useSyncContext } from '../../../../services/SyncProvider';



interface DetailRowProps {
  label: string;
  value: string | number | null | undefined;
  isTablet: boolean;
}

const getDynamicItemWidth = (contentLength: number, isTablet?: boolean) => {
  if (contentLength > 56) return '100%';
  if (contentLength > 30) return isTablet ? '48%' : '100%';
  return isTablet ? '31.8%' : '48.5%';
};

const DetailRow = ({ label, value, isTablet }: DetailRowProps) => {
  const safeValue = value !== null && value !== undefined && String(value).trim() !== ''
    ? String(value)
    : '—';
  const contentLength = `${label}${safeValue}`.length;
  const dynamicWidth = getDynamicItemWidth(contentLength, isTablet);
  const isLongContent = contentLength > 56;

  return (
    <View style={[expandedStyles.detailRow, { width: dynamicWidth }, isTablet && expandedStyles.detailRowTablet]}>
      <Text style={[expandedStyles.detailLabel, isTablet && expandedStyles.detailLabelTablet]} numberOfLines={1}>{label}</Text>
      <Text style={[expandedStyles.detailValue, isTablet && expandedStyles.detailValueTablet]} numberOfLines={isLongContent ? undefined : 2}>{safeValue}</Text>
    </View>
  );
};

interface SectionHeaderProps {
  title: string;
  icon: any;
  isTablet: boolean;
}

const SectionHeader = ({ title, icon, isTablet }: SectionHeaderProps) => (
  <View style={[expandedStyles.sectionHeader, isTablet && expandedStyles.sectionHeaderTablet]}>
    <MaterialIcons name={icon} size={isTablet ? 18 : 14} color={colors.primary.dark} />
    <Text style={[expandedStyles.sectionTitle, isTablet && expandedStyles.sectionTitleTablet]}>{title}</Text>
  </View>
);

interface StatsHeaderProps {
  totalCount: number;
  pendingCount: number;
  syncedCount: number;
  isTablet: boolean;
  autoSync: boolean;
  onToggleSync: (value: boolean) => void;
}

const StatsHeader = ({ totalCount, pendingCount, syncedCount, isTablet, autoSync, onToggleSync }: StatsHeaderProps) => (
  <View style={[headerStyles.statsContainer, isTablet && headerStyles.statsContainerTablet]}>
    <View style={headerStyles.syncRow}>
      <Text style={[headerStyles.syncLabel, isTablet && headerStyles.syncLabelTablet]}>
        Sincronización Automática:
      </Text>
      <CustomToggle value={autoSync} onValueChange={onToggleSync} />
    </View>

    <View style={headerStyles.statsRow}>
      <View style={headerStyles.statItem}>
        <Text style={[headerStyles.statValue, isTablet && headerStyles.statValueTablet]}>{totalCount}</Text>
        <Text style={[headerStyles.statLabel, isTablet && headerStyles.statLabelTablet]}>Locales</Text>
      </View>
      <View style={headerStyles.statDivider} />
      <View style={headerStyles.statItem}>
        <Text style={[headerStyles.statValue, isTablet && headerStyles.statValueTablet, { color: colors.status.warning }]}>
          {pendingCount}
        </Text>
        <Text style={[headerStyles.statLabel, isTablet && headerStyles.statLabelTablet]}>Pendientes</Text>
      </View>
      <View style={headerStyles.statDivider} />
      <View style={headerStyles.statItem}>
        <Text style={[headerStyles.statValue, isTablet && headerStyles.statValueTablet, { color: colors.status.success }]}>
          {syncedCount}
        </Text>
        <Text style={[headerStyles.statLabel, isTablet && headerStyles.statLabelTablet]}>Sincronizados</Text>
      </View>
    </View>
  </View>
);

interface CodeChangedSectionProps {
  records: any[];
  isTablet: boolean;
  onMarkReviewed: (id: number) => void;
}

const CodeChangedSection = ({ records, isTablet, onMarkReviewed }: CodeChangedSectionProps) => {
  const [expanded, setExpanded] = useState(true);
  if (records.length === 0) return null;

  return (
    <View style={{ marginHorizontal: spacing.md, marginTop: spacing.md, borderRadius: 10, overflow: 'hidden', borderWidth: 1.5, borderColor: '#e67e22', backgroundColor: '#fff8f0' }}>
      <TouchableOpacity
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setExpanded(v => !v);
        }}
        activeOpacity={0.8}
        style={{ flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.sm }}
      >
        <MaterialIcons name="sync-problem" size={isTablet ? 22 : 18} color="#e67e22" />
        <Text style={{ flex: 1, fontWeight: '700', fontSize: isTablet ? 16 : 13, color: '#c0392b' }}>
          Códigos actualizados ({records.length})
        </Text>
        <MaterialIcons name={expanded ? 'expand-less' : 'expand-more'} size={isTablet ? 22 : 18} color="#e67e22" />
      </TouchableOpacity>
      {expanded && records.map(item => (
        <View key={item.id} style={{ borderTopWidth: 1, borderTopColor: '#fde8d8', paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
          <Text style={{ fontSize: isTablet ? 13 : 11, color: colors.text.medium, marginBottom: 2 }}>
            {item.especie || 'Árbol'} — {item.sitio || ''}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={{ fontWeight: '600', fontSize: isTablet ? 14 : 12, color: colors.text.dark }}>
              {item.codigoAnterior}
            </Text>
            <MaterialIcons name="arrow-forward" size={isTablet ? 16 : 12} color={colors.text.medium} />
            <Text style={{ fontWeight: '700', fontSize: isTablet ? 14 : 12, color: '#27ae60' }}>
              {item.codigoFinal || item.codigoTemporal || '—'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => onMarkReviewed(item.id)}
            activeOpacity={0.8}
            style={{ marginTop: spacing.xs, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: '#e67e22', borderRadius: 6, paddingHorizontal: spacing.sm, paddingVertical: 3 }}
          >
            <MaterialIcons name="check" size={14} color="#e67e22" />
            <Text style={{ fontSize: isTablet ? 13 : 11, color: '#e67e22', fontWeight: '600' }}>Marcar como revisado</Text>
          </TouchableOpacity>
        </View>
      ))}
    </View>
  );
};

const EmptyState = ({ onCreateNew, isTablet }: { onCreateNew: () => void; isTablet: boolean }) => (
  <View style={[emptyStateStyles.container, isTablet && emptyStateStyles.containerTablet]}>
    <View style={[emptyStateStyles.mainCard, isTablet && emptyStateStyles.mainCardTablet]}>
      <View style={[emptyStateStyles.illustrationContainer, isTablet && emptyStateStyles.illustrationContainerTablet]}>
        <View style={[emptyStateStyles.illustrationInner, isTablet && emptyStateStyles.illustrationInnerTablet]}>
          <MaterialIcons name="forest" size={isTablet ? 64 : 48} color={colors.primary.dark} />
        </View>
      </View>

      <Text style={[emptyStateStyles.title, isTablet && emptyStateStyles.titleTablet]}>
        Sin Registros Locales
      </Text>
      <Text style={[emptyStateStyles.subtitle, isTablet && emptyStateStyles.subtitleTablet]}>
        Aún no has guardado ningún árbol en tu dispositivo. Los Registros Locales te permiten trabajar sin conexión.
      </Text>

      <View style={[emptyStateStyles.featuresCard, isTablet && emptyStateStyles.featuresCardTablet]}>
        <Text style={[emptyStateStyles.featuresTitle, isTablet && emptyStateStyles.featuresTitleTablet]}>
          Beneficios de los Registros Locales:
        </Text>

        <View style={[emptyStateStyles.featureItem, isTablet && emptyStateStyles.featureItemTablet]}>
          <View style={[emptyStateStyles.featureIconContainer, isTablet && emptyStateStyles.featureIconContainerTablet]}>
            <MaterialIcons name="wifi-off" size={isTablet ? 24 : 18} color={colors.primary.green} />
          </View>
          <View style={emptyStateStyles.featureTextContainer}>
            <Text style={[emptyStateStyles.featureTitle, isTablet && emptyStateStyles.featureTitleTablet]}>
              Trabaja sin conexión
            </Text>
            <Text style={[emptyStateStyles.featureDescription, isTablet && emptyStateStyles.featureDescriptionTablet]}>
              Registra árboles incluso sin internet
            </Text>
          </View>
        </View>

        <View style={[emptyStateStyles.featureItem, isTablet && emptyStateStyles.featureItemTablet]}>
          <View style={[emptyStateStyles.featureIconContainer, isTablet && emptyStateStyles.featureIconContainerTablet]}>
            <MaterialIcons name="save" size={isTablet ? 24 : 18} color={colors.primary.green} />
          </View>
          <View style={emptyStateStyles.featureTextContainer}>
            <Text style={[emptyStateStyles.featureTitle, isTablet && emptyStateStyles.featureTitleTablet]}>
              Guarda borradores
            </Text>
            <Text style={[emptyStateStyles.featureDescription, isTablet && emptyStateStyles.featureDescriptionTablet]}>
              Completa tus registros cuando tengas tiempo
            </Text>
          </View>
        </View>

        <View style={[emptyStateStyles.featureItem, isTablet && emptyStateStyles.featureItemTablet, { marginBottom: 0 }]}>
          <View style={[emptyStateStyles.featureIconContainer, isTablet && emptyStateStyles.featureIconContainerTablet]}>
            <MaterialIcons name="sync" size={isTablet ? 24 : 18} color={colors.primary.green} />
          </View>
          <View style={emptyStateStyles.featureTextContainer}>
            <Text style={[emptyStateStyles.featureTitle, isTablet && emptyStateStyles.featureTitleTablet]}>
              Sincroniza después
            </Text>
            <Text style={[emptyStateStyles.featureDescription, isTablet && emptyStateStyles.featureDescriptionTablet]}>
              Envía tus datos cuando tengas conexión
            </Text>
          </View>
        </View>
      </View>

      <TouchableOpacity
        style={[emptyStateStyles.createButton, isTablet && emptyStateStyles.createButtonTablet]}
        onPress={onCreateNew}
        activeOpacity={0.8}
      >
        <MaterialIcons name="add-circle-outline" size={isTablet ? 28 : 20} color={colors.primary.green} />
        <Text style={[emptyStateStyles.createButtonText, isTablet && emptyStateStyles.createButtonTextTablet]}>
          Registrar Nuevo Árbol
        </Text>
      </TouchableOpacity>

      <View style={[emptyStateStyles.tipContainer, isTablet && emptyStateStyles.tipContainerTablet]}>
        <MaterialIcons name="lightbulb-outline" size={isTablet ? 18 : 14} color={colors.primary.green} />
        <Text style={[emptyStateStyles.tipText, isTablet && emptyStateStyles.tipTextTablet]}>
          Tip: Guarda como borrador para completar después
        </Text>
      </View>
    </View>
  </View>
);

const RecordItem = React.memo(({ item, onDelete, onSync, onEdit, isSyncing }: { item: any; onDelete: (id: number) => void; onSync: (id: number) => void; onEdit: (item: any) => void; isSyncing: boolean }) => {
  const [expanded, setExpanded] = useState(false);
  const { isTablet } = useScreenDimensions();

  const withUnit = (raw: any, unit: string) => {
    if (raw === null || raw === undefined || String(raw).trim() === '') return undefined;
    return `${raw} ${unit}`;
  };

  const isPendingPhotos = item.syncStatus === 'pending_photos';
  const isPendingDraft = item.syncStatus === 'pending_draft';
  const isSynced = item.syncStatus === 'synced' || item.sincronizado;
  const badgeStyle = isSynced
    ? cardStyles.badgeSincronizado
    : isPendingPhotos
      ? cardStyles.badgeFotosPendientes
      : cardStyles.badgePendiente;
  const badgeTextStyle = isSynced
    ? cardStyles.badgeSincronizadoText
    : isPendingPhotos
      ? cardStyles.badgeFotosPendientesText
      : cardStyles.badgePendienteText;
  const badgeIcon = isSynced ? 'check-circle' : isPendingPhotos ? 'add-photo-alternate' : isPendingDraft ? 'edit-note' : 'schedule';
  const badgeColor = isSynced
    ? colors.status.successDark
    : isPendingPhotos
      ? colors.status.infoDark
      : colors.status.warningDark;
  const badgeLabel = isSynced ? 'Sincronizado' : isPendingPhotos ? 'Fotos pendientes' : isPendingDraft ? 'Borrador' : 'Pendiente';
  const displayTreeCode = item.codigoFinal || item.codigoTemporal || item.acronimo || '—';
  const treeCodeLabel = item.codigoFinal ? 'CÓDIGO FINAL' : 'CÓDIGO TEMPORAL';

  const toggleExpand = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded(!expanded);
  };

  return (
    <View style={[cardStyles.card, isTablet && cardStyles.cardTablet]}>
      {/* IMAGE AREA */}
      <View style={[cardStyles.cardImageContainer, isTablet && cardStyles.cardImageContainerTablet]}>
        {item.photoUris?.length > 0 ? (
          <PhotoCarousel uris={item.photoUris} previewHeight={isTablet ? 240 : 170} />
        ) : (
          <View style={[cardStyles.cardImage, { justifyContent: 'center', alignItems: 'center' }]}>
            <MaterialIcons name="local-florist" size={56} color="rgba(0,0,0,0.1)" />
          </View>
        )}

        <View pointerEvents="none" style={[cardStyles.badgeContainer, badgeStyle]}>
          <MaterialIcons name={badgeIcon} size={12} color={badgeColor} />
          <Text style={badgeTextStyle}>
            {badgeLabel}
          </Text>
        </View>
      </View>

      <View style={cardStyles.cardHeader}>
        {/* CONTENT AREA */}
        <View style={[cardStyles.contentContainer, isTablet && cardStyles.contentContainerTablet]}>
          <TouchableOpacity activeOpacity={0.7} onPress={toggleExpand} style={{ paddingBottom: spacing.sm }}>
            <Text style={[cardStyles.eyebrowText, isTablet && cardStyles.eyebrowTextTablet]} numberOfLines={1}>
              {item.nombreComun || 'DESCONOCIDO'}
            </Text>
            <Text style={[cardStyles.mainTitleText, isTablet && cardStyles.mainTitleTextTablet]} numberOfLines={1}>
              {item.especie || 'Especie desconocida'}
            </Text>

            <View style={[cardStyles.minimalDivider, isTablet && cardStyles.minimalDividerTablet]} />

            <View style={cardStyles.infoRow}>
              <View style={[cardStyles.infoColumn, cardStyles.infoColumnCode, isTablet && cardStyles.infoColumnTablet]}>
                <Text style={[cardStyles.infoLabel, isTablet && cardStyles.infoLabelTablet]}>{treeCodeLabel}</Text>
                <View style={cardStyles.infoValueContainer}>
                  <MaterialIcons name="tag" size={isTablet ? 16 : 14} color={colors.text.dark} />
                  <Text style={[cardStyles.infoValue, isTablet && cardStyles.infoValueTablet]} numberOfLines={1}>
                    {displayTreeCode}
                  </Text>
                </View>
              </View>
              <View style={[cardStyles.infoColumn, cardStyles.infoColumnHalf, isTablet && cardStyles.infoColumnTablet]}>
                <Text style={[cardStyles.infoLabel, isTablet && cardStyles.infoLabelTablet]}>UBICACIÓN</Text>
                <View style={cardStyles.infoValueContainer}>
                  <MaterialIcons name="place" size={isTablet ? 16 : 14} color={colors.text.dark} />
                  <Text style={[cardStyles.infoValue, isTablet && cardStyles.infoValueTablet]} numberOfLines={1}>
                    {item.sitio}
                  </Text>
                </View>
              </View>
              <View style={[cardStyles.infoColumn, cardStyles.infoColumnHalf, isTablet && cardStyles.infoColumnTablet]}>
                <Text style={[cardStyles.infoLabel, isTablet && cardStyles.infoLabelTablet]}>FECHA</Text>
                <View style={cardStyles.infoValueContainer}>
                  <MaterialIcons name="event" size={isTablet ? 16 : 14} color={colors.text.dark} />
                  <Text style={[cardStyles.infoValue, isTablet && cardStyles.infoValueTablet]}>
                    {new Date(item.fechaRegistro).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </Text>
                </View>
              </View>
            </View>
          </TouchableOpacity>

          {/* ACTION BAR */}
          <View style={cardStyles.actionBar}>
            <View style={cardStyles.actionsLeft}>
              <TouchableOpacity onPress={() => onDelete(item.id)} style={[cardStyles.actionIconBtn, cardStyles.actionDelete]}>
                <MaterialIcons name="delete-outline" size={18} color={colors.status.errorDark} />
              </TouchableOpacity>
              {!isSynced && !isPendingPhotos && (
                <TouchableOpacity onPress={() => onEdit(item)} style={[cardStyles.actionIconBtn, cardStyles.actionEdit]}>
                  <MaterialIcons name="edit" size={18} color={colors.status.infoDark} />
                </TouchableOpacity>
              )}
              {!isSynced && !isPendingDraft && (
                <TouchableOpacity onPress={() => onSync(item.id)} disabled={isSyncing}
                  style={[cardStyles.actionIconBtn, cardStyles.actionSync, isSyncing && { opacity: 0.5 }]}>
                  <MaterialIcons name="sync" size={18} color={isSyncing ? colors.text.medium : colors.status.successDark} />
                </TouchableOpacity>
              )}
            </View>
            <TouchableOpacity onPress={toggleExpand} activeOpacity={0.7} style={cardStyles.actionExpand} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text.medium, marginRight: 2 }}>
                {expanded ? 'Menos info' : 'Más info'}
              </Text>
              <MaterialIcons
                name={expanded ? 'expand-less' : 'expand-more'}
                size={isTablet ? 24 : 18}
                color={colors.text.medium}
              />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {expanded && (
        <View style={[expandedStyles.expandedContent, isTablet && expandedStyles.expandedContentTablet]}>
          <SectionHeader title="Ubicación" icon="location-on" isTablet={isTablet} />
          <View style={[expandedStyles.detailGrid, isTablet && expandedStyles.detailGridTablet]}>
            <DetailRow label="Sitio" value={item.sitio} isTablet={isTablet} />
            <DetailRow label="Referencia" value={item.referencia_ubicacion} isTablet={isTablet} />
            <DetailRow label="Latitud" value={item.lat} isTablet={isTablet} />
            <DetailRow label="Longitud" value={item.lng} isTablet={isTablet} />
            <DetailRow label="Altitud" value={withUnit(item.altitud, 'msnm')} isTablet={isTablet} />
          </View>

          <View style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]} />
          <SectionHeader title="Información General" icon="nature" isTablet={isTablet} />
          <View style={[expandedStyles.detailGrid, isTablet && expandedStyles.detailGridTablet]}>
            <DetailRow label="Familia" value={item.familia} isTablet={isTablet} />
            <DetailRow label="Especie" value={item.especie} isTablet={isTablet} />
            <DetailRow label="Nombre Común" value={item.nombreComun} isTablet={isTablet} />
            <DetailRow label="Estado Actual" value={item.estadoActual} isTablet={isTablet} />
            <DetailRow label="Estado Registro" value={item.estadoRegistro} isTablet={isTablet} />
            <DetailRow label="Colector" value={item.colector} isTablet={isTablet} />
            <DetailRow label="Comentarios" value={item.comentario} isTablet={isTablet} />
            <DetailRow label="Prioridad" value={item.prioridadAtencion} isTablet={isTablet} />
          </View>

          <View style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]} />
          <SectionHeader title="Mediciones" icon="straighten" isTablet={isTablet} />
          <View style={[expandedStyles.detailGrid, isTablet && expandedStyles.detailGridTablet]}>
            <DetailRow label="Altura Total" value={withUnit(item.alturaTotal, 'm')} isTablet={isTablet} />
            <DetailRow label="Altura Comercial" value={withUnit(item.alturaComercial, 'm')} isTablet={isTablet} />
            <DetailRow label="Circunferencia Fuste" value={withUnit(item.circunferencia, 'cm')} isTablet={isTablet} />
            <DetailRow label="Diámetro" value={withUnit(item.diametro, 'cm')} isTablet={isTablet} />
            <DetailRow label="Bifurcaciones raíz" value={item.bifurcaciones} isTablet={isTablet} />
            <DetailRow label="Inclinación Fuste" value={withUnit(item.inclArbol, 'grados')} isTablet={isTablet} />
            <DetailRow label="Compensación Inclinación" value={withUnit(item.compInclArbol, 'm')} isTablet={isTablet} />
            <DetailRow label="Copa N-S" value={withUnit(item.copaNS, 'm')} isTablet={isTablet} />
            <DetailRow label="Copa E-O" value={withUnit(item.copaEO, 'm')} isTablet={isTablet} />
            <DetailRow label="Follaje" value={withUnit(item.follaje, '%')} isTablet={isTablet} />
            <DetailRow label="Madurez" value={item.madurez} isTablet={isTablet} />
            <DetailRow label="Floración" value={item.floracion} isTablet={isTablet} />
            <DetailRow label="Fructificación" value={item.fructificacion} isTablet={isTablet} />
            <DetailRow label="Rectitud" value={item.rectitud} isTablet={isTablet} />
            <DetailRow label="Espacio Crecimiento" value={item.espacioCrec} isTablet={isTablet} />
          </View>

          <View style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]} />
          <SectionHeader title="Estado Fitosanitario" icon="health-and-safety" isTablet={isTablet} />
          <View style={[expandedStyles.detailGrid, isTablet && expandedStyles.detailGridTablet]}>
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
              <View style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]} />
              <SectionHeader title="Enfermedades y Plagas" icon="bug-report" isTablet={isTablet} />
              <View style={[expandedStyles.detailGrid, isTablet && expandedStyles.detailGridTablet]}>
                <DetailRow label="Enfermedades" value={item.enfermedades} isTablet={isTablet} />
                <DetailRow label="Ubicación Enfermedades" value={item.ubicEnfermedades} isTablet={isTablet} />
                <DetailRow label="Plagas" value={item.plagas} isTablet={isTablet} />
                <DetailRow label="Ubicación Plagas" value={item.ubicPlagas} isTablet={isTablet} />
                <DetailRow label="Problemas Físicos" value={item.problemasFisicos} isTablet={isTablet} />
              </View>
            </>
          )}

          <View style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]} />
          <SectionHeader title="Riesgos Potenciales" icon="warning" isTablet={isTablet} />
          <View style={[expandedStyles.detailGrid, isTablet && expandedStyles.detailGridTablet]}>
            <DetailRow label="Caída de ramas" value={item.riesgoCaida} isTablet={isTablet} />
            <DetailRow label="Afect. Construcciones" value={item.riesgoConstrucciones} isTablet={isTablet} />
            <DetailRow label="Interf. Circulación" value={item.riesgoCirculacion} isTablet={isTablet} />
            <DetailRow label="Interf. Redes Aéreas" value={item.riesgoRedesAereas} isTablet={isTablet} />
            <DetailRow label="Daño por Raíces" value={item.riesgoDanoRaices} isTablet={isTablet} />
            <DetailRow label="Otros Riesgos" value={item.riesgoOtros} isTablet={isTablet} />
          </View>

          <View style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]} />
          <SectionHeader title="Acciones Recomendadas" icon="build" isTablet={isTablet} />
          <View style={[expandedStyles.detailGrid, isTablet && expandedStyles.detailGridTablet]}>
            <DetailRow label="Acciones" value={item.acciones} isTablet={isTablet} />
          </View>

          <View style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]} />
          <SectionHeader title="Auditoría" icon="update" isTablet={isTablet} />
          <View style={[expandedStyles.detailGrid, isTablet && expandedStyles.detailGridTablet]}>
            <DetailRow label="Última modificación" value={item.fechaActualizacion ? new Date(item.fechaActualizacion).toLocaleString() : '—'} isTablet={isTablet} />
            <DetailRow label="Sincronizaciones" value={item.totalSincronizaciones ?? 0} isTablet={isTablet} />
          </View>

          <View style={[expandedStyles.footerExpanded, isTablet && expandedStyles.footerExpandedTablet]} >
            <Text style={[expandedStyles.dateText, isTablet && expandedStyles.dateTextTablet]}>
              Registrado: {new Date(item.fechaRegistro).toLocaleString()}
            </Text>
            <View style={[expandedStyles.statusBadge, isTablet && expandedStyles.statusBadgeTablet]}>
              <Text style={[expandedStyles.statusText, isTablet && expandedStyles.statusTextTablet]}>
                {isSynced ? 'SINCRONIZADO' : isPendingPhotos ? 'FOTOS PENDIENTES' : 'PENDIENTE DE SINCRONIZACIÓN'}
              </Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );
});

const backgroundImage = require('@assets/backgrounds/screen_registers.png');

export default function MyRecordsScreen({ navigation, onToggleDrawer }: any) {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { isTablet } = useScreenDimensions();

  // Use the global sync context instead of local sync logic
  const { autoSync, isSyncing, syncingId, toggleAutoSync } = useSyncContext();
  const insets = useSafeAreaInsets();

  const [confirmAutoSync, setConfirmAutoSync] = useState(false);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    const data = await getLocalTrees();
    setRecords(data);
    setLoading(false);
    return data;
  }, []);

  // Reload records when screen is focused (catches background sync changes)
  useFocusEffect(
    useCallback(() => {
      void loadRecords();
    }, [loadRecords])
  );

  // Reload records when sync finishes (so UI stays in sync)
  const prevSyncingRef = React.useRef(isSyncing);
  React.useEffect(() => {
    if (prevSyncingRef.current && !isSyncing) {
      // Sync just finished → reload list
      loadRecords();
    }
    prevSyncingRef.current = isSyncing;
  }, [isSyncing, loadRecords]);

  const handleToggleSync = (value: boolean) => {
    if (value) {
      setConfirmAutoSync(true);
    } else {
      toggleAutoSync(false);
    }
  };

  const confirmAutoSyncAction = () => {
    toggleAutoSync(true);
    setConfirmAutoSync(false);
  };

  const [confirmDelete, setConfirmDelete] = useState<{ id: number } | null>(null);
  const [errorAlert, setErrorAlert] = useState<string | null>(null);
  const [manualSyncingId, setManualSyncingId] = useState<number | null>(null);

  const handleDelete = useCallback((id: number) => {
    setConfirmDelete({ id });
  }, []);

  const confirmDeleteAction = async () => {
    if (!confirmDelete) return;
    try {
      await deleteLocalTree(confirmDelete.id);
      loadRecords();
    } catch (error) {
      setErrorAlert('No se pudo eliminar el registro.');
    } finally {
      setConfirmDelete(null);
    }
  };

  const mapToForm = (item: any): RegisterTreeForm => ({
    familia: item.familia || '',
    especie: item.especie || '',
    nombreComun: item.nombreComun || '',
    sitio: item.sitio || '',
    sitioLabel: item.sitio || '',
    estadoActual: item.estadoActual || 'Vivo',
    estadoRegistro: item.estadoRegistro === 'Verificado' ? 'Verificado' : 'No verificado',
    colector: item.colector || '',
    comentario: item.comentario || '',
    photoUris: item.photoUris || [],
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
    riesgos: {
      caida: item.riesgoCaida || '',
      construcciones: item.riesgoConstrucciones || '',
      circulacion: item.riesgoCirculacion || '',
      redesAereas: item.riesgoRedesAereas || '',
      danoRaices: item.riesgoDanoRaices || '',
      otros: item.riesgoOtros || '',
    },
    acciones: item.acciones || '',
  });

  const handleEditLocal = useCallback((item: any) => {
    navigation.navigate('RegisterTree', { localTreeId: item.id, initialData: mapToForm(item) });
  }, [navigation]);

  const handleMarkReviewed = useCallback(async (id: number) => {
    try {
      await markCodeChangeReviewed(id);
      await loadRecords();
    } catch {
      setErrorAlert('No se pudo marcar el cambio de código como revisado.');
    }
  }, [loadRecords]);

  const handleSync = useCallback(async (id: number) => {
    setManualSyncingId(id);
    try {
      await syncLocalTree(id);
      await loadRecords();
    } catch (error: any) {
      const details = error?.message ? ` ${error.message}` : '';
      setErrorAlert(`Error al sincronizar el árbol.${details}`);
    } finally {
      setManualSyncingId(null);
    }
  }, [loadRecords]);

  const renderHeader = () => {
    if (records.length === 0) return null;

    const totalCount = records.length;
    const syncedCount = records.filter((record) => !!record.sincronizado).length;
    const pendingCount = totalCount - syncedCount;
    const codeChangedRecords = records.filter(r => !!r.codigoAnterior);

    return (
      <>
        <StatsHeader
          totalCount={totalCount}
          pendingCount={pendingCount}
          syncedCount={syncedCount}
          isTablet={isTablet}
          autoSync={autoSync}
          onToggleSync={handleToggleSync}
        />
        <CodeChangedSection
          records={codeChangedRecords}
          isTablet={isTablet}
          onMarkReviewed={handleMarkReviewed}
        />
      </>
    );
  };

  return (
    <>
      <ImageBackground source={backgroundImage} style={styles.container} resizeMode="cover">
        <HeaderBar onMenu={onToggleDrawer} onBack={() => navigation.goBack()} title="Mis Registros" />

        <View style={styles.contentContainer}>
          <FlatList
            data={records}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => (
              <RecordItem
                item={item}
                onDelete={handleDelete}
                onSync={handleSync}
                onEdit={handleEditLocal}
                isSyncing={syncingId === item.id || manualSyncingId === item.id}
              />
            )}
            ListHeaderComponent={renderHeader}
            contentContainerStyle={[
              styles.listContent,
              isTablet && styles.listContentTablet,
              records.length === 0 && { flex: 1 },
              { paddingBottom: Math.max(insets.bottom, 24) + 80 }
            ]}
            ListEmptyComponent={<EmptyState onCreateNew={() => navigation.navigate('RegisterTree', { formSessionKey: String(Date.now()), localTreeId: undefined, initialData: undefined })} isTablet={isTablet} />}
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
      {confirmDelete && (
        <ConfirmationAlert
          visible={!!confirmDelete}
          title="Eliminar registro"
          message="¿Estás seguro de que deseas eliminar este árbol de tu base de datos local?"
          onCancel={() => setConfirmDelete(null)}
          onConfirm={confirmDeleteAction}
          cancelText="Cancelar"
          confirmText="Eliminar"
          variant="error"
        />
      )}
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
    </>
  );
}
