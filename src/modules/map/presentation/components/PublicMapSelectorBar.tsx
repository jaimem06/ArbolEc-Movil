import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

import type {
  PublicCantonOption,
  PublicCountryOption,
  PublicTenantOption,
} from '@modules/map/data/publicMapSelectorService';
import { isPublicMapTabletWidth } from '@modules/map/presentation/utils/publicMapControlsLayout';
import { createResponsiveStyles, styles } from './PublicMapSelectorBar.styles';

type SelectorMenu = 'country' | 'canton' | 'tenant';

type ListItem =
  | { type: 'country'; key: string; title: string; subtitle?: string; data: PublicCountryOption }
  | { type: 'canton'; key: string; title: string; subtitle?: string; data: PublicCantonOption }
  | { type: 'tenant'; key: string; title: string; subtitle?: string; data: PublicTenantOption | null };

interface PublicMapSelectorBarProps {
  countries: PublicCountryOption[];
  cantons: PublicCantonOption[];
  tenants: PublicTenantOption[];
  selectedCountryIso2?: string | null;
  selectedCantonSlug?: string | null;
  selectedTenantSlug?: string | null;
  loading?: boolean;
  offline?: boolean;
  retrying?: boolean;
  onSelectCountry: (country: PublicCountryOption) => void;
  onSelectCanton: (canton: PublicCantonOption) => void;
  onSelectTenant: (tenant: PublicTenantOption | null) => void;
  onRetryConnection?: () => void;
}

const getCountryLabel = (country?: PublicCountryOption | null): string =>
  country?.name || country?.iso2 || 'País';

const getCantonLabel = (canton?: PublicCantonOption | null): string =>
  canton?.name || 'Cantón';

const getTenantLabel = (tenant?: PublicTenantOption | null): string =>
  tenant?.name || 'Todos';

