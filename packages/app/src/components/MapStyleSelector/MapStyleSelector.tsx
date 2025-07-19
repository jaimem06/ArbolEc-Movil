import React, { useState, Dispatch, SetStateAction } from 'react';
import { View, TouchableOpacity, Text, Modal, Pressable, Animated, Easing } from 'react-native';
import MapboxGL, { StyleURL } from '@rnmapbox/maps';
import { MaterialIcons } from '@expo/vector-icons';
import { styles } from './MapStyleSelectorStyles';

type MapStyleSelectorProps = {
  mapStyle: StyleURL;
  setMapStyle: Dispatch<SetStateAction<StyleURL>>;
};

const mapStyles = [
  { label: 'Noche', value: MapboxGL.StyleURL.Dark },
  { label: 'Satélite', value: MapboxGL.StyleURL.SatelliteStreet },
  { label: 'Calles', value: MapboxGL.StyleURL.Street },
];

export default function MapStyleSelector({ mapStyle, setMapStyle }: MapStyleSelectorProps) {
  const [modalVisible, setModalVisible] = useState(false);
  const [fadeAnim] = useState(new Animated.Value(0));
  const [slideAnim] = useState(new Animated.Value(10));

  const openModal = () => {
    setModalVisible(true);
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
        easing: Easing.out(Easing.ease),
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
        easing: Easing.out(Easing.ease),
      }),
    ]).start();
  };

  const closeModal = () => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 120,
        useNativeDriver: true,
        easing: Easing.in(Easing.ease),
      }),
      Animated.timing(slideAnim, {
        toValue: 10,
        duration: 120,
        useNativeDriver: true,
        easing: Easing.in(Easing.ease),
      }),
    ]).start(() => setModalVisible(false));
  };

  const currentLabel = mapStyles.find(opt => opt.value === mapStyle)?.label || 'Capa';

  return (
    <View style={styles.fabContainer}>
      <TouchableOpacity
        style={styles.fabButton}
        onPress={openModal}
        accessibilityLabel="Seleccionar tipo de capa"
      >
        <MaterialIcons name="layers" size={20} color="#A0E67E" />
      </TouchableOpacity>
      <Modal
        transparent
        visible={modalVisible}
        animationType="none"
        onRequestClose={closeModal}
      >
        <Pressable style={styles.modalOverlay} onPress={closeModal}>
          <Animated.View
            style={[
              styles.modalContent,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            {mapStyles.map(opt => (
              <TouchableOpacity
                key={opt.value}
                style={[
                  styles.option,
                  mapStyle === opt.value && styles.selectedOption
                ]}
                onPress={() => {
                  setMapStyle(opt.value);
                  closeModal();
                }}
              >
                <Text style={[
                  styles.optionText,
                  mapStyle === opt.value && styles.selectedOptionText
                ]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </Animated.View>
        </Pressable>
      </Modal>
    </View>
  );
}
