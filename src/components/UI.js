import {workspaceTabs} from '../navigation/workspaces';
import React from 'react';
import { View, Text, Pressable, StyleSheet, Switch, TextInput, Platform } from 'react-native';
import { Icon } from './Icons';
export { Icon } from './Icons';
export function Label({ children, color='#102544', size=14, weight='400', style, lines }) {
  return <Text numberOfLines={lines} style={[{fontFamily:Platform.OS==='android'?'sans-serif':undefined,fontSize:size,color,fontWeight:weight,includeFontPadding:false},style]}>{children}</Text>;
}
export function Brand({c,onPress}) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Tisvike home" style={{flexDirection:'row',alignItems:'center',gap:9}}>
    <Icon name="brand" size={35}/><View><Label color={c.ink} size={24} weight="900">TISVIKE</Label><Label color={c.muted} size={10} weight="600">Get home safely</Label></View>
  </Pressable>;
}
export function PreviewTag({c}) {return <Label color={c.orange} size={12} weight="700">APP IN DEVELOPMENT</Label>;}
export function ScreenHeading({eyebrow,title,subtitle,c}) {
  return <View style={{marginBottom:20}}>{eyebrow?<Label color={c.orange} size={11} weight="800" style={{letterSpacing:.6,marginBottom:8}}>{eyebrow}</Label>:null}
    <Label color={c.ink} size={29} weight="800" style={{lineHeight:35}}>{title}</Label>
    {subtitle?<Label color={c.muted} size={14} style={{marginTop:8,lineHeight:21}}>{subtitle}</Label>:null}</View>;
}
export function Action({title,hint,c,tone='primary',onPress,onLongPress,height=56,disabled=false,style,badge,icon}) {
  const outlined=tone==='outline'||tone==='soft';
  const bg=tone==='red'?c.dangerFill:outlined?(tone==='soft'?c.blueSoft:c.surface):c.blue;
  const fg=outlined?c.ink:c.trueWhite;
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={hint} disabled={disabled} onPress={onPress} onLongPress={onLongPress} delayLongPress={2000}
    style={({pressed})=>[ui.action,{minHeight:Math.min(height,96),backgroundColor:bg,borderWidth:outlined?1:0,borderColor:c.border,opacity:disabled ? .45 : pressed ? .78 : 1},style]}>
    {icon?<Icon name={icon} size={22} color={fg}/>:null}<View style={{flex:1}}><Label size={17} color={fg} weight="800">{title}</Label>{hint?<Label size={12} color={fg} style={{marginTop:5,lineHeight:17,opacity:.9}}>{hint}</Label>:null}</View>
    {badge?<Icon name={badge==='!'?'warning':'arrow'} color={fg} size={20}/>:null}</Pressable>;
}
export function Card({children,c,style,bg}) {return <View style={[ui.card,{backgroundColor:bg||c.surface,borderColor:c.border},style]}>{children}</View>;}
export function SectionLabel({title,right,c}) {return <View style={ui.sectionRow}><Label color={c.ink} size={17} weight="800" style={{flex:1}}>{title}</Label>{right?<Label color={c.muted} size={12}>{right}</Label>:null}</View>;}
export function Choice({title,description,selected,onPress,c,tone='blue'}) {return <Pressable accessibilityRole="radio" accessibilityState={{checked:selected}} onPress={onPress} style={({pressed})=>[ui.choice,{backgroundColor:selected?c.blueSoft:c.surface,borderColor:selected?c.blue:c.border,opacity:pressed ? .8 : 1}]}><View style={{flex:1}}><Label color={c.ink} size={17} weight="800">{title}</Label>{description?<Label color={c.muted} size={13} style={{marginTop:5,lineHeight:18}}>{description}</Label>:null}</View>{selected?<Icon name="check" color={c.blue}/>:<Icon name="arrow" color={c.muted}/>}</Pressable>;}
export function MiniButton({label,onPress,c,danger=false}) {return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({pressed})=>[ui.mini,{borderColor:danger?c.red:c.border,opacity:pressed ? .65 : 1}]}><Label color={danger?c.red:c.ink} size={13} weight="700">{label}</Label></Pressable>;}
export function Field({label,value,onChangeText,placeholder,c,keyboardType='default'}) {return <View style={{marginBottom:14}}><Label color={c.muted} size={12} weight="700" style={{marginBottom:8}}>{label}</Label><TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder} keyboardType={keyboardType} placeholderTextColor={c.muted} selectionColor={c.orange} style={[ui.input,{fontFamily:Platform.OS==='android'?'sans-serif':undefined,backgroundColor:c.canvas,color:c.ink,borderColor:c.border}]}/></View>;}
export function SettingSwitch({title,description,value,onValueChange,c}) {return <View style={[ui.setting,{borderBottomColor:c.border}]}><View style={{flex:1,paddingRight:12}}><Label color={c.ink} size={15} weight="700">{title}</Label>{description?<Label color={c.muted} size={12} style={{marginTop:5,lineHeight:18}}>{description}</Label>:null}</View><Switch accessibilityLabel={title} value={!!value} onValueChange={onValueChange} trackColor={{false:c.border,true:c.blue}} thumbColor={c.trueWhite}/></View>;}
// Workspace tab configuration is kept separate from the UI.
export function BottomNav({active,onSelect,c,mode='user'}) {return <View style={[ui.nav,{backgroundColor:c.canvas,borderTopColor:c.border}]}>{workspaceTabs(mode).map(t=>{const selected=active===t.id;const color=t.id==='sos'?c.red:selected?c.blue:c.muted;return <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{selected}} accessibilityLabel={t.label} onPress={()=>onSelect(t.id)} style={ui.navItem}><View style={{paddingVertical:6,paddingHorizontal:13,borderRadius:10,backgroundColor:selected?(t.id==='sos'?c.redSoft:c.blueSoft):'transparent'}}><Icon name={t.icon} size={24} color={color}/></View><Label size={11} color={color} weight={selected?'800':'600'}>{t.label}</Label></Pressable>;})}</View>;}
export function ToolRow({c,icon,title,description,onPress,tone='orange'}) {return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({pressed})=>[ui.toolRow,{backgroundColor:c.surface,borderColor:c.border,opacity:pressed ? .78 : 1}]}><View style={{width:44,height:44,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:tone==='red'?c.redSoft:c.orangeSoft}}><Icon name={icon} color={tone==='red'?c.red:c.orange} size={23}/></View><View style={{flex:1}}><Label color={c.ink} size={16} weight="800">{title}</Label>{description?<Label color={c.muted} size={12} style={{marginTop:4,lineHeight:18}}>{description}</Label>:null}</View><Icon name="arrow" color={c.muted} size={18}/></Pressable>;}
const ui=StyleSheet.create({action:{width:'100%',borderRadius:13,flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:16,paddingVertical:14,marginBottom:10},card:{borderWidth:1,borderRadius:16,padding:16},sectionRow:{marginTop:22,marginBottom:10,flexDirection:'row',alignItems:'center',gap:8},choice:{minHeight:70,borderWidth:1,borderRadius:13,padding:14,flexDirection:'row',alignItems:'center',gap:10,marginBottom:10},mini:{minHeight:44,borderWidth:1,borderRadius:10,paddingHorizontal:13,justifyContent:'center',alignItems:'center'},input:{height:52,borderWidth:1,borderRadius:11,paddingHorizontal:13,fontSize:16},setting:{flexDirection:'row',alignItems:'center',paddingVertical:14,borderBottomWidth:1},nav:{borderTopWidth:1,flexDirection:'row',paddingTop:7,paddingBottom:10,minHeight:72},navItem:{flex:1,alignItems:'center',justifyContent:'center',gap:3},toolRow:{minHeight:74,borderWidth:1,borderRadius:14,flexDirection:'row',alignItems:'center',gap:12,padding:12,marginBottom:9}});
