import React,{useEffect,useRef,useState} from 'react';
import {View,TextInput,Share,Keyboard,AppState} from 'react-native';
import {PlatformAlert} from '../services/platform-alert';
import {Card,Label,Action,ScreenHeading,SectionLabel} from '../components/UI';
import {getAvailabilityService,watchTrustedChanges} from '../config/appwrite';
import {canUseTrusted,cleanSecret,secretPattern,decodePeople,mergePeople,validRelationship,actionsFor,transitionInput,trustedMessage} from '../features/trusted/trusted-core';
const statusText={pending:'Pending invitation',active:'Accepted',declined:'Declined',revoked:'Revoked',expired:'Expired'};
const actionText={accept:'Accept invitation',decline:'Decline invitation',revoke:'Revoke relationship'};
const denied=e=>['access_denied','sign_in_required'].includes(e?.message);
function Note({c,children}){return <Label color={c.muted} size={13} style={{lineHeight:20,marginVertical:7}}>{children}</Label>;}
// TU07_PEOPLE_STABILITY: confirmed mutations and list loading have separate feedback.
export default function TrustedPeople({c,account,role,compact=false}){
 const owner=account.user?.id,online=canUseTrusted(account,role),isTrusted=role==='trusted_user';
 const scope=useRef({epoch:0,busy:false,revision:0,pages:1,syncing:false,dirty:false,kick:null});
 const [rows,setRows]=useState([]),[cursor,setCursor]=useState(null),[loaded,setLoaded]=useState(false),[secret,setSecret]=useState(''),[entry,setEntry]=useState(''),[busy,setBusy]=useState(''),[message,setMessage]=useState(''),[listMessage,setListMessage]=useState('');
 // TISVIKE_PROFILE_TRUSTED_CONTACTS_V1
 const [inviteOpen,setInviteOpen]=useState(false);
 const onlineRef=useRef(false);onlineRef.current=online;
 const clearPrivate=()=>{setSecret('');setLoaded(false);setRows([]);setCursor(null);};
 async function readPeople(ticket,next=null){
  const value=await getAvailabilityService().run({op:'trusted.relationships.list',...(next?{cursor:next}:{})});
  const page=decodePeople(value,owner,role);
  if(ticket!==scope.current.epoch||!onlineRef.current)return;
  setRows(previous=>next?mergePeople(previous,page.rows):page.rows);scope.current.pages=next?scope.current.pages+1:1;setCursor(page.cursor);setLoaded(true);setListMessage('');
 }
 async function run(kind,task){
  if(!onlineRef.current||scope.current.busy)return;
  const ticket=scope.current.epoch;scope.current.revision++;if(scope.current.syncing)scope.current.dirty=true;scope.current.busy=true;setBusy(kind);
  const listAction=kind==='list'||kind==='more';
  if(listAction)setListMessage('');else setMessage('');
  const current=()=>ticket===scope.current.epoch&&onlineRef.current;
  try{await task(ticket,current);}catch(e){
   if(current()){
    if(denied(e)){clearPrivate();setMessage(trustedMessage(e.message));setListMessage('');}
    else if(listAction)setListMessage(trustedMessage(e?.message));
    else {if(kind==='rotate')setSecret('');setMessage(trustedMessage(e?.message));}
   }
  }finally{if(ticket===scope.current.epoch){scope.current.busy=false;setBusy('');if(scope.current.dirty)scope.current.kick?.();}}
 }
 // TU07_REALTIME: event-driven list invalidation, never reload the ID or disable the form.
 useEffect(()=>{
  const s=scope.current;const epoch=++s.epoch;s.busy=false;s.revision++;s.pages=1;s.syncing=false;s.dirty=false;setBusy('');clearPrivate();setEntry('');setMessage('');setListMessage('');
  let timer=null,stop=null,appSub=null;const current=()=>epoch===s.epoch&&onlineRef.current;
  async function sync(){
   timer=null;if(!current()||s.busy||s.syncing||!s.dirty)return;
   s.dirty=false;s.syncing=true;const revision=s.revision;const valid=()=>current()&&revision===s.revision;
   try{
    let all=[],next=null;const pages=s.pages;
    for(let i=0;i<pages;i++){
     const page=decodePeople(await getAvailabilityService().run({op:'trusted.relationships.list',...(next?{cursor:next}:{})}),owner,role);
     if(!valid())return;all=mergePeople(all,page.rows);next=page.cursor;if(!next)break;
    }
    if(valid()){setRows(all);setCursor(next);setLoaded(true);setListMessage('');}
   }catch(e){if(valid()){if(denied(e)){clearPrivate();setMessage(trustedMessage(e.message));}else setListMessage('Live update could not be confirmed. Refresh relationships to retry.');}}
   finally{if(current()){s.syncing=false;if(s.dirty)s.kick?.();}}
  }
  function kick(){if(!current())return;s.dirty=true;if(timer===null&&!s.busy&&!s.syncing)timer=setTimeout(sync,300);}
  s.kick=kick;
  if(online){
   run('list',ticket=>readPeople(ticket));
   stop=watchTrustedChanges(owner,kick,()=>{if(current())setListMessage('Live connection interrupted. Relationships will sync when it reconnects.');});
   appSub=AppState.addEventListener('change',state=>{if(state==='active')kick();});
  }
  return()=>{s.epoch++;s.busy=false;s.syncing=false;s.dirty=false;s.kick=null;if(timer!==null)clearTimeout(timer);appSub?.remove();stop?.();};
 },[owner,role,online]);
 function confirm(title,detail,task){const epoch=scope.current.epoch;PlatformAlert.alert(title,detail,[{text:'Cancel',style:'cancel'},{text:'Confirm',onPress:()=>{if(epoch===scope.current.epoch&&onlineRef.current)task();}}]);}
 const reveal=rotate=>run(rotate?'rotate':'reveal',async(ticket,current)=>{const result=await getAvailabilityService().run({op:rotate?'trusted.identity.rotate':'trusted.identity.get'});if(!secretPattern.test(result.secretId||''))throw Error('trusted_invalid_response');if(current())setSecret(result.secretId);});
 // A confirmed server mutation is sufficient to update its card. List refresh is explicit, not a second blocking request.
 function record(r){setRows(previous=>mergePeople(previous,[r]));}
 const send=()=>{
  if(!onlineRef.current||scope.current.busy)return;
  const value=cleanSecret(entry);if(!secretPattern.test(value)){setMessage(trustedMessage('invalid_secret_id'));return;}
  Keyboard.dismiss();
  return run('send',async(ticket,current)=>{
   const result=await getAvailabilityService().run({op:'trusted.invite.send',secretId:value});
   if(!validRelationship(result.relationship,owner,role)||!['pending','active'].includes(result.relationship.status))throw Error('trusted_invalid_response');
   if(current()){record(result.relationship);setEntry('');setMessage(result.relationship.status==='active'?'This relationship is already accepted.':'Invitation sent. Waiting for the recipient to accept.');}
  });
 };
 const transition=(r,action)=>confirm(actionText[action],action==='accept'?'Accept this person as a registered relationship? This does not share any location.':action==='decline'?'Decline this invitation?':'End this relationship? The invitation or connection will no longer be active.',()=>run(action+':'+r.id,async(ticket,current)=>{
  const result=await getAvailabilityService().run(transitionInput(r,action,role));
  if(!validRelationship(result.relationship,owner,role)||result.relationship.id!==r.id||result.relationship.status!==({accept:'active',decline:'declined',revoke:'revoked'})[action])throw Error('trusted_invalid_response');
  if(current()){record(result.relationship);setMessage(statusText[result.relationship.status]);}
 }));
 const locked=!!busy;
 const embedded=compact&&!isTrusted;
 const activeCount=rows.filter(r=>r.status==='active').length;
 return <View style={{marginBottom:16}}>{compact?<SectionLabel c={c} title="Registered Trusted Users" right={online&&loaded&&!cursor?`${activeCount} accepted`:undefined}/>:<ScreenHeading c={c} title="People" subtitle="Manage invitations and trusted relationships."/>}

 {!embedded?<Card c={c} style={{marginBottom:12}}><Label color={c.ink} size={18} weight="800">{isTrusted?'Your Secret ID':'Invite a Trusted User'}</Label><Note c={c}>{isTrusted?'Share your code privately with someone who wants to add you. It stays the same until you replace it. You decide which invitations to accept.':'Ask someone registered as a Trusted User for their Secret ID. This is separate from your existing phone-number contacts.'}</Note>
 {!online?<Note c={c}>Connect and confirm your account to manage registered relationships.</Note>:isTrusted?<>
 {secret?<><Label color={c.ink} size={secret.length===6?32:18} weight="800" style={{marginVertical:12,letterSpacing:secret.length===6?4:0}}>{secret}</Label><Action c={c} title="Share Secret ID" tone="outline" disabled={locked} onPress={()=>{if(onlineRef.current&&!scope.current.busy)Share.share({message:secret}).catch(()=>setMessage('Sharing could not be opened.'));}}/><Action c={c} title="Hide Secret ID" tone="outline" disabled={locked} onPress={()=>setSecret('')}/></>:<Action c={c} title={busy==='reveal'?'Retrieving code...':'Show Secret ID'} icon="lock" disabled={locked} onPress={()=>reveal(false)}/>}
 <Action c={c} title={busy==='rotate'?'Replacing code...':'Generate a new Secret ID'} tone="outline" disabled={locked} onPress={()=>confirm('Replace Secret ID','The previous ID will stop working for new invitations. Existing relationships remain unchanged.',()=>reveal(true))}/>
 </>:<><Label color={c.muted} size={12} weight="700">Secret ID</Label><TextInput accessibilityLabel="Trusted User Secret ID" value={entry} onChangeText={setEntry} editable={!locked} autoCapitalize="characters" autoCorrect={false} maxLength={80} placeholder="AB4821" placeholderTextColor={c.muted} style={{borderWidth:1,borderColor:c.border,borderRadius:11,color:c.ink,backgroundColor:c.canvas,padding:12,minHeight:52,fontSize:16,marginVertical:10}}/><Action c={c} title={busy==='send'?'Sending invitation...':'Send invitation'} icon="message" disabled={locked||!secretPattern.test(cleanSecret(entry))} onPress={send}/></>}
 <Note c={c}>An accepted relationship does not give access to live location, calls or SMS.</Note>
 {online?<View accessibilityLiveRegion="polite" style={{minHeight:42,justifyContent:'center'}}><Label color={c.ink} size={13} style={{lineHeight:19}}>{message|| (busy==='send'?'Please wait while your invitation is confirmed.':'')}</Label></View>:null}</Card>:null}
 {online?<>{!embedded?<SectionLabel c={c} title={isTrusted?'Your invitations and people':'Your registered contacts'}/>:null}<Action c={c} title={busy==='list'?'Refreshing relationships...':'Refresh relationships'} tone="outline" disabled={locked} onPress={()=>run('list',ticket=>readPeople(ticket))}/>
 {listMessage?<Note c={c}>{listMessage}</Note>:null}
 {!rows.length?<Card c={c}><Note c={c}>{loaded?'No registered relationships yet.':busy==='list'?'Loading relationships...':'Relationships not confirmed. Refresh to retrieve them.'}</Note></Card>:null}
 {rows.map(r=><Card c={c} key={r.id} style={{marginBottom:10}}><Label color={c.ink} size={17} weight="800">{r.otherName||(isTrusted?'Tisvike user':'Trusted User')}</Label><Label color={r.status==='active'?c.blue:c.muted} weight="700" style={{marginVertical:7}}>{statusText[r.status]}</Label><Note c={c}>{'Invited '+new Date(r.createdAt).toLocaleString()}</Note>{r.status==='pending'?<Note c={c}>{'Expires '+new Date(r.expiresAt).toLocaleString()}</Note>:null}{r.otherAvailable===false?<Note c={c}>The other account is currently unavailable.</Note>:null}{actionsFor(r,role).map(a=><Action key={a} c={c} title={busy===a+':'+r.id?'Updating...':actionText[a]} tone={a==='accept'?'primary':'outline'} disabled={locked||(a==='accept'&&r.otherAvailable===false)} onPress={()=>transition(r,a)}/>)}</Card>)}{cursor?<Action c={c} title={busy==='more'?'Loading more...':'Load more'} tone="outline" disabled={locked} onPress={()=>run('more',ticket=>readPeople(ticket,cursor))}/>:null}</>:null}
 {embedded?<>{!online?<Card c={c}><Note c={c}>Sign in and connect to manage registered Trusted Users.</Note></Card>:null}<Action c={c} title="Add Trusted User" tone="outline" disabled={!online||locked} onPress={()=>setInviteOpen(true)}/>{inviteOpen&&online?<Card c={c} style={{marginBottom:12}}><Label color={c.ink} size={18} weight="800">{isTrusted?'Your Secret ID':'Invite a Trusted User'}</Label><Note c={c}>{isTrusted?'Share your code privately with someone who wants to add you. It stays the same until you replace it. You decide which invitations to accept.':'Ask someone registered as a Trusted User for their Secret ID. This is separate from your existing phone-number contacts.'}</Note>
 {!online?<Note c={c}>Connect and confirm your account to manage registered relationships.</Note>:isTrusted?<>
 {secret?<><Label color={c.ink} size={secret.length===6?32:18} weight="800" style={{marginVertical:12,letterSpacing:secret.length===6?4:0}}>{secret}</Label><Action c={c} title="Share Secret ID" tone="outline" disabled={locked} onPress={()=>{if(onlineRef.current&&!scope.current.busy)Share.share({message:secret}).catch(()=>setMessage('Sharing could not be opened.'));}}/><Action c={c} title="Hide Secret ID" tone="outline" disabled={locked} onPress={()=>setSecret('')}/></>:<Action c={c} title={busy==='reveal'?'Retrieving code...':'Show Secret ID'} icon="lock" disabled={locked} onPress={()=>reveal(false)}/>}
 <Action c={c} title={busy==='rotate'?'Replacing code...':'Generate a new Secret ID'} tone="outline" disabled={locked} onPress={()=>confirm('Replace Secret ID','The previous ID will stop working for new invitations. Existing relationships remain unchanged.',()=>reveal(true))}/>
 </>:<><Label color={c.muted} size={12} weight="700">Secret ID</Label><TextInput accessibilityLabel="Trusted User Secret ID" value={entry} onChangeText={setEntry} editable={!locked} autoCapitalize="characters" autoCorrect={false} maxLength={80} placeholder="AB4821" placeholderTextColor={c.muted} style={{borderWidth:1,borderColor:c.border,borderRadius:11,color:c.ink,backgroundColor:c.canvas,padding:12,minHeight:52,fontSize:16,marginVertical:10}}/><Action c={c} title={busy==='send'?'Sending invitation...':'Send invitation'} icon="message" disabled={locked||!secretPattern.test(cleanSecret(entry))} onPress={send}/></>}
 <Note c={c}>An accepted relationship does not give access to live location, calls or SMS.</Note>
 {online?<View accessibilityLiveRegion="polite" style={{minHeight:42,justifyContent:'center'}}><Label color={c.ink} size={13} style={{lineHeight:19}}>{message|| (busy==='send'?'Please wait while your invitation is confirmed.':'')}</Label></View>:null}<Action c={c} title="Close invitation form" tone="outline" disabled={locked} onPress={()=>setInviteOpen(false)}/></Card>:null}</>:null}
 </View>;
}
