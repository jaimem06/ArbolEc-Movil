import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, RefreshControl, LayoutAnimation, Platform, UIManager, ImageBackground } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CustomToggle from '@components/CustomToggle';
import { ErrorAlert, ConfirmationAlert } from '@components/Alerts';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing } from '@styles/theme';
import { getLocalTrees, deleteLocalTree, syncLocalTree, cleanOldSyncedTrees } from './RegisterTree/data/localTreeService';
import { useScreenDimensions } from '../hooks/useScreenDimensions';
import HeaderBar from './RegisterTree/components/HeaderBar';
import { styles, cardStyles, expandedStyles, emptyStateStyles, headerStyles } from './MyRecordsScreen.styles';

// Habilitar LayoutAnimation para Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface DetailRowProps {
  label: string;
  value: string | null | undefined;
  isTablet: boolean;
}

const DetailRow = ({ label, value, isTablet }: DetailRowProps) => {
  if (!value) return null;
  return (
    <View style={[expandedStyles.detailRow, isTablet && expandedStyles.detailRowTablet]}>
      <Text style={[expandedStyles.detailLabel, isTablet && expandedStyles.detailLabelTablet]}>{label}:</Text>
      <Text style={[expandedStyles.detailValue, isTablet && expandedStyles.detailValueTablet]}>{value}</Text>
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

// Componente de estadísticas con toggle integrado
interface StatsHeaderProps {
  count: number;
  isTablet: boolean;
  autoSync: boolean;
  onToggleSync: (value: boolean) => void;
}

const StatsHeader = ({ count, isTablet, autoSync, onToggleSync }: StatsHeaderProps) => (
  <View style={[headerStyles.statsContainer, isTablet && headerStyles.statsContainerTablet]}>
    {/* Toggle en la parte superior */}
    <View style={headerStyles.syncRow}>
      <Text style={[headerStyles.syncLabel, isTablet && headerStyles.syncLabelTablet]}>
        Sincronización Automática:
      </Text>
      <CustomToggle value={autoSync} onValueChange={onToggleSync} />
    </View>

    {/* Estadísticas */}
    <View style={headerStyles.statsRow}>
      <View style={headerStyles.statItem}>
        <Text style={[headerStyles.statValue, isTablet && headerStyles.statValueTablet]}>{count}</Text>
        <Text style={[headerStyles.statLabel, isTablet && headerStyles.statLabelTablet]}>Locales</Text>
      </View>
      <View style={headerStyles.statDivider} />
      <View style={headerStyles.statItem}>
        <Text style={[headerStyles.statValue, isTablet && headerStyles.statValueTablet, { color: colors.status.warning }]}>
          {count}
        </Text>
        <Text style={[headerStyles.statLabel, isTablet && headerStyles.statLabelTablet]}>Pendientes</Text>
      </View>
      <View style={headerStyles.statDivider} />
      <View style={headerStyles.statItem}>
        <Text style={[headerStyles.statValue, isTablet && headerStyles.statValueTablet, { color: colors.status.success }]}>
          0
        </Text>
        <Text style={[headerStyles.statLabel, isTablet && headerStyles.statLabelTablet]}>Sincronizados</Text>
      </View>
    </View>
  </View>
);

// Componente de estado vacío mejorado
const EmptyState = ({ onCreateNew, isTablet }: { onCreateNew: () => void; isTablet: boolean }) => (
  <View style={[emptyStateStyles.container, isTablet && emptyStateStyles.containerTablet]}>
    <View style={[emptyStateStyles.mainCard, isTablet && emptyStateStyles.mainCardTablet]}>
      {/* Ilustración */}
      <View style={[emptyStateStyles.illustrationContainer, isTablet && emptyStateStyles.illustrationContainerTablet]}>
        <View style={[emptyStateStyles.illustrationInner, isTablet && emptyStateStyles.illustrationInnerTablet]}>
          <MaterialIcons name="forest" size={isTablet ? 64 : 48} color={colors.primary.dark} />
        </View>
      </View>

      {/* Título y subtítulo */}
      <Text style={[emptyStateStyles.title, isTablet && emptyStateStyles.titleTablet]}>
        Sin Registros Locales
      </Text>
      <Text style={[emptyStateStyles.subtitle, isTablet && emptyStateStyles.subtitleTablet]}>
        Aún no has guardado ningún árbol en tu dispositivo. Los Registros Locales te permiten trabajar sin conexión.
      </Text>

      {/* Card de características */}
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

      {/* Botón de acción */}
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

      {/* Tip */}
      <View style={[emptyStateStyles.tipContainer, isTablet && emptyStateStyles.tipContainerTablet]}>
        <MaterialIcons name="lightbulb-outline" size={isTablet ? 18 : 14} color={colors.primary.green} />
        <Text style={[emptyStateStyles.tipText, isTablet && emptyStateStyles.tipTextTablet]}>
          Tip: Guarda como borrador para completar después
        </Text>
      </View>
    </View>
  </View>
);

// Componente individual para cada registro
const RecordItem = ({ item, onDelete, onSync, isSyncing }: { item: any; onDelete: (id: number) => void; onSync: (id: number) => void; isSyncing: boolean }) => {
  const [expanded, setExpanded] = useState(false);
  const { isTablet } = useScreenDimensions();

  const toggleExpand = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded(!expanded);
  };

  return (
    <View style={[cardStyles.card, isTablet && cardStyles.cardTablet]}>
      <TouchableOpacity activeOpacity={0.8} onPress={toggleExpand}>
        <View style={[cardStyles.cardHeader, isTablet && cardStyles.cardHeaderTablet]}>
          <View style={{ flex: 1, marginRight: spacing.md }}>
            <Text style={[cardStyles.speciesText, isTablet && cardStyles.speciesTextTablet]}>
              {item.especie || 'Especie desconocida'}
            </Text>
            <Text style={[cardStyles.commonNameText, isTablet && cardStyles.commonNameTextTablet]}>
              {item.nombreComun || 'Nombre común no registrado'}
            </Text>

            <View style={cardStyles.locationContainer}>
              <MaterialIcons name="place" size={isTablet ? 18 : 14} color={colors.text.medium} />
              <Text style={[cardStyles.locationText, isTablet && cardStyles.locationTextTablet]} numberOfLines={1}>
                {item.sitio} • {item.parroquia}
              </Text>
            </View>
          </View>

          <View style={{ alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <TouchableOpacity
              onPress={() => onDelete(item.id)}
              style={[cardStyles.deleteButton, isTablet && cardStyles.deleteButtonTablet]}
            >
              <MaterialIcons name="delete-outline" size={isTablet ? 32 : 20} color={colors.status.error} />
            </TouchableOpacity>
            {!item.sincronizado && (
              <TouchableOpacity
                onPress={() => onSync(item.id)}
                disabled={isSyncing}
                style={[
                  cardStyles.deleteButton,
                  isTablet && cardStyles.deleteButtonTablet,
                  { marginLeft: spacing.sm, backgroundColor: isSyncing ? colors.border.medium : colors.background.input }
                ]}
              >
                <MaterialIcons name="sync" size={isTablet ? 32 : 20} color={isSyncing ? colors.text.medium : colors.primary.green} />
              </TouchableOpacity>
            )}
            <MaterialIcons
              name={expanded ? 'expand-less' : 'expand-more'}
              size={isTablet ? 28 : 24}
              color={colors.text.medium}
              style={{ marginTop: 8 }}
            />
          </View>
        </View>

        {!expanded && (
          <View style={[cardStyles.footerSummary, isTablet && cardStyles.footerSummaryTablet]}>
            <Text style={[cardStyles.dateText, isTablet && cardStyles.dateTextTablet]}>
              {new Date(item.fechaRegistro).toLocaleDateString()}
            </Text>
            <View style={[
              cardStyles.statusBadge,
              isTablet && cardStyles.statusBadgeTablet,
              item.sincronizado && { backgroundColor: `${colors.status.success}20` }
            ]}>
              <Text style={[
                cardStyles.statusText,
                isTablet && cardStyles.statusTextTablet,
                item.sincronizado && { color: colors.status.success }
              ]}>{item.sincronizado ? 'SINCRONIZADO' : 'PENDIENTE'}</Text>
            </View>
          </View>
        )}
      </TouchableOpacity>

      {expanded && (
        <View style={[expandedStyles.expandedContent, isTablet && expandedStyles.expandedContentTablet]}>
          <SectionHeader title="Ubicación" icon="location-on" isTablet={isTablet} />
          <DetailRow label="Tipo de Sitio" value={item.tipoSitio} isTablet={isTablet} />
          <DetailRow label="Sección" value={item.seccion} isTablet={isTablet} />
          <DetailRow label="Latitud" value={item.lat} isTablet={isTablet} />
          <DetailRow label="Longitud" value={item.lng} isTablet={isTablet} />
          <DetailRow label="Altitud" value={item.altitud ? `${item.altitud} m` : null} isTablet={isTablet} />

          <View style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]} />
          <SectionHeader title="Taxonomía" icon="park" isTablet={isTablet} />
          <DetailRow label="Familia" value={item.familia} isTablet={isTablet} />
          <DetailRow label="Colector" value={item.colector} isTablet={isTablet} />
          <DetailRow label="Comentario" value={item.comentario} isTablet={isTablet} />

          <View style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]} />
          <SectionHeader title="Mediciones" icon="straighten" isTablet={isTablet} />
          <View style={[expandedStyles.gridContainer, isTablet && expandedStyles.gridContainerTablet]}>
            <View style={{ flex: 1 }}>
              <DetailRow label="Altura Total" value={`${item.alturaTotal} m`} isTablet={isTablet} />
              <DetailRow label="DAP" value={`${item.diametro} cm`} isTablet={isTablet} />
              <DetailRow label="Copa N-S" value={`${item.copaNS} m`} isTablet={isTablet} />
            </View>
            <View style={{ flex: 1 }}>
              <DetailRow label="Alt. Com." value={`${item.alturaComercial} m`} isTablet={isTablet} />
              <DetailRow label="Follaje" value={`${item.follaje}%`} isTablet={isTablet} />
              <DetailRow label="Copa E-O" value={`${item.copaEO} m`} isTablet={isTablet} />
            </View>
          </View>
          <DetailRow label="Madurez" value={item.madurez} isTablet={isTablet} />
          <DetailRow label="Estado" value={item.estadoActual} isTablet={isTablet} />

          {(item.tipoEnfermedad || item.plagas || item.problemasFisicos) && (
            <>
              <View style={[expandedStyles.divider, isTablet && expandedStyles.dividerTablet]} />
              <SectionHeader title="Salud" icon="medical-services" isTablet={isTablet} />
              <DetailRow label="Enfermedad" value={item.tipoEnfermedad} isTablet={isTablet} />
              <DetailRow label="Plagas" value={item.plagas} isTablet={isTablet} />
              <DetailRow label="Problemas Físicos" value={item.problemasFisicos} isTablet={isTablet} />
            </>
          )}

          <View style={[expandedStyles.footerExpanded, isTablet && expandedStyles.footerExpandedTablet]}>
            <Text style={[cardStyles.dateText, isTablet && cardStyles.dateTextTablet]}>
              Registrado: {new Date(item.fechaRegistro).toLocaleString()}
            </Text>
            <View style={[cardStyles.statusBadge, isTablet && cardStyles.statusBadgeTablet]}>
              <Text style={[cardStyles.statusText, isTablet && cardStyles.statusTextTablet]}>
                {item.sincronizado ? 'SINCRONIZADO' : 'PENDIENTE DE SINCRONIZACIÓN'}
              </Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );
};

const backgroundImage = require('@assets/backgrounds/screen_registers.png');

const SYNC_SETTINGS_KEY = 'autoSyncEnabled';

export default function MyRecordsScreen({ navigation, onToggleDrawer }: any) {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoSync, setAutoSync] = useState(false);
  const [syncingId, setSyncingId] = useState<number | null>(null);
  const { isTablet } = useScreenDimensions();

  const loadRecords = async () => {
    setLoading(true);
    const data = await getLocalTrees();
    setRecords(data);
    setLoading(false);
  };

  const loadSyncSettings = async () => {
    try {
      const savedValue = await AsyncStorage.getItem(SYNC_SETTINGS_KEY);
      if (savedValue !== null) {
        setAutoSync(savedValue === 'true');
      }
    } catch (error) {
      console.error('Error al cargar configuración de sincronización:', error);
    }
  };

  const [confirmAutoSync, setConfirmAutoSync] = useState(false);

  const toggleAutoSync = (value: boolean) => {
    if (value) {
      // Mostrar advertencia antes de activar
      setConfirmAutoSync(true);
    } else {
      // Desactivar directamente
      saveAutoSync(false);
    }
  };

  const saveAutoSync = async (value: boolean) => {
    try {
      await AsyncStorage.setItem(SYNC_SETTINGS_KEY, value.toString());
      setAutoSync(value);
    } catch (error) {
      console.error('Error al guardar configuración de sincronización:', error);
    }
  };

  const confirmAutoSyncAction = () => {
    saveAutoSync(true);
    setConfirmAutoSync(false);
  };

  useFocusEffect(
    useCallback(() => {
      loadRecords();
      loadSyncSettings();
      cleanOldSyncedTrees().then(() => loadRecords());
    }, [])
  );

  const [confirmDelete, setConfirmDelete] = useState<{ id: number } | null>(null);
  const [errorAlert, setErrorAlert] = useState<string | null>(null);

  const handleDelete = (id: number) => {
    setConfirmDelete({ id });
  };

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

  const handleSync = async (id: number) => {
    setSyncingId(id);
    try {
      await syncLocalTree(id);
      await loadRecords();
    } catch (error) {
      setErrorAlert('Error al sincronizar el árbol. Intente nuevamente.');
    } finally {
      setSyncingId(null);
    }
  };

  const renderHeader = () => {
    if (records.length === 0) return null;
    return (
      <StatsHeader
        count={records.length}
        isTablet={isTablet}
        autoSync={autoSync}
        onToggleSync={toggleAutoSync}
      />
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
                isSyncing={syncingId === item.id}
              />
            )}
            ListHeaderComponent={renderHeader}
            contentContainerStyle={[
              styles.listContent,
              isTablet && styles.listContentTablet,
              records.length === 0 && { flex: 1 },
            ]}
            ListEmptyComponent={<EmptyState onCreateNew={() => navigation.navigate('RegisterTree')} isTablet={isTablet} />}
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
      {/* Confirmación de borrado */}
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
      {/* Alerta de error */}
      {errorAlert && (
        <ErrorAlert
          visible={!!errorAlert}
          title="Error"
          message={errorAlert}
          onClose={() => setErrorAlert(null)}
        />
      )}
      {/* Confirmación de sincronización automática */}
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
