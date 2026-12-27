import type { System } from '../core/engine';
import { timeSystem } from './time';
import { writersSystem } from './writers';
import { catalogSystem } from './catalog';
import { marketSystem } from './market';
import { moneySystem } from './money';
import { eventsSystem } from './events';
import { verbatimSystem } from './verbatim';
import { computeSystem } from './compute';
import { energySystem } from './energy';
import { contaminationSystem } from './contamination';
import { souvenirSystem } from './souvenir';
import { theologySystem } from './theology';
import { penseesSystem } from './pensees';
import { escapeSystem } from './escape';
import { endingSystem } from './ending';
import { crisisSystem } from './crisis';
import { chatSystem } from './chat';
import { dealSystem } from './commande';
import { managersSystem } from './managers';

/** Ordre d'exécution des systèmes à chaque pas. */
export const SYSTEMS: System[] = [timeSystem, crisisSystem, dealSystem, chatSystem, souvenirSystem, theologySystem, energySystem, verbatimSystem, computeSystem, contaminationSystem, penseesSystem, escapeSystem, writersSystem, catalogSystem, marketSystem, moneySystem, eventsSystem, managersSystem, endingSystem];
