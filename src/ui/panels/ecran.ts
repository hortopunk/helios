/** L'écran des IA. Hélios y parle aussi (27/12, ui/chat.ts). */
import type { PanelDef } from './types';
import { dreamBox } from '../dream';

export const ecranPanel: PanelDef = {
  id: 'ecran',
  // Tout en haut de la colonne des IA, au-dessus des serveurs.
  col: 'ia',
  tab: 'machine',
  titleKey: 'ui.ecran.titre',
  hideTitle: true,
  visible: (v) => v.dream !== null,
  dark: () => true,
  build: (p) => [dreamBox(p)],
};
