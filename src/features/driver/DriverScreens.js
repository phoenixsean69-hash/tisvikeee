import React from 'react';
import {View, Switch, StyleSheet, Alert} from 'react-native';
import {Label, Action, Card, SectionLabel, ToolRow, Icon} from '../../components/UI';
import {SAMPLE_RIDE, demoInProgress} from './demo-state';
const NAVY='#102544', ORANGE='#B84B00', WHITE='#FFFFFF';
const styles=StyleSheet.create({
  band:{backgroundColor:NAVY,borderRadius:16,padding:17,flexDirection:'row',alignItems:'center',gap:12,marginBottom:12},
  stack:{gap:10}, row:{flexDirection:'row',alignItems:'center',gap:10},
  tile:{flex:1,alignItems:'center',justifyContent:'center',minHeight:103,padding:8,borderRadius:13,borderWidth:1,gap:6},
  avatar:{width:56,height:56,borderRadius:28,backgroundColor:'#E8EFF8',alignItems:'center',justifyContent:'center'},
  road:{position:'absolute',height:9,backgroundColor:'#FFFFFF',borderRadius:5},
  routeLine:{position:'absolute',height:6,backgroundColor:'#E87513',borderRadius:4},
  map:{height:225,borderRadius:14,overflow:'hidden',backgroundColor:'#DFE6EF',position:'relative',marginBottom:12,borderWidth:1,borderColor:'#D4DEEA'},
  marker:{width:38,height:38,borderRadius:19,alignItems:'center',justifyContent:'center',borderWidth:3,borderColor:WHITE,position:'absolute'},
  mapNote:{position:'absolute',bottom:8,left:8,right:8,backgroundColor:WHITE,borderRadius:6,padding:7},
  divider:{borderBottomWidth:1,borderBottomColor:'#D4DEEA',paddingVertical:10},
});
function Banner({title,subtitle,icon='car'}){return <View style={styles.band}><Icon name={icon} color={WHITE} size={29}/><View style={{flex:1}}><Label color={WHITE} size={22} weight="900">{title}</Label><Label color="#D4DEEA" size={13} style={{marginTop:4}}>{subtitle}</Label></View></View>;}
function Caption({c,children}){return <Label color={c.muted} size={12} style={{lineHeight:18,marginVertical:8}}>{children}</Label>;}
function DemoNotice({c}){return <Card c={c} bg={c.orangeSoft} style={{marginBottom:12,padding:12}}><Label color={c.orange} weight="800" size={13}>DEMO RIDE - NOT LIVE</Label><Caption c={c}>Illustrative locations, distance, time and fare. No passenger is contacted, no payment or dispatch occurs.</Caption></Card>;}
function Metric({c,icon,title,value}){return <View style={[styles.tile,{backgroundColor:c.surface,borderColor:c.border}]}><Icon name={icon} size={26} color={c.orange}/><Label color={c.muted} size={11} weight="700" style={{textAlign:'center'}}>{title}</Label><Label color={c.ink} size={16} weight="900" style={{textAlign:'center'}}>{value}</Label></View>;}
function Details({c,icon,title,value}){return <View style={[styles.row,styles.divider]}><Icon name={icon} size={22} color={c.orange}/><View style={{flex:1}}><Label color={c.muted} size={12}>{title}</Label><Label color={c.ink} size={16} weight="800" style={{marginTop:3}}>{value}</Label></View></View>;}
function DemoMap({c,active=false}){
  // Decorative road schematic only. No map tiles, coordinates, positioning or routing API.
  return <View style={styles.map} accessible accessibilityLabel="Illustrative route diagram, not a real map or navigation">
    {[[-35,30,320,24],[-20,85,350,-24],[-10,165,365,15],[30,10,260,75],[110,15,230,105],[180,30,245,70],[-15,125,380,0]].map(([left,top,width,rotation],i)=><View key={i} style={[styles.road,{left,top,width,transform:[{rotate:rotation+'deg'}]}]}/>)}
    <View style={[styles.routeLine,{left:'20%',top:136,width:'31%',transform:[{rotate:'-29deg'}]}]}/>
    <View style={[styles.routeLine,{left:'45%',top:109,width:'27%',transform:[{rotate:'3deg'}]}]}/>
    <View style={[styles.routeLine,{left:'65%',top:85,width:'18%',transform:[{rotate:'-55deg'}]}]}/>
    <View style={[styles.marker,{left:'13%',top:126,backgroundColor:NAVY}]}><Icon name="car" size={22} color={WHITE}/></View>
    <View style={[styles.marker,{right:'13%',top:48,backgroundColor:ORANGE}]}><Icon name="pin" size={22} color={WHITE}/></View>
    <View style={{position:'absolute',right:8,top:8,backgroundColor:NAVY,padding:8,borderRadius:8}}><Label color={WHITE} size={12} weight="800">{active?'Drop-off':'Pickup'}</Label></View>
    <View style={styles.mapNote}><Label color={c.ink} size={11} weight="700">Illustrative route - not live GPS or navigation</Label></View>
  </View>;
}
function Rider({c}){return <Card c={c} style={[styles.row,{padding:12,marginBottom:12}]}><View style={styles.avatar}><Icon name="user" size={28} color={NAVY}/></View><View style={{flex:1}}><Label color={c.muted} size={12}>Sample rider</Label><Label color={c.ink} size={18} weight="900">{SAMPLE_RIDE.passenger}</Label></View><Label color={c.muted} size={11}>Demo only</Label></Card>;}
function RideDetails({c}){return <Card c={c} style={{marginBottom:12,padding:12}}><Label color={c.ink} size={17} weight="900">Trip details</Label><Details c={c} icon="pin" title="Pickup" value={SAMPLE_RIDE.pickup}/><Details c={c} icon="home" title="Drop-off" value={SAMPLE_RIDE.destination}/></Card>;}
function RideMetrics({c}){return <View style={[styles.row,{marginBottom:12}]}><Metric c={c} icon="info" title="Sample fare" value={SAMPLE_RIDE.fare}/><Metric c={c} icon="clock" title="Est. time" value={SAMPLE_RIDE.time}/><Metric c={c} icon="route" title="Distance" value={SAMPLE_RIDE.distance}/></View>;}
function confirm(title,description,action){Alert.alert(title,description,[{text:'Keep ride',style:'cancel'},{text:'Confirm',onPress:action}]);}
export function DriverDashboard({c,account,demo,onEvent,onNavigate,onTool}){
  const signed=['signedIn','cached'].includes(account?.status);
  return <View style={styles.stack}>
    <View style={styles.band}><View style={styles.avatar}><Icon name="user" size={32} color={NAVY}/></View><View style={{flex:1}}><Label color={WHITE} size={22} weight="900">{signed?(account.user?.name||'Tisvike account'):'Driver workspace'}</Label><Label color="#D4DEEA" size={13} style={{marginTop:4}}>{account?.status==='cached'?'Saved account':signed?'Account confirmed':'Guest preview'}</Label><Label color="#FFD8A8" size={12} weight="800" style={{marginTop:7}}>Verification not connected</Label></View></View>
    <Card c={c} style={[styles.row,{padding:12}]}><Icon name="car" color={c.orange} size={32}/><View style={{flex:1}}><Label color={c.muted} size={12}>Driver status</Label><Label color={c.ink} size={23} weight="900">Unavailable</Label><Label color={c.muted} size={12}>Eligibility required</Label></View><Switch disabled value={false} accessibilityLabel="Live availability unavailable" trackColor={{false:c.border,true:c.orange}}/></Card>
    <View style={styles.row}><Metric c={c} icon="info" title="Today's earnings" value="Not linked"/><Metric c={c} icon="car" title="Trips today" value="Not linked"/><Metric c={c} icon="clock" title="Online time" value="Not linked"/></View>
    <Card c={c} style={{padding:12}}><Details c={c} icon="pin" title="Assigned pickup point" value="Not assigned in app"/><Caption c={c}>Live driver records and availability will be retrieved after secure registry integration.</Caption></Card>
    {__DEV__?<><Action c={c} icon="message" tone="orange" title={demoInProgress(demo.phase)?'Resume demo ride':'Try demo ride'} onPress={()=>{if(!demoInProgress(demo.phase))onEvent('start');onNavigate('requests');}}/>
    <Caption c={c}>Practice the four screens with an isolated sample ride. This does not make you available to passengers.</Caption></>:null}
    <ToolRow c={c} icon="route" title="Earnings & trips" description="Trip records" onPress={()=>onNavigate('trips')}/>
    <ToolRow c={c} icon="car" title="Register My Vehicle" description="Driver details and identity evidence" onPress={()=>onTool('vehicle-registration')}/>
    <ToolRow c={c} icon="shield" title="Verification & documents" description="Account and enrollment status" onPress={()=>onNavigate('profile')}/>
    <ToolRow c={c} icon="shield" title="Safety tools" description="Emergency help remains available" tone="red" onPress={()=>onNavigate('sos')}/>
    <ToolRow c={c} icon="grid" title="Settings" description="Personal safety tools" onPress={()=>onTool('tools')}/>

  </View>;
}
export function DriverRideFlow({c,demo,onEvent,onNavigate}){
  const phase=__DEV__?demo.phase:'idle';
  if(!demoInProgress(phase))return <View><Banner title="Ride requests" subtitle="Live dispatch not connected" icon="message"/><Card c={c}><Label color={c.ink} size={18} weight="800">{phase==='completed'?'Demo trip completed':phase==='declined'?'Demo request declined':phase==='cancelled'?'Demo pickup cancelled':'No request data fetched'}</Label><Caption c={c}>This is not a live empty queue. An eligible driver account and dispatch service are required.</Caption></Card><View style={{marginTop:12}}>{__DEV__?<Action c={c} tone="orange" title="Load a demo request" icon="car" onPress={()=>onEvent('start')}/>:null}<Action c={c} tone="outline" title="Driver dashboard" icon="home" onPress={()=>onNavigate('home')}/></View></View>;
  const incoming=phase==='incoming',active=phase==='active',arrived=phase==='arrived';
  return <View>
    <Banner title={incoming?'Incoming ride request':active?'Active journey':arrived?'At pickup':'Heading to pickup'} subtitle={incoming?'Review the sample request':active?'Demo ride in progress':arrived?'Confirm sample passenger collection':'Proceed to the sample pickup'} icon="car"/>
    <DemoNotice c={c}/><DemoMap c={c} active={active}/><Rider c={c}/>
    {incoming||active?<><RideDetails c={c}/><RideMetrics c={c}/></>:<Card c={c} style={{marginBottom:12}}><Details c={c} icon="pin" title="Pickup point" value={SAMPLE_RIDE.pickup}/><Details c={c} icon="clock" title="Sample ETA" value="6 min"/></Card>}
    {incoming?<><Action c={c} title="Accept ride" icon="check" tone="orange" onPress={()=>onEvent('accept')}/><Action c={c} title="Decline" tone="outline" onPress={()=>onEvent('decline')}/></>:active?<Action c={c} title="Complete trip" icon="check" tone="orange" onPress={()=>confirm('Complete demo trip?','This only completes the local rehearsal.',()=>onEvent('complete'))}/>:<><Action c={c} title={arrived?'Passenger collected':'Arrived at pickup'} icon={arrived?'check':'pin'} tone="orange" onPress={()=>onEvent(arrived?'collect':'arrive')}/><Action c={c} title="Cancel demo pickup" tone="outline" onPress={()=>confirm('Cancel demo pickup?','No real passenger will be notified.',()=>onEvent('cancel'))}/></>}
    <Action c={c} title="Safe Now" tone="outline" icon="shield" onPress={()=>onNavigate('sos')}/>
    <Caption c={c}>Phone, messaging, live maps and trip sharing are not connected to this example. Use Safe Now for real personal safety actions.</Caption>
  </View>;
}
export function DriverTripHistory({c,demo,onNavigate,onEvent}){return <View><Banner title="Driver trips" subtitle="Work trips are separate from personal safety" icon="route"/><Card c={c} style={{marginBottom:12}}><Label color={c.ink} size={18} weight="900">Live trip service not connected</Label><Caption c={c}>No real driver trip or earnings data has been fetched.</Caption></Card>{__DEV__?<><Card c={c}><Label color={c.ink} size={17} weight="900">Demo session</Label><Details c={c} icon="check" title="Completed rehearsals" value={String(demo.completed)}/><Details c={c} icon="car" title="Current rehearsal" value={demo.phase}/><Caption c={c}>In-memory only. Resets when the account changes or the app restarts. Not an earnings record.</Caption></Card><View style={{marginTop:12}}><Action c={c} title={demoInProgress(demo.phase)?'Resume demo ride':'Open ride requests'} tone="orange" icon="car" onPress={()=>onNavigate('requests')}/>{!demoInProgress(demo.phase)?<Action c={c} title="Reset demo session" tone="outline" onPress={()=>onEvent('reset')}/>:null}</View></>:null}</View>;}
