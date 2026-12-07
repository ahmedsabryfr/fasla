/* Skins ("pasta flavours"): data. A skin is {name, body: base colour, blush, over: ramp steps that replace the computed
   ones}. The five-step light ramp itself is kit.ramp(). Adding a skin is adding an entry here. */
import {ramp} from './kit.js';

export const SKINS = {
  egg:     {name: 'Classic egg', body: '#ffc95c', blush: '#ff7d6b', over: {mid: '#f7ae4a', core: '#ea8a3a', rim: '#f39a52', light: '#ffdd8a', spec: '#fff7dc'}},
  spinach: {name: 'Spinach',     body: '#9fd872', blush: '#ff7d6b', over: {mid: '#82c25c', core: '#5f9e48', rim: '#77a85a', light: '#c4ec95'}},
  ink:     {name: 'Squid ink',   body: '#77707f', blush: '#ff8fa3', over: {mid: '#635c6d', core: '#4b4456', rim: '#5e5068', light: '#958ea0', spec: '#d9d3e2'}},
  tomato:  {name: 'Tomato',      body: '#ff8d6e', blush: '#d93a3a', over: {mid: '#f2724f', core: '#d9523d', rim: '#e5604c', light: '#ffb196'}},
  wheat:   {name: 'Whole wheat', body: '#ddab74', blush: '#ff7d6b', over: {mid: '#cb945f', core: '#ad7347', rim: '#bd8155', light: '#eecb9a'}},
};

// a skin by key, or a skin object as is (a studio can pass {body, blush, over} without registering it)
export const skinOf = s => (typeof s === 'string' ? SKINS[s] : s) || SKINS.egg;
export const skinRamp = fl => ramp(fl.body, {over: fl.over || {}});
