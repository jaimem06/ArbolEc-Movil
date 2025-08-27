import React from 'react';
import SectionCard from '../components/SectionCard';
import { ChipTabs, Row, Col, Label, Input, Select } from '../components/FormPrimitives';

//Paso 3: Registro de arbol para datos fitosanitario, problemas y riesgos:
export default function StepHealthRisks({ form, setF, picker, setPicker, tab, setTab }: any) {
  const tabs = ['Fitosanitario','Pres. Enfermedades','Ubic. Enfermedades','Pres. Plagas','Ubic. Plagas','Problemas físicos','Riesgos potenciales','Acciones recom.'];

  return (
    <SectionCard title="Fitosanitario, problemas y riesgos">
      <ChipTabs items={tabs} current={tab} onChange={setTab} />

      {tab===0 && (
        <>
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
        </>
      )}

      {tab===1 && (<><Label text="Presencia de enfermedades" /><Input multiline value={form.enfermedades} onChangeText={(t:string)=>setF('enfermedades',t)} placeholder="Describe hallazgos…" /></>)}
      {tab===2 && (<><Label text="Ubicación de las enfermedades" /><Input multiline value={form.ubicEnfermedades} onChangeText={(t:string)=>setF('ubicEnfermedades',t)} placeholder="Ej. hojas, fuste…" /></>)}
      {tab===3 && (<><Label text="Presencia de plagas" /><Input multiline value={form.plagas} onChangeText={(t:string)=>setF('plagas',t)} placeholder="Describe hallazgos…" /></>)}
      {tab===4 && (<><Label text="Ubicación de las plagas" /><Input multiline value={form.ubicPlagas} onChangeText={(t:string)=>setF('ubicPlagas',t)} placeholder="Ej. copa, raíz…" /></>)}
      {tab===5 && (<><Label text="Problemas físicos" /><Input multiline value={form.problemasFisicos} onChangeText={(t:string)=>setF('problemasFisicos',t)} placeholder="Ej. huecos, rajaduras…" /></>)}

      {tab===6 && (
        <>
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
            <Col><Label text="Otros riesgos" /><Input value={form.riesgos.otros} onChangeText={(t:string)=>setF('riesgos.otros', t)} placeholder="Opcional" /></Col>
          </Row>
        </>
      )}

      {tab===7 && (<><Label text="Acciones recomendadas" /><Input multiline value={form.acciones} onChangeText={(t:string)=>setF('acciones',t)} placeholder="Poda, tutorado, tratamiento, retiro, etc." /></>)}
    </SectionCard>
  );
}
