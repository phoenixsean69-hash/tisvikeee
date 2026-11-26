import React from 'react';
import { Image } from 'react-native';
const icons = {
  'arrow': require('../../assets/dark/arrow.png'),
  'back': require('../../assets/dark/back.png'),
  'book': require('../../assets/dark/book.png'),
  'brand': require('../../assets/dark/brand.png'),
  'car': require('../../assets/dark/car.png'),
  'check': require('../../assets/dark/check.png'),
  'clock': require('../../assets/dark/clock.png'),
  'fall': require('../../assets/dark/fall.png'),
  'grid': require('../../assets/dark/grid.png'),
  'home': require('../../assets/dark/home.png'),
  'info': require('../../assets/dark/info.png'),
  'lock': require('../../assets/dark/lock.png'),
  'message': require('../../assets/dark/message.png'),
  'mic': require('../../assets/dark/mic.png'),
  'pause': require('../../assets/dark/pause.png'),
  'phone': require('../../assets/dark/phone.png'),
  'pin': require('../../assets/dark/pin.png'),
  'play': require('../../assets/dark/play.png'),
  'route': require('../../assets/dark/route.png'),
  'shake': require('../../assets/dark/shake.png'),
  'shield': require('../../assets/dark/shield.png'),
  'user': require('../../assets/dark/user.png'),
  'volume': require('../../assets/dark/volume.png'),
  'warning': require('../../assets/dark/warning.png'),
};
export function Icon({ name, size = 24, color = '#F5F7FA', style }) {
  return <Image accessibilityIgnoresInvertColors accessible={false} source={icons[name] || icons.info} resizeMode="contain" style={[{width:size,height:size},name==='brand'?{}:{tintColor:color},style]} />;
}
