// Isolated in-memory UI rehearsal. Never a transport authorization or live trip.
export const INITIAL_DRIVER_DEMO = Object.freeze({phase:'idle',completed:0});
const transitions={idle:{start:'incoming'},incoming:{accept:'pickup',decline:'declined'},pickup:{arrive:'arrived',cancel:'cancelled'},arrived:{collect:'active',cancel:'cancelled'},active:{complete:'completed'},declined:{start:'incoming'},cancelled:{start:'incoming'},completed:{start:'incoming'}};
export function reduceDriverDemo(state,event){
  if(event==='reset') return INITIAL_DRIVER_DEMO;
  if(!state || !Object.hasOwn(transitions,state.phase) || typeof event!=='string') return state;
  const allowed=transitions[state.phase];
  if(!Object.hasOwn(allowed,event)) return state;
  return {phase:allowed[event],completed:state.completed+(event==='complete'?1:0)};
}
export function demoInProgress(phase){return ['incoming','pickup','arrived','active'].includes(phase);}
export const SAMPLE_RIDE=Object.freeze({passenger:'Demo passenger',pickup:'Demo pickup A',destination:'Demo destination B',distance:'6.4 km',time:'18 min',fare:'US$ 4.00'});
