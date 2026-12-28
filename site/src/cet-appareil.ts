// Comment un appareil se présente aux autres de la même personne : « Firefox sur Windows ».

import type { AutreAppareil } from './etat';
import { sorteDIci } from './vue';

const NAVIGATEURS: [RegExp, string][] = [
  [/Edg/, 'Edge'],
  [/OPR/, 'Opera'],
  [/SamsungBrowser/, 'Samsung Internet'],
  [/Firefox|FxiOS/, 'Firefox'],
  [/Chrome|CriOS/, 'Chrome'],
  [/Safari/, 'Safari'],
];
const SYSTEMES: [RegExp, string][] = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/CrOS/, 'ChromeOS'],
  [/Mac OS X/, 'Mac'],
  [/Linux/, 'Linux'],
];

export function sePresenter(): Pick<AutreAppareil, 'sorte' | 'navigateur'> {
  const trouver = (liste: [RegExp, string][]) => liste.find(([motif]) => motif.test(navigator.userAgent))?.[1];
  const [navigateur, systeme] = [trouver(NAVIGATEURS) ?? 'Un navigateur', trouver(SYSTEMES)];
  // Un iPad se présente comme un Mac.
  const sur = systeme === 'Mac' && navigator.maxTouchPoints > 1 ? 'iPad' : systeme;
  return { sorte: sorteDIci(), navigateur: sur ? `${navigateur} sur ${sur}` : navigateur };
}
