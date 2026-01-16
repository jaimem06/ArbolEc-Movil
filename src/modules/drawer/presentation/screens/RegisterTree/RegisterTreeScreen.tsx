import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ImageBackground, useWindowDimensions, Alert, ActivityIndicator } from 'react-native';
import HeaderBar from './components/HeaderBar';
import Stepper from './components/Stepper';
import SelectModal from './components/SelectModal';
import MapModal from './components/MapModal';
import FooterActions from './components/FooterActions';
import StepGeneral from './steps/StepGeneral';
import StepLocation from './steps/StepLocation';
import StepAdvanceMeasurement from './steps/StepAdvanceMeasurement';
import StepPhytosanitary from './steps/StepPhytosanitary';
import StepRisks from './steps/StepRisks';
import StepReview from './steps/StepReview';
import { spacing, globalComponentStyles, colors } from '@styles/theme';
import { RegisterTreeForm, PickerState } from './types';
import { useNestedSetter } from './useNestedSetter';
import { ErrorAlert } from '@components/Alerts';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { saveLocalTree } from './data/localTreeService';
import { registerTree } from '../TreeList/data/TreeApiService';
import { hasInternetConnection } from '../../../../../utils/networkService';
import { useScreenDimensions } from '../../hooks/useScreenDimensions';

const backgroundImage = require('@assets/backgrounds/screen_register.png');

