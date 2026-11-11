import React from 'react';
import {
  View, Text, Pressable, StyleSheet, Switch, TextInput,
} from 'react-native';

export function Label({ children, color, size = 14, weight = '400', style, lines }) {
  return (
    <Text numberOfLines={lines} style={[{ fontSize: size, color, fontWeight: weight, includeFontPadding: false }, style]}>
      {children}
    </Text>
  );
}

export function Brand({ c, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Tisvike home" style={ui.brandWrap}>
      <View style={[ui.brandMark, { backgroundColor: c.blue }]}>
        <Label size={22} color={c.white} weight="900">T</Label>
        <View style={[ui.brandStripe, { backgroundColor: c.orange }]} />
      </View>
      <View>
        <Label size={21} color={c.ink} weight="900" style={{ letterSpacing: -0.8 }}>Tisvike</Label>
        <Label color={c.muted} size={11} weight="700" style={{ letterSpacing: 1.1 }}>SAFE WAY HOME</Label>
      </View>
    </Pressable>
  );
}

export function PreviewTag({ c }) {
  return (
    <View style={[ui.previewTag, { borderColor: c.border, backgroundColor: c.white }]}>
      <View style={[ui.tinyDot, { backgroundColor: c.orange }]} />
      <Label color={c.muted} size={11} weight="800">UI PREVIEW</Label>
    </View>
  );
}

export function ScreenHeading({ eyebrow, title, subtitle, c }) {
  return (
    <View style={{ marginBottom: 22 }}>
      {eyebrow ? <Label color={c.orange} size={12} weight="900" style={{ letterSpacing: 1.2, marginBottom: 7 }}>{eyebrow}</Label> : null}
      <Label color={c.ink} size={30} weight="900" style={{ letterSpacing: -0.9, lineHeight: 35 }}>{title}</Label>
      {subtitle ? <Label color={c.muted} size={15} style={{ marginTop: 9, lineHeight: 21 }}>{subtitle}</Label> : null}
    </View>
  );
}

export function Action({ title, hint, c, tone = 'primary', onPress, onLongPress, height = 73, disabled = false, style, badge }) {
  const bg = tone === 'blue' ? c.blue : tone === 'red' ? c.red : tone === 'orange' ? c.orange
    : tone === 'outline' ? c.white : tone === 'soft' ? c.primarySoft : c.primary;
  const outlined = tone === 'outline' || tone === 'soft';
  const fg = outlined ? c.ink : c.white;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={2000}
      style={({ pressed }) => [
        ui.action,
        {
          minHeight: height,
          backgroundColor: bg,
          borderWidth: outlined ? 1.3 : 0,
          borderColor: tone === 'soft' ? c.primary : c.border,
          opacity: disabled ? 0.45 : pressed ? 0.82 : 1,
        },
        style,
      ]}
    >
      <View style={{ flex: 1 }}>
        <Label size={21} weight="900" color={fg} style={{ letterSpacing: -0.3 }}>{title}</Label>
        {hint ? <Label size={12} color={fg} weight="500" style={{ marginTop: 6, opacity: outlined ? 0.75 : 0.86 }}>{hint}</Label> : null}
      </View>
      {badge ? <View style={[ui.actionBadge, { backgroundColor: outlined ? c.white : '#FFFFFF29', borderColor: outlined ? c.border : '#FFFFFF55' }]}><Label size={15} weight="900" color={fg}>{badge}</Label></View> : null}
    </Pressable>
  );
}

export function Card({ children, c, style, bg }) {
  return (
    <View style={[ui.card, { backgroundColor: bg || c.white, borderColor: c.border }, style]}>
      {children}
    </View>
  );
}

export function SectionLabel({ title, right, c }) {
  return (
    <View style={ui.sectionRow}>
      <Label size={17} color={c.ink} weight="900">{title}</Label>
      {right ? <Label size={12} color={c.muted}>{right}</Label> : null}
    </View>
  );
}

export function Choice({ title, description, selected, onPress, c, tone = 'blue' }) {
  const color = tone === 'orange' ? c.orange : c.blue;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [ui.choice, {
        backgroundColor: selected ? (tone === 'orange' ? c.orangeSoft : c.blueSoft) : c.white,
        borderColor: selected ? color : c.border,
        borderWidth: selected ? 2 : 1.2,
        opacity: pressed ? 0.75 : 1,
      }]}
    >
      <View style={{ flex: 1 }}>
        <Label size={18} color={c.ink} weight="800">{title}</Label>
        {description ? <Label size={13} color={c.muted} style={{ marginTop: 5 }}>{description}</Label> : null}
      </View>
      <View style={[ui.choiceDot, { borderColor: selected ? color : c.border, backgroundColor: selected ? color : c.white }]}>
        {selected ? <View style={ui.whiteDot} /> : null}
      </View>
    </Pressable>
  );
}

