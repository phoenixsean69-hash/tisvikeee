import React,{forwardRef,useEffect,useImperativeHandle,useMemo,useRef} from 'react';
import {Platform} from 'react-native';
import {WebView} from 'react-native-webview';
import {mapDocument,tileProvider,validMapPoint} from '../services/map-document';
const tiles=tileProvider(process.env.EXPO_PUBLIC_TISVIKE_WAYS_TILES_URL,__DEV__);
// One document per mounted map, regardless of GPS changes or React renders.
export default forwardRef(function SharedMap({mode,onMessage,onError},ref){
 const native=useRef(null),frame=useRef(null),callbacks=useRef({onMessage,onError});callbacks.current={onMessage,onError};
 const html=useMemo(()=>mapDocument(mode,tiles),[mode]);
 const source=useMemo(()=>({html,baseUrl:'https://tisvike.vercel.app/'}),[html]);
 function receive(text){try{const m=JSON.parse(text);if(['ready','error','moving','point'].includes(m.type))callbacks.current.onMessage?.(m);}catch(_){} }
 useEffect(()=>{if(Platform.OS!=='web')return;const listener=e=>{if(e.source===frame.current?.contentWindow&&typeof e.data==='string')receive(e.data);};window.addEventListener('message',listener);return()=>window.removeEventListener('message',listener);},[]);
 useImperativeHandle(ref,()=>({send(p){if(!validMapPoint(p)||!['jump','fix'].includes(p.type))return;const text=JSON.stringify(p);if(Platform.OS==='web')frame.current?.contentWindow?.postMessage(text,'*');else native.current?.injectJavaScript('window.tisvikeCommand && window.tisvikeCommand('+text+');true;');}}),[]);
 if(Platform.OS==='web')return React.createElement('iframe',{ref:frame,title:mode==='picker'?'Location picker':'Live driver map',srcDoc:html,sandbox:'allow-scripts',referrerPolicy:'strict-origin-when-cross-origin',style:{border:0,width:'100%',height:'100%',display:'block',background:'#e9eef2'},onError:()=>callbacks.current.onError?.()});
 return <WebView ref={native} source={source} originWhitelist={['https://tisvike.vercel.app','about:blank']} javaScriptEnabled domStorageEnabled={false} scrollEnabled={false} nestedScrollEnabled={false} bounces={false} overScrollMode="never" applicationNameForUserAgent="Tisvike/3.4" onMessage={e=>receive(e.nativeEvent.data)} onError={()=>callbacks.current.onError?.()} onShouldStartLoadWithRequest={r=>['about:blank','https://tisvike.vercel.app/','https://tisvike.vercel.app'].includes(r.url)} style={{flex:1,backgroundColor:'#E9EEF2'}}/>;
});