export default function RegisterTreeScreen({ navigation, onToggleDrawer }: any) {
  const { isTablet } = useScreenDimensions();
  const [step, setStep] = useState(0);
  const total = 6;

  const [form, setForm] = useState<RegisterTreeForm>({
    familia: '', especie: '', nombreComun: '', parroquia: '', tipoSitio: '', sitio: '', seccion: '', acronimo: '',
    estadoActual: 'Vivo', estadoRegistro: 'No verificado', colector: '', comentario: '',
    photoUris: [],
    // IDs internos para cascadas
    familiaId: undefined, especieId: undefined, nombreComunId: undefined, parroquiaId: undefined,
    altitud: '', lat: '', lng: '', circunferencia: '', diametro: '', alturaTotal: '',
    alturaComercial: '', copaNS: '', copaEO: '', follaje: '', madurez: '', floracion: '', fructificacion: '',
    rectitud: '', espacioCrec: '',
    fitosanitario: { raiz: '', fuste: '', corteza: '', ramas: '', hojas: '', cima: '', copa: '' },
    tipoEnfermedad: '', enfermedades: '', ubicEnfermedades: '', plagas: '', ubicPlagas: '', problemasFisicos: '',
    riesgos: { caida: '', construcciones: '', circulacion: '', redesAereas: '', danoRaices: '', otros: '' },
    acciones: '',
  });

  const setF = useNestedSetter(setForm);

  const next = () => setStep(s => Math.min(s + 1, total - 1));
  const prev = () => setStep(s => Math.max(s - 1, 0));

  // Alerta de error de cámara
  const [cameraErrorAlert, setCameraErrorAlert] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Picker modal
  const [picker, setPicker] = useState<PickerState>({ open: false });

  // Mapa
  const [selectedLocation, setSelectedLocation] = useState<[number, number] | null>(null);
  const [mapVisible, setMapVisible] = useState(false);

  const confirmMapLocation = (center?: [number, number]): void => {
    if (center) {
      setF('lat', String(center[1]).substring(0, 24));
      setF('lng', String(center[0]).substring(0, 24));
      setSelectedLocation(center);
    }
    setMapVisible(false);
  };

  const getCurrentLocation = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') { alert('Permiso de ubicación denegado'); return; }
    const { coords } = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.BestForNavigation, // Mejor precisión para obtener altitud
    });

    // Limitar coordenadas a 15 caracteres
    const limitedLat = String(coords.latitude).substring(0, 24);
    const limitedLng = String(coords.longitude).substring(0, 24);
    const altitude = coords.altitude !== null ? String(Math.round(coords.altitude)) : '';

    setF('lat', limitedLat);
    setF('lng', limitedLng);
    setF('altitud', altitude);
    setSelectedLocation([parseFloat(limitedLng), parseFloat(limitedLat)]);
  };

  const handleTakePhoto = async () => {
    // Verificar si el módulo nativo está disponible
    if (!ImagePicker.launchCameraAsync) {
      setCameraErrorAlert(true);
      return;
    }

    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      alert('Se necesita permiso para acceder a la cámara.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.5,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      setForm(prev => ({ ...prev, photoUris: [...(prev.photoUris || []), result.assets[0].uri] }));
    }
  };

  const handleDeletePhoto = (uri: string) => {
    setForm(prev => ({ ...prev, photoUris: (prev.photoUris || []).filter(item => item !== uri) }));
  };

  const handlePickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permiso Denegado', 'Se necesita permiso para acceder a la galería.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.5,
      allowsMultipleSelection: true,
      selectionLimit: 5,
    });
    if (!result.canceled && result.assets && result.assets.length > 0) {
      const newUris = result.assets.map(asset => asset.uri);
      setForm(prev => ({ ...prev, photoUris: [...(prev.photoUris || []), ...newUris] }));
    }
  };

  const handleSaveDraft = async () => {
    try {
      await saveLocalTree(form);
      Alert.alert('Borrador Guardado', 'Los datos se han guardado localmente.');
    } catch (error) {
      console.error('Error saving draft:', error);
      Alert.alert('Error', 'No se pudo guardar el borrador.');
    }
  };

  const handleSubmit = () => {
    Alert.alert(
      "Confirmar Registro",
      "¿Estás seguro de que deseas registrar este árbol con los datos proporcionados?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Sí, Registrar",
          onPress: async () => {
            setIsSubmitting(true);
            try {
              const isOnline = await hasInternetConnection();
              
              if (isOnline) {
                // Try to register on server first
                const result = await registerTree(form);
                
                if (result.success) {
                  Alert.alert("Éxito", "Árbol registrado correctamente en el servidor.", [
                    { text: "OK", onPress: () => navigation.navigate('MyRecords') }
                  ]);
                } else {
                  // Server failed, save locally
                  await saveLocalTree(form);
                  Alert.alert(
                    "Guardado Localmente",
                    `${result.message} El árbol se sincronizará cuando haya conexión.`,
                    [{ text: "OK", onPress: () => navigation.navigate('MyRecords') }]
                  );
                }
              } else {
                // No connection, save locally
                await saveLocalTree(form);
                Alert.alert(
                  "Guardado Localmente",
                  "Sin conexión a internet. El árbol se sincronizará cuando haya conexión.",
                  [{ text: "OK", onPress: () => navigation.navigate('MyRecords') }]
                );
              }
            } catch (error) {
              console.error(error);
              Alert.alert("Error", "No se pudo guardar el árbol. Verifica los datos obligatorios.");
            } finally {
              setIsSubmitting(false);
            }
          }
        }
      ]
    );
  };

  // Tabs del paso 3
  const [tab, setTab] = useState(0);

  // Altura dinámica del footer:
  const { height } = useWindowDimensions();
  const footerHeight = height < 700 ? 60 : 70;

  return (
    <ImageBackground source={backgroundImage} style={globalComponentStyles.container} resizeMode="cover">
      <HeaderBar onMenu={onToggleDrawer} onBack={() => navigation.goBack()} title="Registro de Árbol" />
      <Stepper step={step} total={total} />

      <ScrollView
        style={{
          flex: 1,
          width: '100%',
          maxWidth: isTablet ? '90%' : 800,
          alignSelf: 'center',
          marginTop: isTablet ? spacing.lg : 0,
          marginBottom: isTablet ? footerHeight + spacing.lg : footerHeight,
        }}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.lg, paddingBottom: spacing.lg }}>
        {step === 0 && (
          <StepLocation
            form={form}
            setF={(k: string, v: any) => { setF(k, v); if (k === 'lat' || k === 'lng') { const lat = parseFloat(k === 'lat' ? v : form.lat); const lng = parseFloat(k === 'lng' ? v : form.lng); if (!isNaN(lat) && !isNaN(lng)) setSelectedLocation([lng, lat]); } }}
            setPicker={setPicker}
            selectedLocation={selectedLocation}
            setMapVisible={setMapVisible}
            getCurrentLocation={getCurrentLocation}
          />
        )}
        {step === 1 && <StepGeneral form={form} setPicker={setPicker} setF={setF} onTakePhoto={handleTakePhoto} onPickImage={handlePickImage} onDeletePhoto={handleDeletePhoto} />}
        {step === 2 && (
          <StepAdvanceMeasurement form={form} setF={setF} setPicker={setPicker} />
        )}
        {step === 3 && (
          <StepPhytosanitary form={form} setF={setF} setPicker={setPicker} />
        )}
        {step === 4 && (
          <StepRisks form={form} setF={setF} setPicker={setPicker} />
        )}
        {step === 5 && (
          <StepReview form={form} />
        )}
      </ScrollView>

      {/* Footer con acciones */}
      <FooterActions
        step={step}
        totalSteps={total}
        onPrevious={prev}
        onNext={next}
        onSaveDraft={handleSaveDraft}
        onSubmit={handleSubmit}
      />

      {/* Modales reutilizables */}
      <SelectModal picker={picker} setPicker={setPicker} setForm={setForm} form={form} />
      <MapModal
        visible={mapVisible}
        onClose={() => setMapVisible(false)}
        selectedLocation={selectedLocation}
        onConfirm={confirmMapLocation}
        form={form}
      />

      {/* Alerta de Error */}
      <ErrorAlert
        visible={cameraErrorAlert}
        title="Error"
        message="El módulo de cámara no está disponible. Asegúrate de haber reconstruido tu app de desarrollo después de instalar expo-image-picker."
        onClose={() => setCameraErrorAlert(false)}
      />
    </ImageBackground>
  );
}
