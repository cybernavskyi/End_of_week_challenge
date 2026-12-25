// The four colour themes. All colours are display (sRGB) values and stay so: the shaders work in display space.
import { type ThemeId } from '../contracts';

export interface Theme {
  /** ground: far and near end of the gradient */
  groundA: string;
  groundB: string;
  tray: string;
  /** soapy water: lit middle and deeper rim */
  waterA: string;
  waterB: string;
  /** outline of films and shadows: the darkest colour of the theme */
  ink: string;
  sand: string;
  burr: string;
  pins: readonly string[];
}

export const THEMES: Record<ThemeId, Theme> = {
  lagoon: {
    groundA: '#d6f6f0', groundB: '#9adfe8', tray: '#ff8f7a', waterA: '#72dbe0', waterB: '#3cb4cb',
    ink: '#0b5068', sand: '#f6dda4', burr: '#86cf62',
    pins: ['#ff6a5e', '#ffcf45', '#ff8fc4', '#8f86f2', '#ffa14a', '#7ddc8a'],
  },
  sherbet: {
    groundA: '#fff3e2', groundB: '#ffc9c2', tray: '#ff8db4', waterA: '#8ee8cd', waterB: '#55c9ab',
    ink: '#7a2759', sand: '#ffe6b0', burr: '#8a9f4c',
    pins: ['#ff9447', '#ff6f9f', '#ffe066', '#a98df0', '#5fbdf2', '#ff7d6b'],
  },
  meadow: {
    groundA: '#fbf9d0', groundB: '#c3e694', tray: '#ffc531', waterA: '#93dc7c', waterB: '#57b45c',
    ink: '#1f5030', sand: '#f7e2ae', burr: '#c06a4a',
    pins: ['#ff6b57', '#5a9cf5', '#ffffff', '#b47bea', '#ff9a3d', '#ff8cc0'],
  },
  dusk: {
    groundA: '#ffe3bd', groundB: '#eeb0d2', tray: '#ff9557', waterA: '#b79cf2', waterB: '#8767d6',
    ink: '#3a2070', sand: '#ffdfa6', burr: '#d9607a',
    pins: ['#ffc83d', '#ff7fae', '#6fd6c4', '#ff7659', '#fff0d8', '#7cb4ff'],
  },
};
