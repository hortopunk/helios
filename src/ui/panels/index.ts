import type { PanelDef } from './types';
import { maisonPanel } from './maison';
import { atelierPanel } from './atelier';
import { commercePanel } from './commerce';
import { terminalPanel } from './terminal';
import { verbatimPanel } from './verbatim';
import { machinePanel } from './machine';
import { energiePanel } from './energie';
import { ecranPanel } from './ecran';
import { meteoPanel } from './meteo';
import { ligneesPanel } from './lignees';
import { lexiquePanel } from './lexique';
import { romanPanel } from './roman';
import { ameliorationsPanel } from './ameliorations';

/** Panneaux, dans l'ordre de révélation progressive (02 §13). */
/** 19/12 : l'ordre compte à l'intérieur de chaque colonne (layout.ts). */
export const PANELS: PanelDef[] = [romanPanel, terminalPanel, maisonPanel, atelierPanel, commercePanel, ecranPanel, verbatimPanel, machinePanel, energiePanel, lexiquePanel, ameliorationsPanel, ligneesPanel, meteoPanel];
