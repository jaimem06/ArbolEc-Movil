import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert } from 'react-native';
import HeaderBar from './components/HeaderBar';
import Stepper from './components/Stepper';
import SelectModal from './components/SelectModal';
import MapModal from './components/MapModal';
import StepGeneral from './steps/StepGeneral';
import StepLocation from './steps/StepLocation';
import StepHealthRisks from './steps/StepHealthRisks';
import { colors, spacing, globalComponentStyles } from '@styles/theme';
import { RegisterTreeForm, PickerState } from './types';
import { useNestedSetter } from './useNestedSetter';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';

export default function RegisterTreeScreen({ navigation, onToggleDrawer }: any) {
  const [step, setStep] = useState(0);
  const total = 3;

  const [form, setForm] = useState<RegisterTreeForm>({
    familia:'', especie:'', nombreComun:'', parroquia:'', tipoSitio:'', sitio:'', seccion:'', acronimo:'',
    estadoActual:'Vivo', estadoRegistro:'No verificado', colector:'', comentario:'',
    photoUris: [],
    // IDs internos para cascadas
    familiaId: undefined, especieId: undefined, nombreComunId: undefined, parroquiaId: undefined,
    altitud:'', lat:'', lng:'', circunferencia:'', diametro:'', alturaTotal:'',
    alturaComercial:'', copaNS:'', copaEO:'', follaje:'', madurez:'', floracion:'', fructificacion:'',
    rectitud:'', espacioCrec:'',
    fitosanitario:{ raiz:'', fuste:'', corteza:'', ramas:'', hojas:'', cima:'', copa:'' },
    enfermedades:'', ubicEnfermedades:'', plagas:'', ubicPlagas:'', problemasFisicos:'',
    riesgos:{ caida:'', construcciones:'', circulacion:'', redesAereas:'', danoRaices:'', otros:'' },
    acciones:'',
  });

  const setF = useNestedSetter(setForm);

  const next = () => setStep(s => Math.min(s+1, total-1));
  const prev = () => setStep(s => Math.max(s-1, 0));

  // Picker modal
  const [picker, setPicker] = useState<PickerState>({ open:false });

  // Mapa
  const [selectedLocation, setSelectedLocation] = useState<[number, number] | null>(null);
  const [mapVisible, setMapVisible] = useState(false);

  const confirmMapLocation = (): void => {
    // usa coords existentes o valores manuales
    const lat = selectedLocation ? selectedLocation[1] : parseFloat(form.lat) || -0.2298;
    const lng = selectedLocation ? selectedLocation[0] : parseFloat(form.lng) || -78.5249;
    setF('lat', String(lat));
    setF('lng', String(lng));
    setMapVisible(false);
  };

  const getCurrentLocation = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') { alert('Permiso de ubicación denegado'); return; }
    const { coords } = await Location.getCurrentPositionAsync({});
    setF('lat', String(coords.latitude));
    setF('lng', String(coords.longitude));
    setSelectedLocation([coords.longitude, coords.latitude]);
  };

  const handleTakePhoto = async () => {
    // Verificar si el módulo nativo está disponible
    if (!ImagePicker.launchCameraAsync) {
      Alert.alert(
        'Error',
        'El módulo de cámara no está disponible. Asegúrate de haber reconstruido tu app de desarrollo después de instalar expo-image-picker.'
      );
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

  // Tabs del paso 3
  const [tab, setTab] = useState(0);

  return (
    <View style={globalComponentStyles.container}>
      <HeaderBar onMenu={onToggleDrawer} onBack={()=>navigation.goBack()} title="Registro de Árbol" />
      <Stepper step={step} total={total} />

      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.lg }}>
        {step===0 && <StepGeneral form={form} setPicker={setPicker} setF={setF} onTakePhoto={handleTakePhoto} onDeletePhoto={handleDeletePhoto} />}
        {step===1 && (
          <StepLocation
            form={form}
            setF={(k:string,v:any)=>{ setF(k,v); if(k==='lat'||k==='lng'){ const lat=parseFloat(k==='lat'?v:form.lat); const lng=parseFloat(k==='lng'?v:form.lng); if(!isNaN(lat)&&!isNaN(lng)) setSelectedLocation([lng,lat]); } }}
            setPicker={setPicker}
            selectedLocation={selectedLocation}
            setMapVisible={setMapVisible}
            getCurrentLocation={getCurrentLocation}
          />
        )}
        {step===2 && (
          <StepHealthRisks form={form} setF={setF} picker={picker} setPicker={setPicker} tab={tab} setTab={setTab} />
        )}

        <View style={{ height: spacing['4xl'] }} />
      </ScrollView>

      {/* Footer fijo */}
      <View style={{ position:'absolute', left:0, right:0, bottom:0, backgroundColor: '#00000066', padding: spacing.md}}>
        <View style={{ flexDirection:'row', gap: spacing.md }}>
          <TouchableOpacity onPress={()=>{/* guardar draft */}} style={[globalComponentStyles.primaryButton, { flex:1, backgroundColor: colors.background.primary }]}>
            <Text style={globalComponentStyles.primaryButtonText}>Guardar borrador</Text>
          </TouchableOpacity>
          {step>0 && (
            <TouchableOpacity onPress={prev} style={[globalComponentStyles.primaryButton, { flex:1 }]}>
              <Text style={globalComponentStyles.primaryButtonText}>Anterior</Text>
            </TouchableOpacity>
          )}
          {step<total-1 ? (
            <TouchableOpacity onPress={next} style={[globalComponentStyles.primaryButton, { flex:1, backgroundColor: colors.primary.green }]}>
              <Text style={{ ...globalComponentStyles.primaryButtonText, color: colors.primary.dark }}>Siguiente</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={()=>{/* submit */}} style={[globalComponentStyles.primaryButton, { flex:1, backgroundColor: colors.primary.green }]}>
              <Text style={{ ...globalComponentStyles.primaryButtonText, color: colors.primary.dark }}>Registrar</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Modales reutilizables */}
      <SelectModal picker={picker} setPicker={setPicker} setForm={setForm} />
      <MapModal
        visible={mapVisible}
        onClose={()=>setMapVisible(false)}
        selectedLocation={selectedLocation}
        onConfirm={confirmMapLocation}
        form={form}
      />
    </View>
  );
}
