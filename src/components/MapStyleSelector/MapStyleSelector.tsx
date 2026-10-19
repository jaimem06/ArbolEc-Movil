import React, { useState, Dispatch, SetStateAction, useEffect, memo } from 'react';
import { View, TouchableOpacity, Text, Modal, Pressable, Animated, Easing, Dimensions } from 'react-native';
import Mapbox, { StyleURL } from '@rnmapbox/maps';
import { MaterialIcons } from '@expo/vector-icons';
import { styles } from './MapStyleSelectorStyles';
import LightingSelector from '../LightingSelector/LightingSelector';
import {
  MAP_FAB_SLOT,
  getMapFabMetrics,
  getMapFabSizeStyle,
  getMapFabSlotBottom,
  getMapFabSlotStyle,
  useMapFabInsets,
} from '@components/MapComponent/mapFabLayout';

type LightingPreset = 'day' | 'night' | 'dawn' | 'dusk';

type MapStyleSelectorProps = {
  mapStyle: StyleURL;
  setMapStyle: Dispatch<SetStateAction<StyleURL>>;
  lightingPreset: LightingPreset;
  setLightingPreset: Dispatch<SetStateAction<LightingPreset>>;
  /** Oculta el selector de iluminación del 3D (arriba-izquierda), p. ej. mientras se mide. */
  showLightingSelector?: boolean;
};

const mapStyles = [
  {
    label: 'Noche',
    value: Mapbox.StyleURL.Dark,
    icon: 'nightlight-round' as const
  },
  {
    label: 'Satélite',
    value: Mapbox.StyleURL.Satellite,
    icon: 'satellite-alt' as const
  },
  {
    label: 'Calles',
    value: Mapbox.StyleURL.Street,
    icon: 'map' as const
  },
  {
    label: 'Mapa 3D',
    value: ('mapbox://styles/j4ime06/cmhyammdp00gi01schuoo5t3f' as StyleURL),
    icon: 'public' as const
  },
];

const MapStyleSelector = memo(function MapStyleSelector({
  mapStyle,
  setMapStyle,
  lightingPreset,
  setLightingPreset,
  showLightingSelector = true,
}: MapStyleSelectorProps) {
  const [modalVisible, setModalVisible] = useState(false);
  const [fadeAnim] = useState(new Animated.Value(0));
  const [slideAnim] = useState(new Animated.Value(300));
  const [scaleAnim] = useState(new Animated.Value(0.3));
  const [screenData, setScreenData] = useState(Dimensions.get('window'));
  const is3DStyle = mapStyle === ('mapbox://styles/j4ime06/cmhyammdp00gi01schuoo5t3f' as StyleURL);

  useEffect(() => {
    const onChange = (result: { window: any }) => {
      setScreenData(result.window);
    };

    const subscription = Dimensions.addEventListener('change', onChange);
    return () => subscription?.remove();
  }, []);

  const openModal = () => {
    setModalVisible(true);
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
        easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 100,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 100,
        friction: 8,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const closeModal = () => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
        easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
      }),
      Animated.timing(slideAnim, {
        toValue: 300,
        duration: 200,
        useNativeDriver: true,
        easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
      }),
      Animated.timing(scaleAnim, {
        toValue: 0.3,
        duration: 200,
        useNativeDriver: true,
        easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
      }),
    // Guard `finished`: si el desmontaje interrumpe la animación, un setState en el callback
    // dispara "useInsertionEffect must not schedule updates" (crash de logout).
    ]).start(({ finished }) => { if (finished) setModalVisible(false); });
  };

  const currentStyle = mapStyles.find(opt => opt.value === mapStyle);
  const fabInsets = useMapFabInsets();
  const fab = getMapFabMetrics(screenData.width, fabInsets);
  const isTablet = fab.isTablet;
  const isLandscape = screenData.width > screenData.height;
  // El menú se abre justo encima del FAB, alineado al mismo borde derecho de la columna.
  const menuPosition = {
    right: fab.right,
    bottom: getMapFabSlotBottom(MAP_FAB_SLOT.styleSelector, screenData.width, fabInsets) + fab.size + fab.gap,
  };

  return (
    <>
      <View style={[
        styles.fabContainer,
        getMapFabSlotStyle(MAP_FAB_SLOT.styleSelector, screenData.width, fabInsets),
      ]}>
        <TouchableOpacity
          style={[
            styles.fabButton,
            getMapFabSizeStyle(screenData.width),
          ]}
          onPress={openModal}
          accessibilityLabel="Seleccionar estilo de mapa"
          accessibilityHint="Abre el menú para cambiar entre vista nocturna, satélite y calles"
          activeOpacity={0.8}
        >
          <MaterialIcons
            name={currentStyle?.icon || "layers"}
            size={fab.iconSize}
            color="#A0E67E"
          />
        </TouchableOpacity>
      </View>

      {is3DStyle && showLightingSelector && (
        <LightingSelector
          preset={lightingPreset}
          onSelectPreset={setLightingPreset}
        />
      )}

      <Modal
        transparent
        visible={modalVisible}
        animationType="none"
        onRequestClose={closeModal}
        statusBarTranslucent
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={closeModal}
          accessibilityLabel="Cerrar menú de estilos"
        >
          <Animated.View
            style={[
              styles.modalContent,
              isTablet && styles.modalContentTablet,
              isLandscape && styles.modalContentLandscape,
              menuPosition,
              {
                opacity: fadeAnim,
                transform: [
                  { translateY: slideAnim },
                  { scale: scaleAnim }
                ],
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[
                styles.modalTitle,
                isTablet && styles.modalTitleTablet
              ]}>
                Estilo del Mapa
              </Text>
            </View>

            {mapStyles.map((opt, index) => (
              <TouchableOpacity
                key={opt.value}
                style={[
                  styles.option,
                  isTablet && styles.optionTablet,
                  mapStyle === opt.value && styles.selectedOption,
                  index === mapStyles.length - 1 && styles.lastOption
                ]}
                onPress={() => {
                  setMapStyle(opt.value);
                  closeModal();
                }}
                accessibilityLabel={`Cambiar a vista ${opt.label}`}
                accessibilityState={{ selected: mapStyle === opt.value }}
                activeOpacity={0.7}
              >
                <View style={styles.optionContent}>
                  <MaterialIcons
                    name={opt.icon}
                    size={isTablet ? 24 : 18}
                    color={mapStyle === opt.value ? "#2A2A2A" : "#A0E67E"}
                    style={styles.optionIcon}
                  />
                  <Text style={[
                    styles.optionText,
                    isTablet && styles.optionTextTablet,
                    mapStyle === opt.value && styles.selectedOptionText
                  ]}>
                    {opt.label}
                  </Text>
                </View>
                {mapStyle === opt.value && (
                  <MaterialIcons
                    name="check"
                    size={isTablet ? 20 : 16}
                    color="#2A2A2A"
                  />
                )}
              </TouchableOpacity>
            ))}
          </Animated.View>
        </Pressable>
      </Modal>
    </>
  );
});

export default MapStyleSelector;