export default function PublicMapSelectorBar({
  countries,
  cantons,
  tenants,
  selectedCountryIso2,
  selectedCantonSlug,
  selectedTenantSlug,
  loading = false,
  offline = false,
  retrying = false,
  onSelectCountry,
  onSelectCanton,
  onSelectTenant,
  onRetryConnection,
}: PublicMapSelectorBarProps) {
  const [activeMenu, setActiveMenu] = useState<SelectorMenu | null>(null);
  const { width } = useWindowDimensions();
  const responsiveStyles = useMemo(() => createResponsiveStyles(width), [width]);
  const isTablet = isPublicMapTabletWidth(width);
  const selectorIconSize = isTablet ? 20 : 16;
  const expandIconSize = isTablet ? 22 : 18;
  const statusIconSize = isTablet ? 18 : 16;
  const checkIconSize = isTablet ? 22 : 20;

  const selectedCountry = useMemo(
    () => countries.find(country => country.iso2 === selectedCountryIso2) ?? null,
    [countries, selectedCountryIso2]
  );
  const selectedCanton = useMemo(
    () => cantons.find(canton => canton.slug === selectedCantonSlug) ?? null,
    [cantons, selectedCantonSlug]
  );
  const selectedTenant = useMemo(
    () => tenants.find(tenant => tenant.slug === selectedTenantSlug) ?? null,
    [tenants, selectedTenantSlug]
  );
  const countryLabel = selectedCountry
    ? getCountryLabel(selectedCountry)
    : selectedCountryIso2 ?? 'País';
  const cantonLabel = selectedCanton
    ? getCantonLabel(selectedCanton)
    : selectedCantonSlug === 'loja'
      ? 'Loja'
      : 'Cantón';

  const modalTitle = useMemo(() => {
    if (activeMenu === 'country') return 'País';
    if (activeMenu === 'canton') return 'Cantón';
    return 'Tenant';
  }, [activeMenu]);

  const modalItems = useMemo<ListItem[]>(() => {
    if (activeMenu === 'country') {
      return countries.map(country => ({
        type: 'country',
        key: country.iso2,
        title: getCountryLabel(country),
        subtitle: country.iso2,
        data: country,
      }));
    }

    if (activeMenu === 'canton') {
      return cantons.map(canton => ({
        type: 'canton',
        key: canton.slug,
        title: canton.name,
        subtitle: canton.countryLabelN2 ?? canton.countryIso2 ?? undefined,
        data: canton,
      }));
    }

    if (activeMenu === 'tenant') {
      return [
        {
          type: 'tenant',
          key: 'all-tenants',
          title: 'Todos',
          subtitle: selectedCanton?.name,
          data: null,
        },
        ...tenants.map(tenant => ({
          type: 'tenant' as const,
          key: tenant.slug,
          title: tenant.name,
          subtitle: tenant.fullName && tenant.fullName !== tenant.name ? tenant.fullName : undefined,
          data: tenant,
        })),
      ];
    }

    return [];
  }, [activeMenu, cantons, countries, selectedCanton?.name, tenants]);

  const handleSelect = (item: ListItem) => {
    if (item.type === 'country') onSelectCountry(item.data);
    if (item.type === 'canton') onSelectCanton(item.data);
    if (item.type === 'tenant') onSelectTenant(item.data);
    setActiveMenu(null);
  };

  const isSelectedItem = (item: ListItem): boolean => {
    if (item.type === 'country') return item.data.iso2 === selectedCountryIso2;
    if (item.type === 'canton') return item.data.slug === selectedCantonSlug;
    if (item.type === 'tenant') return (item.data?.slug ?? null) === (selectedTenantSlug ?? null);
    return false;
  };

  const renderChip = (
    menu: SelectorMenu,
    iconName: keyof typeof MaterialIcons.glyphMap,
    label: string,
    disabled = false,
  ) => (
    <TouchableOpacity
      style={[styles.chip, responsiveStyles.chip, disabled && styles.chipDisabled]}
      onPress={() => setActiveMenu(menu)}
      activeOpacity={0.85}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`Cambiar ${menu}`}
    >
      <MaterialIcons name={iconName} size={selectorIconSize} color="#A0E67E" />
      <Text style={[styles.chipText, responsiveStyles.chipText]} numberOfLines={1}>{label}</Text>
      <MaterialIcons name="expand-more" size={expandIconSize} color="#DDEDD4" />
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, responsiveStyles.container]} pointerEvents="box-none">
      <View style={[styles.selectorRow, responsiveStyles.selectorRow]}>
        {renderChip('country', 'public', loading ? 'Cargando' : countryLabel, loading)}
        {renderChip('canton', 'location-city', cantonLabel, loading || cantons.length === 0)}
        {renderChip('tenant', 'business', getTenantLabel(selectedTenant), loading || !selectedCanton)}
      </View>

      {offline && (
        <View style={[styles.offlineChip, responsiveStyles.offlineChip]}>
          <MaterialIcons name="wifi-off" size={statusIconSize} color="#FFD166" />
          <Text style={[styles.offlineText, responsiveStyles.offlineText]} numberOfLines={2}>
            Sin conexión: activa Wi-Fi o datos móviles para cargar árboles.
          </Text>
          {!!onRetryConnection && (
            <TouchableOpacity
              style={[
                styles.retryButton,
                responsiveStyles.retryButton,
                retrying && styles.retryButtonDisabled,
              ]}
              onPress={onRetryConnection}
              activeOpacity={0.85}
              disabled={retrying}
              hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Reintentar conexión a internet"
            >
              <MaterialIcons name="refresh" size={statusIconSize} color="#203013" />
              <Text style={[styles.retryButtonText, responsiveStyles.retryButtonText]} numberOfLines={1}>
                Reintentar
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      <Modal
        visible={activeMenu !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveMenu(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setActiveMenu(null)}>
          <Pressable style={[styles.modalContent, responsiveStyles.modalContent]}>
            <Text style={[styles.modalTitle, responsiveStyles.modalTitle]}>{modalTitle}</Text>
            <FlatList
              data={modalItems}
              keyExtractor={item => item.key}
              style={styles.list}
              contentContainerStyle={[styles.listContent, responsiveStyles.listContent]}
              ListEmptyComponent={
                <Text style={[styles.emptyText, responsiveStyles.emptyText]}>
                  No hay opciones disponibles.
                </Text>
              }
              renderItem={({ item }) => {
                const selected = isSelectedItem(item);
                return (
                  <TouchableOpacity
                    style={[
                      styles.listItem,
                      responsiveStyles.listItem,
                      selected && styles.listItemSelected,
                    ]}
                    onPress={() => handleSelect(item)}
                    activeOpacity={0.82}
                  >
                    <View style={styles.listItemTextGroup}>
                      <Text style={[styles.listItemTitle, responsiveStyles.listItemTitle]} numberOfLines={1}>{item.title}</Text>
                      {!!item.subtitle && (
                        <Text style={[styles.listItemSubtitle, responsiveStyles.listItemSubtitle]} numberOfLines={1}>{item.subtitle}</Text>
                      )}
                    </View>
                    {selected && <MaterialIcons name="check" size={checkIconSize} color="#A0E67E" />}
                  </TouchableOpacity>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
