import React, { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Switch, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@styles/theme';
import HeaderBar from './RegisterTree/components/HeaderBar';
import { TenantPreparationProgressView } from './SettingsScreen/components/TenantPreparationProgressView';
import { useSettingsController } from './SettingsScreen/useSettingsController';
import { formatSettingsBytes, formatSettingsDate } from './SettingsScreen/settingsPolicy';
import { styles } from './SettingsScreen/SettingsScreen.styles';

interface SettingsScreenProps {
  navigation: any;
  route?: { params?: { requiredTenantSetup?: boolean } };
  onToggleDrawer?: () => void;
}
type Section = 'resources' | 'device';
type IconName = React.ComponentProps<typeof MaterialIcons>['name'];

export default function SettingsScreen({ navigation, route, onToggleDrawer }: SettingsScreenProps) {
  const insets = useSafeAreaInsets();
  const s = useSettingsController();
  const [expanded, setExpanded] = useState<Section | null>(null);
  const { activeTenant, overview, preparing, offline, publicMode } = s;
  const busy = !!s.operation || preparing || s.isSyncing || s.collabBusy;
  const canManage = !publicMode && !offline && s.verifiedAssignments && !s.refreshing && !busy;
  const activeAssigned = s.tenants.some(t => t.tenantId === s.activeTenantId);
  const canPrepare = canManage && !!activeTenant && activeAssigned && !s.selectionMismatch;
  const ready = overview?.localReady === true && overview.map.available === true;
  const count = (n?: number | null) => n == null ? '—' : n.toLocaleString('es-EC');
  const mapLabels = { ready: 'Descargado', missing: 'Sin descargar', incomplete: 'Descarga incompleta', outdated: 'Requiere actualización', unknown: 'Sin comprobar' };
  const toggle = (section: Section) => setExpanded(previous => previous === section ? null : section);

  const row = (icon: IconName, title: string, detail: string, good?: boolean | null) => (
    <View style={styles.detailRow}>
      <MaterialIcons name={icon} size={20} color={colors.primary.dark} />
      <View style={styles.flex}><Text style={styles.rowTitle}>{title}</Text><Text style={styles.secondary}>{detail}</Text></View>
      {good != null && <MaterialIcons name={good ? 'check-circle' : 'info-outline'} size={18} color={good ? '#347A3C' : '#9A6500'} />}
    </View>
  );
  const section = (key: Section, icon: IconName, title: string, summary: string, children: React.ReactNode) => (
    <View style={styles.card}>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: expanded === key }} accessibilityLabel={title} onPress={() => toggle(key)} style={styles.accordionHeader}>
        <MaterialIcons name={icon} size={21} color={colors.primary.dark} />
        <View style={styles.flex}><Text style={styles.rowTitle}>{title}</Text><Text numberOfLines={expanded === key ? undefined : 1} style={styles.secondary}>{summary}</Text></View>
        <MaterialIcons name={expanded === key ? 'expand-less' : 'expand-more'} size={24} color={colors.primary.dark} />
      </TouchableOpacity>
      {expanded === key && <View style={styles.expanded}>{children}</View>}
    </View>
  );
  const permission = (kind: 'location' | 'camera', title: string, icon: IconName) => {
    const value = kind === 'location' ? s.location : s.camera;
    return <View style={styles.detailRow}>
      <MaterialIcons name={icon} size={20} color={colors.primary.dark} />
      <View style={styles.flex}><Text style={styles.rowTitle}>{title}</Text><Text style={styles.secondary}>{value == null ? 'Sin comprobar' : value.granted ? 'Permitido' : 'Sin permiso'}</Text></View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Configurar ${title.toLowerCase()}`} style={styles.smallButton} disabled={s.permissionBusy !== null} onPress={() => void s.configurePermission(kind)}>
        {s.permissionBusy === kind ? <ActivityIndicator size="small" color={colors.primary.dark} /> : <Text style={styles.actionText}>{value?.granted || value?.canAskAgain === false ? 'Ajustes' : 'Configurar'}</Text>}
      </TouchableOpacity>
    </View>;
  };

  // ScreenHeader ya protege el área superior. Duplicar insets.top aquí creaba el hueco.
  return <View style={styles.container}>
    <HeaderBar title="Configuración" icon="settings" onMenu={() => onToggleDrawer?.()} onBack={() => navigation.goBack()} />
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 12) }]}
      refreshControl={<RefreshControl refreshing={s.refreshing} onRefresh={() => void s.refresh()} tintColor={colors.primary.dark} colors={[colors.primary.dark]} />}>
      <View style={styles.content}>
        {!!s.message && <View style={styles.notice}><Text style={styles.noticeText}>{s.message}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Actualizar configuración" onPress={() => void s.refresh()} disabled={s.refreshing} style={styles.iconButton}><MaterialIcons name="refresh" size={22} color={colors.primary.dark} /></TouchableOpacity></View>}
        <View style={styles.tenantCard}>
          <View style={styles.selectorHeading}>
            <View style={styles.flex}><Text style={styles.selectorTitle}>Elige tu tenant</Text><Text style={styles.selectorSubtitle}>{publicMode ? 'Sesión de pruebas' : 'Selecciona tu espacio de trabajo'}</Text></View>
            <MaterialIcons name={offline ? 'cloud-off' : 'domain'} size={23} color={colors.primary.green} />
          </View>
          {s.loading ? <ActivityIndicator color={colors.primary.green} /> : <View style={styles.tenantGrid}>
            {(publicMode && activeTenant ? [activeTenant] : s.tenants).map(tenant => {
              const active = tenant.tenantId === s.activeTenantId;
              const activating = s.operation?.type === 'activate' && s.operation.tenantId === tenant.tenantId;
              return <TouchableOpacity key={tenant.tenantId} accessibilityRole="button" accessibilityLabel={`Activar ${tenant.tenantName}`} accessibilityState={{ selected: active, disabled: !canManage || (active && !s.selectionMismatch) }} disabled={!canManage || (active && !s.selectionMismatch)} style={[styles.tenantChoice, active && styles.tenantChoiceActive, !active && !canManage && styles.disabled]} onPress={() => void s.selectTenant(tenant)}>
                <View style={styles.choiceIcon}><MaterialIcons name="location-city" size={23} color={active ? colors.primary.green : '#D0DCE2'} /></View>
                <View style={styles.flex}>
                  <Text style={[styles.choiceName, active && styles.choiceNameActive]}>{tenant.tenantName}</Text>
                  {!!tenant.cantonName && tenant.cantonName !== tenant.tenantName && <Text style={styles.choiceSubtitle}>{tenant.cantonName}</Text>}
                  <View style={styles.choiceLabels}>
                    {active && <Text style={styles.activeLabel}>Activo</Text>}
                    {tenant.isPrimary && !publicMode && <Text style={styles.primaryLabel}>Principal</Text>}
                  </View>
                </View>
                {activating ? <ActivityIndicator size="small" color={colors.primary.green} /> : <MaterialIcons name={active ? 'check-circle' : 'chevron-right'} size={21} color={active ? colors.primary.green : '#D0DCE2'} />}
              </TouchableOpacity>;
            })}
          </View>}
          {!s.loading && s.tenants.length === 0 && !publicMode && <Text style={[styles.selectorSubtitle, styles.flex]}>{offline ? 'Conéctate para recuperar tus tenants.' : 'Sin tenants asignados. Consulta al administrador.'}</Text>}
          <View style={styles.selectorFooter}>
            <Text style={[styles.selectorSubtitle, styles.flex]}>{offline ? 'Sin Internet · consulta local' : s.collabBusy ? 'Colaboración en curso' : s.isSyncing ? 'Envío en curso' : publicMode ? 'Sesión de pruebas' : 'El principal se usa al iniciar sesión'}</Text>
            {activeTenant && !activeTenant.isPrimary && !publicMode && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Usar tenant activo como principal" disabled={!canManage} style={[styles.principalButton, !canManage && styles.disabled]} onPress={() => void s.makePrimary(activeTenant)}>{s.operation?.type === 'primary' ? <ActivityIndicator size="small" color={colors.primary.green} /> : <Text style={styles.principalText}>Hacer principal</Text>}</TouchableOpacity>}
            {activeTenant && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ir al inicio del tenant" style={styles.homeButton} onPress={() => navigation.navigate('Inicio')}><MaterialIcons name="arrow-forward" size={20} color={colors.primary.green} /></TouchableOpacity>}
          </View>
        </View>
        {publicMode ? <View style={styles.notice}><Text style={styles.noticeText}>Sesión temporal. El tenant de pruebas permanece bloqueado.</Text></View> : <>
          <View style={styles.card}>
            <View style={styles.preparationHeading}><Text style={styles.rowTitle}>Trabajo sin conexión</Text>{s.overviewLoading ? <ActivityIndicator size="small" color={colors.primary.dark} /> : <Text style={[styles.status, ready && styles.readyStatus]}>{preparing ? 'Preparando' : ready ? 'Comprobado' : overview?.preparation ? 'Revisar' : 'Por preparar'}</Text>}</View>
            <View style={styles.metrics}>
              <View style={styles.metric}><Text style={styles.metricValue}>{count(overview?.counts.inventoryTrees)}</Text><Text style={styles.secondary}>Árboles locales</Text></View>
              <View style={styles.metric}><Text style={styles.metricValue}>{count(overview?.counts.localPending)}</Text><Text style={styles.secondary}>Pendientes</Text></View>
              <View style={styles.metric}><Text style={styles.metricValue}>{count(overview?.counts.drafts)}</Text><Text style={styles.secondary}>Borradores</Text></View>
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !canPrepare }} disabled={!canPrepare} style={[styles.primaryButton, !canPrepare && styles.disabled]} onPress={() => activeTenant && void s.prepare(activeTenant)}>
              {preparing ? <ActivityIndicator size="small" color={colors.primary.dark} /> : <MaterialIcons name="download-for-offline" size={20} color={colors.primary.dark} />}<Text style={styles.primaryText}>{preparing ? 'Preparando…' : overview?.preparation ? 'Actualizar para campo' : 'Descargar para campo'}</Text>
            </TouchableOpacity>
            <TenantPreparationProgressView progress={s.progress} />
            {(s.collabBusy || s.isSyncing || offline) && <Text style={styles.hint}>{s.collabBusy ? 'Finaliza la colaboración antes de cambiar o descargar.' : s.isSyncing ? 'Espera a que termine el envío de registros.' : 'La descarga necesita Internet.'}</Text>}
          </View>
          <View style={styles.card}>
            <View style={styles.syncRow}><View style={styles.flex}><Text style={styles.rowTitle}>Envío automático</Text><Text style={styles.secondary}>Por Wi-Fi o datos móviles</Text></View><Switch accessibilityLabel="Envío automático de registros" value={s.autoSync} disabled={s.savingSync || !!s.operation || preparing} onValueChange={value => void s.changeAutoSync(value)} trackColor={{ false: '#CCD7D3', true: colors.primary.green }} thumbColor={s.autoSync ? colors.primary.dark : '#FFFFFF'} ios_backgroundColor="#CCD7D3" /></View>
            <TouchableOpacity accessibilityRole="button" style={styles.linkRow} onPress={() => navigation.navigate('MyRecords', { initialTab: 'pending' })}><Text style={styles.actionText}>Revisar pendientes{overview?.counts.localPending != null ? ` (${count(overview.counts.localPending)})` : ''}</Text><MaterialIcons name="chevron-right" size={20} color={colors.primary.dark} /></TouchableOpacity>
          </View>
          {section('resources', 'offline-pin', 'Recursos sin conexión', overview?.preparation ? `Preparación: ${formatSettingsDate(overview.preparation.preparedAt)}` : 'Mapa, catálogos y última descarga', <>
            {row('map', 'Mapa', overview ? `${mapLabels[overview.map.status]}${overview.map.sizeBytes == null ? '' : ` · ${formatSettingsBytes(overview.map.sizeBytes)}`}` : 'Sin comprobar', overview?.map.available)}
            {row('forest', 'Inventario', overview?.localReady ? 'Versión local comprobada' : 'Preparación pendiente de comprobar', overview?.localReady)}
            {row('menu-book', 'Catálogos', `${count(overview?.counts.species)} especies · ${count(overview?.counts.families)} familias compartidas`)}
            {row('place', 'Sitios del tenant', count(overview?.counts.sites))}
            {row('photo-library', 'Árboles con fotos pendientes', count(overview?.counts.pendingPhotos))}
            <Text style={styles.hint}>Conteos de este tenant en este dispositivo. La descarga conserva el mapa del tenant preparado; otros estilos pueden necesitar Internet.</Text>
            {!!overview?.issues.length && <Text style={styles.warning}>Hay recursos sin comprobar. Actualiza esta pantalla.</Text>}
          </>)}
        </>}
        {section('device', 'phonelink-setup', 'Permisos y almacenamiento', `${s.location?.granted ? 'GPS permitido' : 'Revisar GPS'} · ${formatSettingsBytes(s.freeSpace)} libres`, <>
          {permission('location', 'Ubicación', 'my-location')}{permission('camera', 'Cámara', 'photo-camera')}
          {row('storage', 'Espacio libre del dispositivo', formatSettingsBytes(s.freeSpace))}
          <Text style={styles.hint}>Los permisos solo cambian cuando lo solicitas. La colaboración P2P necesita la misma red local.</Text>
        </>)}
      </View>
    </ScrollView>
  </View>;
}
