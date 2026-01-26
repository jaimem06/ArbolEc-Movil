import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ImageBackground, useWindowDimensions, ActivityIndicator } from 'react-native';
import { SuccessAlert, ErrorAlert, WarningAlert, ConfirmationAlert, showAlert } from '@components/Alerts';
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

import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { saveLocalTree } from './data/localTreeService';
import { submitFullRegistration } from './data/registerService';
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

  const [selectedLocation, setSelectedLocation] = useState<[number, number] | null>(null);
  // Estados para alertas personalizadas
  // (ya declarados, eliminar duplicados)
  // Estados para alertas personalizadas
  const [errorAlert, setErrorAlert] = useState<string | null>(null);
  const [successAlert, setSuccessAlert] = useState<{ title: string; message: string } | null>(null);
  const [confirmRegister, setConfirmRegister] = useState(false);
  const [mapVisible, setMapVisible] = useState(false);

  const handleRegister = async () => {
    setIsSubmitting(true);
    console.log('=== INICIO DE REGISTRO DE ÁRBOL ===');
    console.log('Form Data:', JSON.stringify(form, null, 2));

    try {
      const isOnline = await hasInternetConnection();
      console.log('Conexión a internet:', isOnline);

      if (isOnline) {
        console.log('Iniciando registro en servidor...');
        console.log('especieId:', form.especieId);
        console.log('parroquiaId:', form.parroquiaId);
        console.log('familiaId:', form.familiaId);
        console.log('nombreComunId:', form.nombreComunId);

        try {
          const result = await submitFullRegistration(form);
          console.log('Resultado del registro:', result);
          setSuccessAlert({ title: 'Éxito', message: result });
        } catch (apiError: any) {
          console.error('Error de API:', apiError);
          console.error('Mensaje de error:', apiError.message);
          // Server failed, save locally
          await saveLocalTree(form);
          setSuccessAlert({
            title: 'Guardado Localmente',
            message: `Error del servidor: ${apiError.message}. El árbol se sincronizará cuando haya conexión.`
          });
        }
      } else {
        console.log('Sin conexión, guardando localmente...');
        // No connection, save locally
        await saveLocalTree(form);
        setSuccessAlert({ title: 'Guardado Localmente', message: 'Sin conexión a internet. El árbol se sincronizará cuando haya conexión.' });
      }
    } catch (error: any) {
      console.error('Error general:', error);
      console.error('Stack:', error.stack);
      setErrorAlert(`No se pudo guardar el árbol: ${error.message}`);
    } finally {
      setIsSubmitting(false);
      setConfirmRegister(false);
      console.log('=== FIN DE REGISTRO DE ÁRBOL ===');
    }
  };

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
    if (status !== 'granted') { setErrorAlert('Permiso de ubicación denegado'); return; }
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
      setErrorAlert('Se necesita permiso para acceder a la cámara.');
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
      setErrorAlert('Se necesita permiso para acceder a la galería.');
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
      setSuccessAlert({ title: 'Borrador Guardado', message: 'Los datos se han guardado localmente.' });
    } catch (error) {
      console.error('Error saving draft:', error);
      setErrorAlert('No se pudo guardar el borrador.');
    }
  };

  const handleSubmit = () => {
    const requiredFields: { key: string; label: string }[] = [
      { key: 'familia', label: 'Familia' },
      { key: 'especie', label: 'Especie' },
      { key: 'nombreComun', label: 'Nombre común' },
      { key: 'colector', label: 'Colector' },
      { key: 'lat', label: 'Latitud' },
      { key: 'lng', label: 'Longitud' },
      { key: 'parroquia', label: 'Parroquia' },
      { key: 'tipoSitio', label: 'Tipo de sitio' },
      { key: 'sitio', label: 'Sitio' },
      { key: 'alturaTotal', label: 'Altura total' },
      { key: 'circunferencia', label: 'Circunferencia' },
      { key: 'diametro', label: 'Diámetro' },
      { key: 'alturaComercial', label: 'Altura comercial' },
      { key: 'copaNS', label: 'Copa N-S' },
      { key: 'copaEO', label: 'Copa E-O' },
      { key: 'follaje', label: 'Follaje' },
      { key: 'madurez', label: 'Madurez' },
      { key: 'floracion', label: 'Floración' },
      { key: 'fructificacion', label: 'Fructificación' },
      { key: 'rectitud', label: 'Rectitud' },
      { key: 'espacioCrec', label: 'Espacio de crecimiento' },
    ];

    const missing = requiredFields.filter(({ key }) => {
      const v = (form as any)[key];
      if (v === null || v === undefined) return true;
      if (typeof v === 'string') return v.toString().trim() === '';
      if (Array.isArray(v)) return v.length === 0;
      return false;
    }).map(f => f.label);

    if (missing.length > 0) {
      showAlert({
        title: 'Datos incompletos',
        message: `Faltan campos obligatorios: ${missing.join(', ')}`,
        variant: 'warning',
      });
      return;
    }

    setConfirmRegister(true);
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

      {/* Alerta de Error de cámara */}
      <ErrorAlert
        visible={cameraErrorAlert}
        title="Error"
        message="El módulo de cámara no está disponible. Asegúrate de haber reconstruido tu app de desarrollo después de instalar expo-image-picker."
        onClose={() => setCameraErrorAlert(false)}
      />
      {/* Alerta de error general */}
      {errorAlert && (
        <ErrorAlert
          visible={!!errorAlert}
          title="Error"
          message={errorAlert}
          onClose={() => setErrorAlert(null)}
        />
      )}
      {/* Alerta de éxito */}
      {successAlert && (
        <SuccessAlert
          visible={!!successAlert}
          title={successAlert.title}
          message={successAlert.message}
          onClose={() => {
            setSuccessAlert(null);
            if (successAlert.title === 'Éxito' || successAlert.title === 'Guardado Localmente') {
              navigation.navigate('MyRecords');
            }
          }}
        />
      )}
      {/* Confirmación de registro */}
      {confirmRegister && (
        <ConfirmationAlert
          visible={confirmRegister}
          title="Confirmar Registro"
          message="¿Estás seguro de que deseas registrar este árbol con los datos proporcionados?"
          onCancel={() => setConfirmRegister(false)}
          onConfirm={handleRegister}
          cancelText="Cancelar"
          confirmText="Sí, Registrar"
          variant="warning"
        />
      )}
    </ImageBackground>
  );
}
