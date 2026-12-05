import React from 'react';
import {View} from 'react-native';
import {Label,Card,Action,Icon,P} from './DriverUI';
function Field({title,value}){return <View style={{paddingVertical:10,borderBottomWidth:1,borderBottomColor:P.border,gap:4}}><Label size={12} color={P.muted}>{title}</Label><Label size={16} weight="700">{value||'Not recorded'}</Label></View>;}
export default function MyVehicle({snapshot,onRegister,onBack}){
 const {data,state,checkedAt,refresh}=snapshot,v=data?.vehicle;
 return <View style={{gap:12}}><View style={{backgroundColor:P.navy,borderRadius:16,padding:16,flexDirection:'row',gap:12,alignItems:'center'}}><Icon name="car" color="#FFFFFF" size={30}/><Label color="#FFFFFF" weight="800" size={23}>My Vehicle</Label></View>
 {data&&state!=='ready'?<Label color={P.muted} size={12}>Saved details · {new Date(checkedAt).toLocaleString()}</Label>:null}
 {v?<Card style={{padding:18,gap:4}}><Label color={P.navy} size={25} weight="800">{v.model}</Label><Label size={19} weight="700">{v.plate}</Label><Field title="Vehicle colour" value={v.color}/><Field title="Vehicle class" value={v.vehicleClass}/><Field title="Region" value={v.region}/><Field title="Assigned pickup point" value={v.pickupName||'Not assigned'}/><Field title="Licence class" value={v.licenceClass}/><Field title="Licence expiry" value={new Date(v.licenceExpiresAt).toLocaleDateString('en-GB',{timeZone:'Africa/Harare'})}/></Card>:data?.vehicle===null&&state==='ready'?<Card style={{padding:18,gap:10}}><Label weight="800" size={19}>No registered vehicle</Label><Action title="Register My Vehicle" onPress={onRegister}/></Card>:<Card style={{padding:18}}><Label weight="700">{state==='loading'?'Loading vehicle…':'Vehicle details unavailable'}</Label><Label color={P.muted} size={13}>Connect and refresh to retrieve your registered vehicle.</Label></Card>}
 <Action title="Refresh" tone="outline" disabled={state==='loading'} onPress={refresh}/><Action title="Back to dashboard" tone="outline" onPress={onBack}/></View>;
}
