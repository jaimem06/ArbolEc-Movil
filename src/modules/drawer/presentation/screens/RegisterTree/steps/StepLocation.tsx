import React from 'react';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select, Accordion } from '../components/FormPrimitives';
import { TouchableOpacity, View, Text } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, shadows, globalTextStyles } from '@styles/theme';

// Paso 2: Registro de arbol para Ubicación y mediciones
export default function StepLocation({
  form, setF, setPicker, selectedLocation, setMapVisible, getCurrentLocation
}: any) {
  return (
    <SectionCard title="Ubicación y mediciones">
      {/* Mini-mapa clickable */}
      <View style={{ marginBottom: spacing.lg }}>
        <Label text="Ubicación en el mapa" help="Toca para seleccionar ubicación en el mapa" />
        <TouchableOpacity onPress={() => setMapVisible(true)} style={{ height:200, borderRadius:borderRadius.md, overflow:'hidden', marginBottom:spacing.md, ...shadows.md }}>
          {/* Deja tu MapComponent aquí si quieres un preview, o una imagen/placeholder para liviandad */}
          <View style={{ flex:1, backgroundColor:'#1e293b' }} />
          <View style={{ position:'absolute', inset:0 as any, justifyContent:'center', alignItems:'center', backgroundColor:'rgba(0,0,0,0.1)' }}>
            <View style={{ backgroundColor: colors.primary.green, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: borderRadius.full, flexDirection: 'row', alignItems: 'center' }}>
              <MaterialIcons name="my-location" size={16} color={colors.primary.dark} />
              <Text style={{ ...globalTextStyles.bodySmall, color: colors.primary.dark, marginLeft: spacing.xs, fontWeight:'600' }}>Seleccionar ubicación</Text>
            </View>
          </View>
        </TouchableOpacity>
      </View>

      <Row>
        <Col>
          <Label text="Latitud" />
          <Input value={form.lat} onChangeText={(t:string)=>setF('lat', t)} placeholder="Ingrese latitud" />
        </Col>
        <Col>
          <Label text="Longitud" />
          <Input value={form.lng} onChangeText={(t:string)=>setF('lng', t)} placeholder="Ingrese longitud" />
        </Col>
      </Row>

      <TouchableOpacity onPress={getCurrentLocation} style={{ alignSelf:'flex-start', paddingVertical:spacing.sm, paddingHorizontal:spacing.md, marginBottom:spacing.lg, borderRadius:borderRadius.base, backgroundColor:colors.primary.green, flexDirection:'row', alignItems:'center' }}>
        <MaterialIcons name="gps-fixed" size={16} color={colors.primary.dark} />
        <Text style={{ ...globalTextStyles.button, color: colors.primary.dark, marginLeft: spacing.xs }}>Usar GPS actual</Text>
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
  );
}
