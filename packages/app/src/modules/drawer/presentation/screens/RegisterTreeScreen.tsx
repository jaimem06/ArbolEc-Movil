import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, TextInput, Modal, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, globalTextStyles, globalComponentStyles, borderRadius, shadows } from '@styles/theme';
import MapComponent from '@components/MapComponent';
import MapboxGL from '@rnmapbox/maps';
import * as Location from 'expo-location';

// ---------- UI Helpers ----------
const HeaderBar = ({ onMenu, onBack, title }: any) => (
  <SafeAreaView edges={['top']} style={{ backgroundColor: colors.primary.dark }}>
    <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', paddingHorizontal:spacing.lg, paddingVertical:spacing.md }}>
      <TouchableOpacity onPress={onMenu} style={{ padding:spacing.sm, borderRadius:borderRadius.sm, backgroundColor:colors.primary.medium }}>
        <MaterialIcons name="menu" size={22} color={colors.text.primary} />
      </TouchableOpacity>
      <View style={{ flexDirection:'row', alignItems:'center' }}>
        <MaterialIcons name="nature" size={18} color={colors.primary.green} />
        <Text style={[globalTextStyles.heading3, { marginLeft: spacing.sm }]}>{title}</Text>
      </View>
      <TouchableOpacity onPress={onBack}>
        <MaterialIcons name="arrow-back" size={22} color={colors.text.primary} />
      </TouchableOpacity>
    </View>
  </SafeAreaView>
);

const Stepper = ({ step, total }: { step:number; total:number }) => {
  const percent = ((step+1)/total)*100;
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.base }}>
      <View style={{ height: 6, backgroundColor: colors.primary.light, borderRadius: 6, overflow:'hidden' }}>
        <View style={{ width: `${percent}%`, height: '100%', backgroundColor: colors.primary.green }} />
      </View>
      <Text style={[globalTextStyles.caption, { marginTop: spacing.xs }]}>{`Paso ${step+1} de ${total}`}</Text>
    </View>
  );
};

const SectionCard = ({ title, children, right }: any) => (
  <View style={[globalComponentStyles.card, { padding: spacing.lg }]}>
    <View style={{ flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginBottom: spacing.base }}>
      <Text style={globalTextStyles.heading3}>{title}</Text>
      {right}
    </View>
    {children}
  </View>
);

const Label = ({ text, help }: any) => (
  <View style={{ marginBottom: spacing.xs }}>
    <Text style={[globalTextStyles.bodySmall, { color: colors.text.secondary }]}>{text}</Text>
    {!!help && <Text style={[globalTextStyles.caption]}>{help}</Text>}
  </View>
);

const Input = ({ value, onChangeText, placeholder, multiline }: any) => (
  <View style={globalComponentStyles.inputContainer}>
    <TextInput
      style={[globalComponentStyles.inputText, { paddingVertical: spacing.sm }]}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.text.medium}
      multiline={!!multiline}
    />
  </View>
);

const Select = ({ value, placeholder, onPress }: any) => (
  <TouchableOpacity onPress={onPress} style={[globalComponentStyles.inputContainer, { justifyContent:'space-between' }]}>
    <Text style={[globalComponentStyles.inputText, { color: value ? colors.text.dark : colors.text.medium }]}>
      {value || placeholder}
    </Text>
    <MaterialIcons name="arrow-drop-down" size={22} color={colors.text.dark} />
  </TouchableOpacity>
);

const Row = ({ children }: any) => (
  <View style={{ flexDirection:'row', gap: spacing.md }}>
    {children}
  </View>
);

const Col = ({ children, flex=1 }: any) => (
  <View style={{ flex }}>{children}</View>
);

const Accordion = ({ title, children }: any) => {
  const [open, setOpen] = useState(false);
  return (
    <View style={[globalComponentStyles.card, { padding: spacing.md }]}>
      <TouchableOpacity onPress={() => setOpen(!open)} style={{ flexDirection:'row', justifyContent:'space-between', alignItems:'center' }}>
        <Text style={globalTextStyles.bodyLarge}>{title}</Text>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={22} color={colors.primary.green}/>
      </TouchableOpacity>
      {open && <View style={{ marginTop: spacing.md }}>{children}</View>}
    </View>
  );
};

