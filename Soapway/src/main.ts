import '@fontsource-variable/nunito/wght.css';
import './app/styles.css';
import { Game } from './app/game';
import { setLang, t } from './app/i18n';
import { loadSettings } from './app/save';
import { brokenScreen } from './app/ui/screens';
import { createView } from './view/scene';
import { type ViewApi } from './contracts';

const canvas = document.getElementById('tray') as HTMLCanvasElement;
let view: ViewApi | null = null;
try {
  view = createView(canvas);
} catch (error) {
  console.warn('Soapway cannot start:', error);
}

if (view) {
  window.__soapway = new Game(canvas, view).probe;
} else {
  setLang(loadSettings().lang);
  canvas.remove();
  document.getElementById('stage')!.append(brokenScreen(t().noWebgl.title, t().noWebgl.text, null));
}
