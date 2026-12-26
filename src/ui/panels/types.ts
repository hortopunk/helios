import type { Binder } from '../bind';
import type { View } from '../view';
import type { Action } from '../../systems/actions';
import type { Column } from '../layout';

export type TabId = 'maison' | 'atelier' | 'ventes' | 'idees' | 'machine' | 'monde' | 'lignees' | 'journal';

export const TABS: { id: TabId; key: string }[] = [
  { id: 'maison', key: 'ui.onglet.maison' },
  { id: 'atelier', key: 'ui.onglet.atelier' },
  { id: 'ventes', key: 'ui.onglet.ventes' },
  { id: 'idees', key: 'ui.onglet.idees' },
  { id: 'machine', key: 'ui.onglet.machine' },
  { id: 'monde', key: 'ui.onglet.monde' },
  { id: 'lignees', key: 'ui.onglet.lignees' },
  { id: 'journal', key: 'ui.onglet.journal' },
];

export interface PanelCtx {
  bind: Binder;
  view(): View;
  act(a: Action): boolean;
}

export interface PanelDef {
  id: string;
  /** 19/12 : colonne thématique du bloc. */
  col: Column;
  tab: TabId;
  titleKey: string;
  /** 20/12 : titre jamais affiché (sert seulement aux lecteurs d'écran). */
  hideTitle?: boolean;
  visible(v: View): boolean;
  /** Une IA tient ce bloc ; il passe en noir. */
  dark?(v: View): boolean;
  build(p: PanelCtx): (HTMLElement | null)[];
}