export function MiniButton({ label, onPress, c, danger = false }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [ui.miniButton, { borderColor: danger ? c.red : c.border, opacity: pressed ? 0.6 : 1 }]}>
      <Label size={13} color={danger ? c.red : c.ink} weight="800">{label}</Label>
    </Pressable>
  );
}

export function Field({ label, value, onChangeText, placeholder, c, keyboardType = 'default' }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Label size={12} weight="800" color={c.muted} style={{ marginBottom: 8 }}>{label}</Label>
      <TextInput
        accessibilityLabel={label} value={value} onChangeText={onChangeText}
        keyboardType={keyboardType} placeholder={placeholder} placeholderTextColor={c.muted}
        style={[ui.input, { borderColor: c.border, color: c.ink, backgroundColor: c.white }]}
      />
    </View>
  );
}

export function SettingSwitch({ title, description, value, onValueChange, c }) {
  return (
    <View style={ui.settingSwitch}>
      <View style={{ flex: 1, paddingRight: 16 }}>
        <Label color={c.ink} size={16} weight="800">{title}</Label>
        {description ? <Label color={c.muted} size={12} style={{ marginTop: 5 }}>{description}</Label> : null}
      </View>
      <Switch value={value} onValueChange={onValueChange}
        accessibilityLabel={title} trackColor={{ false: c.border, true: c.blue }} thumbColor={c.white} />
    </View>
  );
}

const TABS = [
  { id: 'home', label: 'Home', mark: 'H' },
  { id: 'ride', label: 'Ride', mark: 'R' },
  { id: 'sos', label: 'SOS', mark: '!' },
  { id: 'profile', label: 'Profile', mark: 'P' },
];

export function BottomNav({ active, onSelect, c }) {
  return (
    <View style={[ui.nav, { backgroundColor: c.white, borderTopColor: c.border }]}>
      {TABS.map((tab) => {
        const isActive = tab.id === active;
        const color = tab.id === 'sos' ? c.red : isActive ? c.blue : c.muted;
        return (
          <Pressable key={tab.id} accessibilityRole="tab" accessibilityLabel={tab.label}
            accessibilityState={{ selected: isActive }} onPress={() => onSelect(tab.id)}
            style={({ pressed }) => [ui.navItem, { opacity: pressed ? 0.6 : 1 }]}>
            <View style={[ui.navMark, { backgroundColor: isActive ? (tab.id === 'sos' ? c.redSoft : c.blueSoft) : 'transparent', borderColor: isActive ? (tab.id === 'sos' ? c.red : c.blue) : 'transparent' }]}>
              <Label color={color} size={15} weight="900">{tab.mark}</Label>
            </View>
            <Label color={color} size={12} weight={isActive ? '900' : '700'}>{tab.label}</Label>
          </Pressable>
        );
      })}
    </View>
  );
}

const ui = StyleSheet.create({
  brandWrap: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  brandMark: { width: 43, height: 43, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  brandStripe: { position: 'absolute', width: 21, height: 4, borderRadius: 3, bottom: 8, right: 6 },
  previewTag: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 100, gap: 6 },
  tinyDot: { width: 6, height: 6, borderRadius: 6 },
  action: { width: '100%', borderRadius: 18, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 22, paddingVertical: 19, marginBottom: 12 },
  actionBadge: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginLeft: 10 },
  card: { borderWidth: 1.2, borderRadius: 18, padding: 17 },
  sectionRow: { marginTop: 23, marginBottom: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  choice: { minHeight: 78, borderRadius: 17, padding: 17, flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  choiceDot: { width: 25, height: 25, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  whiteDot: { width: 9, height: 9, borderRadius: 6, backgroundColor: 'white' },
  miniButton: { borderWidth: 1.2, minHeight: 42, paddingHorizontal: 15, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  input: { borderWidth: 1.3, borderRadius: 13, padding: 14, height: 54, fontSize: 16 },
  settingSwitch: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13 },
  nav: { borderTopWidth: 1, flexDirection: 'row', paddingTop: 8, paddingBottom: 7, minHeight: 78 },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  navMark: { width: 32, height: 29, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