const ChipTabs = ({ items, current, onChange }: any) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
    <View style={{ flexDirection:'row', gap: spacing.sm }}>
      {items.map((t: string, i: number) => {
        const active = i === current;
        return (
          <TouchableOpacity key={t} onPress={() => onChange(i)} style={{
            paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: borderRadius.full,
            backgroundColor: active ? colors.primary.green : colors.primary.light, ...shadows.sm
          }}>
            <Text style={{
              ...globalTextStyles.bodySmall,
              color: active ? colors.primary.dark : colors.text.primary,
              fontWeight: active ? '700' : '500'
            }}>{t}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  </ScrollView>
);

// ---------- Screen ----------
export default function RegisterTreeWizard({ navigation, onToggleDrawer }: any) {
  const [step, setStep] = useState(0);
  const total = 3;

  // Estado del formulario
  const [form, setForm] = useState<any>({
    // Paso 1 - Valores mostrados
    familia: '', especie: '', nombreComun: '',
    parroquia: '', sitio: '', seccion: '', acronimo: '',
    estadoActual: 'Vivo', estadoRegistro: 'No verificado',
    colector: '', comentario: '',

    // IDs internos para cascadas
    familiaId: undefined, especieId: undefined, nombreComunId: undefined, parroquiaId: undefined,

    // Paso 2
    altitud: '', lat: '', lng: '',
    circunferencia: '', diametro: '', alturaTotal: '',
    alturaComercial: '', copaNS: '', copaEO: '',
    follaje: '', madurez: '', floracion: '', fructificacion: '',
    rectitud: '', espacioCrec: '',

    // Paso 3 (pestañas)
    fitosanitario: { raiz:'', fuste:'', corteza:'', ramas:'', hojas:'', cima:'', copa:'' },
    enfermedades: '', ubicEnfermedades: '',
    plagas: '', ubicPlagas: '',
    problemasFisicos: '',
    riesgos: { caida:'', construcciones:'', circulacion:'', redesAereas:'', danoRaices:'', otros:'' },
    acciones: '',
  });

  const setF = (k: string, v: any) => setForm((s:any) => ({ ...s, [k]: v }));

  const next = () => setStep(s => Math.min(s+1, total-1));
  const prev = () => setStep(s => Math.max(s-1, 0));

  // Tabs del paso 3
  const tabs = useMemo(()=>[
    'Fitosanitario', 'Pres. Enfermedades', 'Ubic. Enfermedades',
    'Pres. Plagas', 'Ubic. Plagas', 'Problemas físicos',
    'Riesgos potenciales', 'Acciones recom.'
  ], []);
  const [tab, setTab] = useState(0);

  // Modal de selects (placeholder)
  const [picker, setPicker] = useState<{open:boolean; field?:string; options?:string[]}>({open:false});

  // + Estado para el mapa pequeño
  const [selectedLocation, setSelectedLocation] = useState<[number, number] | null>(null);
  const [mapVisible, setMapVisible] = useState(false);

  // + Función para obtener ubicación GPS
  const getCurrentLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        alert('Permiso de ubicación denegado');
        return;
      }

      const location = await Location.getCurrentPositionAsync({});
      const { latitude, longitude } = location.coords;
      
      setF('lat', latitude.toString());
      setF('lng', longitude.toString());
      setSelectedLocation([longitude, latitude]);
    } catch (error) {
      console.error('Error al obtener ubicación:', error);
      alert('Error al obtener ubicación GPS');
    }
  };

  // + Función para manejar selección en el mapa
  const handleMapLocationSelect = (lat: number, lng: number) => {
    setF('lat', lat.toString());
    setF('lng', lng.toString());
    setSelectedLocation([lng, lat]);
    setMapVisible(false);
  };

  // Función para manejar selección de opciones
  const handleSelectPress = (field: string, options: string[]) => {
    setPicker({ open: true, field, options });
  };

  return (
    <View style={globalComponentStyles.container}>
      <HeaderBar onMenu={onToggleDrawer} onBack={()=>navigation.goBack()} title="Registro de Árbol" />
      <Stepper step={step} total={total} />

      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.lg }}>
        {step===0 && (
          <SectionCard title="Información general">
            <Row>
              <Col><Label text="Familia" /><Select value={form.familia} placeholder="Seleccionar" onPress={()=>setPicker({open:true, field:'familia', options:['Fabaceae','Myrtaceae']})}/></Col>
              <Col><Label text="Especie" /><Select value={form.especie} placeholder="Seleccionar" onPress={()=>setPicker({open:true, field:'especie', options:['Acacia dealbata','Alnus acuminata']})}/></Col>
            </Row>

            <Label text="Nombre común" /><Input value={form.nombreComun} onChangeText={(t:string)=>setF('nombreComun', t)} placeholder="Ej. Aliso" />

            <Row>
              <Col><Label text="Parroquia" /><Select value={form.parroquia} placeholder="Seleccionar" onPress={()=>setPicker({open:true, field:'parroquia', options:['El Valle','San Sebastián']})}/></Col>
              <Col><Label text="Sitio" /><Select value={form.sitio} placeholder="Seleccionar" onPress={()=>setPicker({open:true, field:'sitio', options:['Parque','Avenida']})}/></Col>
            </Row>

            <Row>
              <Col><Label text="Sección" /><Select value={form.seccion} placeholder="Seleccionar" onPress={()=>setPicker({open:true, field:'seccion', options:['Norte','Sur']})}/></Col>
              <Col><Label text="Acrónimo de ubicación" /><Input value={form.acronimo} onChangeText={(t:string)=>setF('acronimo', t)} placeholder="QTO-PARQ" /></Col>
            </Row>

            <Row>
              <Col><Label text="Estado actual" /><Select value={form.estadoActual} placeholder="…" onPress={()=>setPicker({open:true, field:'estadoActual', options:['Vivo','Muerto','Desconocido']})}/></Col>
              <Col><Label text="Estado de registro" /><Select value={form.estadoRegistro} placeholder="…" onPress={()=>setPicker({open:true, field:'estadoRegistro', options:['No verificado','Verificado']})}/></Col>
            </Row>

            <Label text="Nombre del colector" /><Input value={form.colector} onChangeText={(t:string)=>setF('colector', t)} placeholder="Quién registró" />
            <Label text="Comentario" /><Input value={form.comentario} onChangeText={(t:string)=>setF('comentario', t)} placeholder="Observaciones" multiline />
          </SectionCard>
        )}

        {step===1 && (
          <SectionCard title="Ubicación y mediciones">
            {/* Coordenadas con mapa */}
            <View style={{ marginBottom: spacing.lg }}>
              <Label text="Ubicación en el mapa" help="Toca para seleccionar ubicación en el mapa" />
              
              {/* Mapa pequeño */}
              <TouchableOpacity 
                onPress={() => setMapVisible(true)}
                style={{
                  height: 200,
                  borderRadius: borderRadius.md,
                  overflow: 'hidden',
                  marginBottom: spacing.md,
                  ...shadows.md,
                }}
              >
                <MapComponent
                  mapStyle={MapboxGL.StyleURL.Street}
                  initialCenter={selectedLocation || undefined}
                  initialZoom={15}
                  showTreeDetails={false}
                  containerStyle={{ flex: 1 }}
                />
                {/* Overlay para indicar que es seleccionable */}
                <View style={{
                  position: 'absolute',
                  top: 0, left: 0, right: 0, bottom: 0,
                  backgroundColor: 'rgba(0,0,0,0.1)',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}>
                  <View style={{
                    backgroundColor: colors.primary.green,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
                    borderRadius: borderRadius.full,
                    flexDirection: 'row',
                    alignItems: 'center',
                  }}>
                    <MaterialIcons name="my-location" size={16} color={colors.primary.dark} />
                    <Text style={{
                      ...globalTextStyles.bodySmall,
                      color: colors.primary.dark,
                      marginLeft: spacing.xs,
                      fontWeight: '600'
                    }}>
                      Seleccionar ubicación
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            </View>

            <Row>
              <Col>
                <Label text="Latitud" />
                <Input 
                  value={form.lat} 
                  onChangeText={(t:string) => {
                    setF('lat', t);
                    const lat = parseFloat(t);
                    const lng = parseFloat(form.lng);
                    if (!isNaN(lat) && !isNaN(lng)) {
                      setSelectedLocation([lng, lat]);
                    }
                  }} 
                  placeholder="Ingrese latitud" 
                />
              </Col>
              <Col>
                <Label text="Longitud" />
                <Input 
                  value={form.lng} 
                  onChangeText={(t:string) => {
                    setF('lng', t);
                    const lat = parseFloat(form.lat);
                    const lng = parseFloat(t);
                    if (!isNaN(lat) && !isNaN(lng)) {
                      setSelectedLocation([lng, lat]);
                    }
                  }} 
                  placeholder="Ingrese longitud" 
                />
              </Col>
            </Row>

            <TouchableOpacity
              onPress={getCurrentLocation}
              style={{ 
                alignSelf:'flex-start', 
                paddingVertical:spacing.sm, 
                paddingHorizontal:spacing.md, 
                marginBottom:spacing.lg, 
                borderRadius:borderRadius.base, 
                backgroundColor:colors.primary.green,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <MaterialIcons name="gps-fixed" size={16} color={colors.primary.dark} />
              <Text style={{ 
                ...globalTextStyles.button, 
                color: colors.primary.dark,
                marginLeft: spacing.xs 
              }}>
                Usar GPS actual
              </Text>
            </TouchableOpacity>

            <Row>
              <Col><Label text="Altitud (m s.n.m.)" /><Input value={form.altitud} onChangeText={(t:string)=>setF('altitud', t)} placeholder="Ej. 2100" /></Col>
              <Col><Label text="Alt. total (m)" /><Input value={form.alturaTotal} onChangeText={(t:string)=>setF('alturaTotal', t)} placeholder="Ej. 12.5" /></Col>
            </Row>

            <Accordion title="Mediciones avanzadas">
              <Row>
                <Col><Label text="Circ. fuste (cm)" /><Input value={form.circunferencia} onChangeText={(t:string)=>setF('circunferencia', t)} placeholder="Ej. 80" /></Col>
                <Col><Label text="Diámetro (cm)" /><Input value={form.diametro} onChangeText={(t:string)=>setF('diametro', t)} placeholder="Ej. 25" /></Col>
              </Row>
              <Row>
                <Col><Label text="Alt. comercial (m)" /><Input value={form.alturaComercial} onChangeText={(t:string)=>setF('alturaComercial', t)} placeholder="Ej. 6" /></Col>
                <Col><Label text="Tam. copa N–S (m)" /><Input value={form.copaNS} onChangeText={(t:string)=>setF('copaNS', t)} placeholder="Ej. 4.5" /></Col>
              </Row>
              <Row>
                <Col><Label text="Tam. copa E–O (m)" /><Input value={form.copaEO} onChangeText={(t:string)=>setF('copaEO', t)} placeholder="Ej. 4.0" /></Col>
                <Col><Label text="% follaje" /><Input value={form.follaje} onChangeText={(t:string)=>setF('follaje', t)} placeholder="0–100" /></Col>
              </Row>
              <Row>
                <Col><Label text="Madurez" /><Select value={form.madurez} placeholder="Seleccione" onPress={()=>setPicker({open:true, field:'madurez', options:['Juvenil','Maduro']})}/></Col>
                <Col><Label text="Floración" /><Select value={form.floracion} placeholder="Seleccione" onPress={()=>setPicker({open:true, field:'floracion', options:['Sí','No']})}/></Col>
              </Row>
              <Row>
                <Col><Label text="Fructificación" /><Select value={form.fructificacion} placeholder="Seleccione" onPress={()=>setPicker({open:true, field:'fructificacion', options:['Sí','No']})}/></Col>
                <Col><Label text="Rectitud de fuste" /><Select value={form.rectitud} placeholder="Seleccione" onPress={()=>setPicker({open:true, field:'rectitud', options:['Recto','Inclinado']})}/></Col>
              </Row>
              <Label text="Espacio de crecimiento" />
              <Select value={form.espacioCrec} placeholder="Seleccione" onPress={()=>setPicker({open:true, field:'espacioCrec', options:['Adecuado','Limitado']})}/>
            </Accordion>
          </SectionCard>
        )}

        {step===2 && (
          <SectionCard title="Fitosanitario, problemas y riesgos">
            <ChipTabs items={tabs} current={tab} onChange={setTab} />

            {tab===0 && (
              <View>
                <Row>
                  <Col><Label text="Raíz" /><Select value={form.fitosanitario.raiz} placeholder="Estado" onPress={()=>setPicker({open:true, field:'fitosanitario.raiz', options:['Bueno','Regular','Malo']})}/></Col>
                  <Col><Label text="Fuste" /><Select value={form.fitosanitario.fuste} placeholder="Estado" onPress={()=>setPicker({open:true, field:'fitosanitario.fuste', options:['Bueno','Regular','Malo']})}/></Col>
                </Row>
                <Row>
                  <Col><Label text="Corteza" /><Select value={form.fitosanitario.corteza} placeholder="Estado" onPress={()=>setPicker({open:true, field:'fitosanitario.corteza', options:['Bueno','Regular','Malo']})}/></Col>
                  <Col><Label text="Ramas" /><Select value={form.fitosanitario.ramas} placeholder="Estado" onPress={()=>setPicker({open:true, field:'fitosanitario.ramas', options:['Bueno','Regular','Malo']})}/></Col>
                </Row>
                <Row>
                  <Col><Label text="Hojas" /><Select value={form.fitosanitario.hojas} placeholder="Estado" onPress={()=>setPicker({open:true, field:'fitosanitario.hojas', options:['Bueno','Regular','Malo']})}/></Col>
                  <Col><Label text="Cima" /><Select value={form.fitosanitario.cima} placeholder="Estado" onPress={()=>setPicker({open:true, field:'fitosanitario.cima', options:['Bueno','Regular','Malo']})}/></Col>
                </Row>
                <Label text="Copa" /><Select value={form.fitosanitario.copa} placeholder="Estado" onPress={()=>setPicker({open:true, field:'fitosanitario.copa', options:['Bueno','Regular','Malo']})}/>
              </View>
            )}

            {tab===1 && (<View><Label text="Presencia de enfermedades" /><Input multiline value={form.enfermedades} onChangeText={(t:string)=>setF('enfermedades',t)} placeholder="Describe hallazgos…"/></View>)}
            {tab===2 && (<View><Label text="Ubicación de las enfermedades" /><Input multiline value={form.ubicEnfermedades} onChangeText={(t:string)=>setF('ubicEnfermedades',t)} placeholder="Ej. hojas, fuste…"/></View>)}
            {tab===3 && (<View><Label text="Presencia de plagas" /><Input multiline value={form.plagas} onChangeText={(t:string)=>setF('plagas',t)} placeholder="Describe hallazgos…"/></View>)}
            {tab===4 && (<View><Label text="Ubicación de las plagas" /><Input multiline value={form.ubicPlagas} onChangeText={(t:string)=>setF('ubicPlagas',t)} placeholder="Ej. copa, raíz…"/></View>)}
            {tab===5 && (<View><Label text="Problemas físicos" /><Input multiline value={form.problemasFisicos} onChangeText={(t:string)=>setF('problemasFisicos',t)} placeholder="Ej. huecos, rajaduras…"/></View>)}

            {tab===6 && (
              <View>
                <Row>
                  <Col><Label text="Caída" /><Select value={form.riesgos.caida} placeholder="Riesgo" onPress={()=>setPicker({open:true, field:'riesgos.caida', options:['Bajo','Medio','Alto']})}/></Col>
                  <Col><Label text="Afectación a construcciones" /><Select value={form.riesgos.construcciones} placeholder="Riesgo" onPress={()=>setPicker({open:true, field:'riesgos.construcciones', options:['Bajo','Medio','Alto']})}/></Col>
                </Row>
                <Row>
                  <Col><Label text="Interferencia circulación" /><Select value={form.riesgos.circulacion} placeholder="Riesgo" onPress={()=>setPicker({open:true, field:'riesgos.circulacion', options:['Bajo','Medio','Alto']})}/></Col>
                  <Col><Label text="Interferencia redes aéreas" /><Select value={form.riesgos.redesAereas} placeholder="Riesgo" onPress={()=>setPicker({open:true, field:'riesgos.redesAereas', options:['Bajo','Medio','Alto']})}/></Col>
                </Row>
                <Row>
                  <Col><Label text="Daño por raíces" /><Select value={form.riesgos.danoRaices} placeholder="Riesgo" onPress={()=>setPicker({open:true, field:'riesgos.danoRaices', options:['Bajo','Medio','Alto']})}/></Col>
                  <Col><Label text="Otros riesgos" /><Input value={form.riesgos.otros} onChangeText={(t:string)=>setForm((s:any)=>({...s, riesgos:{...s.riesgos, otros:t}}))} placeholder="Opcional" /></Col>
                </Row>
              </View>
            )}

            {tab===7 && (<View><Label text="Acciones recomendadas" /><Input multiline value={form.acciones} onChangeText={(t:string)=>setF('acciones',t)} placeholder="Poda, tutorado, tratamiento, retiro, etc." /></View>)}
          </SectionCard>
        )}
        <View style={{ height: spacing['4xl'] }} />
      </ScrollView>

      {/* Footer fijo */}
      <View style={{
        position:'absolute', left:0, right:0, bottom:0,
        backgroundColor: colors.secondary.mediumOverlay, padding: spacing.md
      }}>
        <View style={{ flexDirection:'row', gap: spacing.md }}>
          <TouchableOpacity onPress={()=>{/* guardar draft local */}} style={[globalComponentStyles.primaryButton, { flex:1, backgroundColor: colors.primary.light }]}>
            <Text style={[globalComponentStyles.primaryButtonText]}>Guardar borrador</Text>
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

      {/* Picker modal simple */}
      <Modal visible={picker.open} transparent animationType="fade" onRequestClose={()=>setPicker({open:false})}>
        <View style={globalComponentStyles.overlay}>
          <View style={[globalComponentStyles.modal, { width: '90%' }]}>
            <Text style={[globalTextStyles.heading3, { marginBottom: spacing.md }]}>Selecciona</Text>
            <ScrollView style={{ maxHeight: 320 }}>
              {picker.options?.map(opt=>(
                <TouchableOpacity key={opt} onPress={()=>{
                  if (picker.field?.includes('.')) {
                    // soporte a campos anidados
                    const [objKey, subKey] = picker.field.split('.');
                    setForm((s:any)=>({ ...s, [objKey]: { ...s[objKey], [subKey]: opt }}));
                  } else if (picker.field) {
                    setF(picker.field, opt);
                  }
                  setPicker({open:false});
                }} style={{ paddingVertical: spacing.md }}>
                  <Text style={globalTextStyles.bodyLarge}>{opt}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity onPress={()=>setPicker({open:false})} style={{ marginTop: spacing.md, alignSelf:'flex-end' }}>
              <Text style={globalTextStyles.link}>Cerrar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* + Modal del mapa para selección de ubicación */}
      <Modal visible={mapVisible} animationType="slide" onRequestClose={() => setMapVisible(false)}>
        <View style={{ flex: 1 }}>
          {/* Header del modal */}
          <SafeAreaView edges={['top']} style={{ backgroundColor: colors.primary.dark }}>
            <View style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.md,
            }}>
              <Text style={[globalTextStyles.heading3, { color: colors.primary.green }]}>
                Seleccionar Ubicación
              </Text>
              <TouchableOpacity onPress={() => setMapVisible(false)}>
                <MaterialIcons name="close" size={24} color={colors.text.primary} />
              </TouchableOpacity>
            </View>
          </SafeAreaView>

          {/* Mapa completo */}
          <View style={{ flex: 1, position: 'relative' }}>
            <MapComponent
              mapStyle={MapboxGL.StyleURL.Street}
              initialCenter={selectedLocation || undefined}
              initialZoom={15}
              showTreeDetails={false}
              onTreePress={() => {}} // Desactivar selección de árboles
              containerStyle={{ flex: 1 }}
            />
            
            {/* Crosshair en el centro */}
            <View style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: [{ translateX: -12 }, { translateY: -12 }],
              zIndex: 1000,
            }}>
              <MaterialIcons name="my-location" size={24} color={colors.primary.green} />
            </View>

            {/* Botón para confirmar ubicación */}
            <View style={{
              position: 'absolute',
              bottom: spacing.xl,
              left: spacing.lg,
              right: spacing.lg,
            }}>
              <TouchableOpacity
                onPress={() => {
                  // Aquí deberías obtener las coordenadas del centro del mapa
                  // Por simplicidad, usaremos las coordenadas actuales si están disponibles
                  if (selectedLocation) {
                    handleMapLocationSelect(selectedLocation[1], selectedLocation[0]);
                  } else {
                    // Usar coordenadas por defecto o las ingresadas manualmente
                    const lat = parseFloat(form.lat) || -0.2298;
                    const lng = parseFloat(form.lng) || -78.5249;
                    handleMapLocationSelect(lat, lng);
                  }
                }}
                style={[
                  globalComponentStyles.primaryButton,
                  { backgroundColor: colors.primary.green }
                ]}
              >
                <Text style={[
                  globalComponentStyles.primaryButtonText,
                  { color: colors.primary.dark }
                ]}>
                  Confirmar Ubicación
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
