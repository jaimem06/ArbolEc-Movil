import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Dimensions } from 'react-native';
import { NavigationProp, useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { qrInfoScreenStyles as styles, QR_COLORS } from '../styles/QRInfoScreenStyles';
import { scale } from '@styles/utils';
import { RootStackParamList } from '@navigation/AppNavigator';
import { isReportableTreeId } from '@modules/citizenReport/domain/reportRules';
import { StorageService } from '@utils/storage';
import { formatKg } from '@utils/carbonEstimate';
import { hasStaffSession, setPendingNavigationIntent } from '@services/NotificationService';
import TreeQrLabelModal from '@components/TreeQrLabel/TreeQrLabelModal';

export interface TreeDetailData {
  properties: {
    id: string;
    code: string;
    specie: {
      commonName: string;
      scientificName: string;
      family: string;
    };
    site: {
      name: string;
      section: string;
    };
    diameter: string;
    totalHeight: string;
    carbonStored: string;
    carbon?: { biomassKg: number; carbonKg: number } | null;
    location?: { lat: number; lng: number } | null;
    health: {
      disease: number;
      pest: number;
      physicalProblem: number;
      risks: string;
    };
    corrections?: { id?: string; texto: string }[];
    accessRestricted?: boolean;
  };
}

type QRInfoRouteParams = {
  treeData: TreeDetailData;
  /** Abierto desde la bandeja de reportes: no se ofrece crear otro reporte. */
  hideReport?: boolean;
};

type HealthLevel = { label: string; color: string; bg: string; border: string; icon: keyof typeof MaterialIcons.glyphMap };

const EMPTY_VALUES = new Set(['', 'N/A', 'Sin estimar']);
const isEmptyValue = (value: string | null | undefined): boolean => !value || EMPTY_VALUES.has(value.trim());

/**
 * Ficha pública del árbol (QR, mapa público y bandeja de reportes). Solo muestra la proyección
 * pública; "Ver detalle completo" lleva al inventario del Drawer, que exige sesión.
 */
const QRInfoScreen: React.FC = () => {
  const route = useRoute<RouteProp<{ QRInfo: QRInfoRouteParams }, 'QRInfo'>>();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const [screenData, setScreenData] = useState(Dimensions.get('window'));
  const { treeData, hideReport } = route.params;
  const props = treeData.properties;
  // Modo prueba: no se reportan árboles ni se entra al inventario (se resuelve al montar).
  const [isTestMode, setIsTestMode] = useState<boolean | null>(null);
  const [hasSession, setHasSession] = useState<boolean>(false);
  // Etiqueta QR sobre la plantilla institucional: solo se genera al pulsar el botón.
  const [qrLabelVisible, setQrLabelVisible] = useState(false);

  const isTablet = screenData.width >= 768;
  const canReport = !hideReport && isTestMode === false && isReportableTreeId(props.id);
  const canOpenInventory = isTestMode === false;

  useEffect(() => {
    let active = true;
    Promise.all([StorageService.getPublicMode(), hasStaffSession()])
      .then(([publicMode, session]) => {
        if (!active) return;
        setIsTestMode(publicMode);
        setHasSession(session);
      })
      .catch(() => { if (active) setIsTestMode(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => setScreenData(window));
    return () => subscription?.remove();
  }, []);

  const health = props.health ?? { disease: 0, pest: 0, physicalProblem: 0, risks: '' };
  const totalIssues = (health.disease || 0) + (health.pest || 0) + (health.physicalProblem || 0);
  const healthLevel: HealthLevel = totalIssues === 0
    ? { label: 'Sin alertas', color: QR_COLORS.greenDark, bg: QR_COLORS.heroBg, border: QR_COLORS.heroBorder, icon: 'check-circle' }
    : totalIssues <= 2
      ? { label: 'Con observaciones', color: QR_COLORS.warning, bg: QR_COLORS.warningBg, border: QR_COLORS.warningBorder, icon: 'error-outline' }
      : { label: 'Requiere atención', color: QR_COLORS.danger, bg: QR_COLORS.dangerBg, border: QR_COLORS.dangerBorder, icon: 'warning-amber' };

  const commonName = !isEmptyValue(props.specie?.commonName) ? props.specie.commonName : '';
  const scientificName = !isEmptyValue(props.specie?.scientificName) ? props.specie.scientificName : '';
  const title = commonName || scientificName || 'Especie no identificada';
  const subtitle = commonName ? scientificName : '';

  const handleReport = () => {
    navigation.navigate('CitizenReport', {
      treeId: props.id,
      treeCode: props.code || undefined,
      specieName: commonName || scientificName || undefined,
    });
  };

  // Centra el mapa en el árbol (posición de la ficha o, si no la trae, lat/lng sueltos de llamadas
  // antiguas) y lo deja seleccionado para abrir su tarjeta. Sin posición, el mapa solo lo selecciona.
  const handleGoToLocation = () => {
    const latRaw = props.location?.lat ?? (treeData as any).lat ?? (props as any).lat;
    const lngRaw = props.location?.lng ?? (treeData as any).lng ?? (props as any).lng;
    const lat = Number(latRaw);
    const lng = Number(lngRaw);
    const hasPosition = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0;
    navigation.navigate('MainTabs', {
      screen: 'Map',
      params: {
        targetId: props.id,
        targetAt: Date.now(),
        ...(hasPosition ? { centerLat: lat, centerLng: lng } : {}),
      },
    });
  };

  // Detalle completo: inventario del Drawer con el árbol buscado y desplegado. Sin sesión se guarda
  // la intención y se abre el Login; al entrar, el Login la consume y abre la lista directamente.
  const handleOpenFullDetail = useCallback(async () => {
    const params = { focusTreeId: props.id.replace(/^local:/, ''), focusCode: props.code || null };
    if (await hasStaffSession()) {
      navigation.navigate('AppDrawer', { screen: 'TreeList', params, initial: false });
      return;
    }
    setPendingNavigationIntent({ screen: 'TreeList', params });
    navigation.navigate('MainTabs', { screen: 'Login' });
  }, [navigation, props.code, props.id]);

  const stats: { label: string; value: string; caption?: string; icon: React.ReactNode }[] = [
    {
      label: 'Diámetro',
      value: props.diameter,
      icon: <MaterialIcons name="straighten" size={scale(20)} color={QR_COLORS.green} />,
    },
    {
      label: 'Altura',
      value: props.totalHeight,
      icon: <MaterialIcons name="height" size={scale(20)} color={QR_COLORS.green} />,
    },
    {
      label: 'Carbono',
      value: props.carbonStored,
      caption: props.carbon ? `Biomasa ${formatKg(props.carbon.biomassKg)}` : undefined,
      icon: <MaterialCommunityIcons name="molecule-co2" size={scale(20)} color={QR_COLORS.green} />,
    },
  ];

  const healthTags: { label: string; color: string; bg: string; border: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [];
  if (health.disease > 0) healthTags.push({ label: `${health.disease} ${health.disease === 1 ? 'enfermedad registrada' : 'enfermedades registradas'}`, color: QR_COLORS.danger, bg: QR_COLORS.dangerBg, border: QR_COLORS.dangerBorder, icon: 'coronavirus' });
  if (health.pest > 0) healthTags.push({ label: `${health.pest} ${health.pest === 1 ? 'plaga identificada' : 'plagas identificadas'}`, color: QR_COLORS.warning, bg: QR_COLORS.warningBg, border: QR_COLORS.warningBorder, icon: 'bug-report' });
  if (health.physicalProblem > 0) healthTags.push({ label: `${health.physicalProblem} ${health.physicalProblem === 1 ? 'daño físico visible' : 'daños físicos visibles'}`, color: QR_COLORS.danger, bg: QR_COLORS.dangerBg, border: QR_COLORS.dangerBorder, icon: 'healing' });
  if (health.risks) healthTags.push({ label: 'Riesgos potenciales evaluados', color: QR_COLORS.info, bg: QR_COLORS.infoBg, border: QR_COLORS.infoBorder, icon: 'shield' });

  return (
    <View style={styles.container}>
      <View style={[styles.headerBar, { paddingTop: insets.top + 8, minHeight: insets.top + 56 }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <View style={styles.backButtonContainer}>
            <MaterialIcons name="arrow-back" size={scale(20)} color={QR_COLORS.textStrong} />
          </View>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isTablet && styles.headerTitleTablet]}>Detalle del árbol</Text>
      </View>

      <ScrollView
        style={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          isTablet && styles.scrollContentTablet,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
      >
        {/* Identidad */}
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <MaterialCommunityIcons name="tree" size={scale(34)} color={QR_COLORS.green} />
          </View>
          <Text style={[styles.commonName, isTablet && styles.commonNameTablet]}>{title}</Text>
          {subtitle ? (
            <Text style={[styles.scientificName, isTablet && styles.scientificNameTablet]}>{subtitle}</Text>
          ) : null}
          {!isEmptyValue(props.specie?.family) ? (
            <Text style={styles.familyName}>Familia {props.specie.family}</Text>
          ) : null}

          <View style={styles.chipRow}>
            <View style={styles.chip}>
              <MaterialIcons name="qr-code-2" size={scale(14)} color={QR_COLORS.greenDark} />
              <Text style={styles.chipText}>{props.code || 'Sin código'}</Text>
            </View>
            <View style={[styles.chip, { backgroundColor: healthLevel.bg, borderColor: healthLevel.border }]}>
              <MaterialIcons name={healthLevel.icon} size={scale(14)} color={healthLevel.color} />
              <Text style={[styles.chipText, { color: healthLevel.color }]}>{healthLevel.label}</Text>
            </View>
          </View>
        </View>

        {/* Métricas */}
        <View style={styles.statsRow}>
          {stats.map((stat) => {
            const empty = isEmptyValue(stat.value);
            return (
              <View key={stat.label} style={styles.statTile}>
                {stat.icon}
                <Text style={[styles.statValue, empty && styles.statValueEmpty]} numberOfLines={1}>
                  {empty ? 'Sin dato' : stat.value}
                </Text>
                <Text style={styles.statLabel}>{stat.label}</Text>
                {stat.caption && !empty ? <Text style={styles.statCaption}>{stat.caption}</Text> : null}
              </View>
            );
          })}
        </View>

        {/* Ubicación */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <MaterialIcons name="place" size={scale(16)} color={QR_COLORS.greenDark} />
            <Text style={styles.sectionTitle}>Ubicación</Text>
          </View>
          <View style={styles.infoRow}>
            <View style={styles.infoIcon}>
              <MaterialIcons name="park" size={scale(18)} color={QR_COLORS.textMuted} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.infoLabel}>Sitio</Text>
              <Text style={styles.infoValue}>{isEmptyValue(props.site?.name) ? 'Sin registrar' : props.site.name}</Text>
            </View>
          </View>
          <View style={styles.infoDivider} />
          <View style={styles.infoRow}>
            <View style={styles.infoIcon}>
              <MaterialIcons name="layers" size={scale(18)} color={QR_COLORS.textMuted} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.infoLabel}>Sección</Text>
              <Text style={styles.infoValue}>{isEmptyValue(props.site?.section) ? 'Sin registrar' : props.site.section}</Text>
            </View>
          </View>
        </View>

        {/* Salud */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <MaterialIcons name="health-and-safety" size={scale(16)} color={QR_COLORS.greenDark} />
            <Text style={styles.sectionTitle}>Estado de salud</Text>
          </View>
          {healthTags.length > 0 ? (
            <View style={styles.healthTags}>
              {healthTags.map((tag) => (
                <View key={tag.label} style={[styles.healthTag, { backgroundColor: tag.bg, borderColor: tag.border }]}>
                  <MaterialIcons name={tag.icon} size={scale(18)} color={tag.color} />
                  <Text style={[styles.healthTagText, { color: tag.color }]}>{tag.label}</Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.healthOk}>
              <MaterialIcons name="check-circle" size={scale(18)} color={QR_COLORS.greenDark} />
              <Text style={styles.healthOkText}>Sin enfermedades, plagas ni daños físicos registrados.</Text>
            </View>
          )}
        </View>

        {/* Correcciones pendientes (solo con sesión y árbol en revisión) */}
        {props.corrections && props.corrections.length > 0 ? (
          <View style={[styles.notice, { backgroundColor: QR_COLORS.warningBg, borderColor: QR_COLORS.warningBorder }]}>
            <MaterialIcons name="rate-review" size={scale(18)} color={QR_COLORS.warning} />
            <Text style={[styles.noticeText, { color: QR_COLORS.warning }]}>
              {`Árbol en revisión con ${props.corrections.length} ${props.corrections.length === 1 ? 'observación' : 'observaciones'} por corregir.`}
            </Text>
          </View>
        ) : null}

        {props.accessRestricted ? (
          <View style={[styles.notice, { backgroundColor: QR_COLORS.infoBg, borderColor: QR_COLORS.infoBorder }]}>
            <MaterialIcons name="lock-outline" size={scale(18)} color={QR_COLORS.info} />
            <Text style={[styles.noticeText, { color: QR_COLORS.info }]}>
              Ficha pública. El detalle completo es para cuentas con asignación en la institución del árbol.
            </Text>
          </View>
        ) : null}

        {/* Acciones */}
        <View style={styles.footer}>
          {canOpenInventory ? (
            <>
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={handleOpenFullDetail}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Ver detalle completo"
              >
                <MaterialIcons name={hasSession ? 'list-alt' : 'lock-open'} size={scale(20)} color="#FFFFFF" />
                <Text style={styles.primaryButtonText}>Ver detalle completo</Text>
              </TouchableOpacity>
              {!hasSession ? (
                <Text style={styles.primaryHint}>Requiere iniciar sesión: se abre en el inventario de la app.</Text>
              ) : null}
            </>
          ) : null}

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={handleGoToLocation}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            <MaterialIcons name="map" size={scale(20)} color={QR_COLORS.textBody} />
            <Text style={styles.secondaryButtonText}>Ver en el mapa</Text>
          </TouchableOpacity>

          {props.code ? (
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => setQrLabelVisible(true)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Generar etiqueta QR del árbol"
            >
              <MaterialIcons name="qr-code-2" size={scale(20)} color={QR_COLORS.textBody} />
              <Text style={styles.secondaryButtonText}>Generar etiqueta QR</Text>
            </TouchableOpacity>
          ) : null}

          {canReport ? (
            <TouchableOpacity
              style={[styles.secondaryButton, styles.reportButton]}
              onPress={handleReport}
              activeOpacity={0.85}
              accessibilityRole="button"
            >
              <MaterialIcons name="report-problem" size={scale(20)} color={QR_COLORS.warning} />
              <Text style={[styles.secondaryButtonText, styles.reportButtonText]}>Reportar un problema</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </ScrollView>

      <TreeQrLabelModal
        visible={qrLabelVisible}
        onClose={() => setQrLabelVisible(false)}
        code={props.code}
        commonName={props.specie?.commonName}
        scientificName={props.specie?.scientificName}
      />
    </View>
  );
};

export default QRInfoScreen;
