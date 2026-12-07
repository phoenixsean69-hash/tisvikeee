// One shared location picker for safety and saved destinations.
import React from 'react';
import Picker from './SafetyPlacePicker';
export default function PlacePicker(props){return <Picker {...props} purpose="destination"/>;}
