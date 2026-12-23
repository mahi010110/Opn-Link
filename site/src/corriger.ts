// Corriger une feuille close, chez celui qui l'a signée : ce qu'elle doit dire d'une personne, et à qui
// ça part. La correction s'ajoute à la feuille, et y reste visible (règle 5).

import { type Creneau, type Demi, bornes, enJour } from './creneaux';
import type { Correction } from './etat';
import { enMots } from './feuilles';
import { lireHeure } from './horaires';
import type { Page } from './pages';
import { afficher, champDeTexte, esc, heure, ic, remplacer } from './vue';

export interface PourUneCorrection {
  qui: string;
  classe: string;
  creneau: Creneau;
  /// « mardi 17 novembre 2026, matin »
  quand: string;
  /// Les horaires de la classe quand l'appel s'est clos.
  horaires: { matin: string; apres_midi: string };
  /// Ce que la feuille dit pour l'instant.
  dit: Correction;
  /// Ceux qui recevront la correction : « Julien Morel, Sandrine Robert et Karim Benali ».
  aQui: (present: boolean) => string;
  /// Ce que son tuteur verra de cette demi-journée, s'il la voit.
  auTuteur: (present: boolean) => 'present' | 'absent' | undefined;
  faits: () => string;
  retour: () => void;
  corriger: (c: Correction) => void;
}

type Champ = 'arrivee' | 'depart' | 'motif';
const UNE_HEURE_MS = 3_600_000;

export function corriger(o: PourUneCorrection): Page {
  const { demi } = o.creneau;
  const cours = (d: Demi) => bornes({ ...o.creneau, demi: d }, o.horaires);
  const [debut, fin] = cours(demi);
  const [auPlusTot, auPlusTard] = demi === 'matin' ? [debut - UNE_HEURE_MS, cours('apres-midi')[0]] : [cours('matin')[1], Infinity];
  const enTexte = (ms?: number) => (ms ? heure(ms) : '');
  // Pendant le cours, on corrige une absence quand la personne arrive.
  const arrive = !o.dit.present && Date.now() > debut && Date.now() < fin ? Date.now() : undefined;

  let present = true;
  let saisi: Record<Champ, string> = { arrivee: enTexte(o.dit.arrivee ?? arrive), depart: enTexte(o.dit.depart), motif: '' };
  let erreurs: Partial<Record<Champ, string>> = {};

  // L'écran ne se réécrit pas pendant qu'on tape : ce qui est tapé se lit dans les champs.
  const tape = (champ: Champ) => (document.getElementById(champ) as HTMLInputElement | null)?.value ?? saisi[champ];
  const changer = (ce: () => void) => {
    saisi = { arrivee: tape('arrivee'), depart: tape('depart'), motif: tape('motif') };
    ce();
    rendre();
  };
  /// L'heure tapée, ce jour-là. Celle que la feuille a notée garde ses secondes tant qu'on n'y touche pas.
  const heureDe = (champ: 'arrivee' | 'depart'): number | undefined => {
    if (tape(champ) === enTexte(o.dit[champ])) return o.dit[champ];
    const [heures, minutes] = lireHeure(tape(champ))?.split(':').map(Number) ?? [];
    return heures === undefined ? undefined : enJour(o.creneau.date).setHours(heures, minutes);
  };
  const correction = (): Correction => {
    const motif = tape('motif').normalize('NFC').replace(/\s+/g, ' ').trim() || undefined;
    return present ? { present, arrivee: heureDe('arrivee'), depart: heureDe('depart'), motif } : { present, motif };
  };

  const fauteDHeure = (champ: 'arrivee' | 'depart'): string | undefined => {
    if (!present || !tape(champ).trim()) return undefined;
    const h = heureDe(champ);
    if (h === undefined) return 'Écris l’heure comme 9 h 40.';
    if (h > Date.now()) return 'Cette heure n’est pas encore passée.';
    if (h < auPlusTot || h >= auPlusTard) return `Cette feuille est celle ${demi === 'matin' ? 'du matin' : 'de l’après-midi'}, ${heure(debut)} à ${heure(fin)}.`;
    return undefined;
  };
  const fautes = (c: Correction): typeof erreurs => {
    const [arrivee, depart] = [fauteDHeure('arrivee'), fauteDHeure('depart')];
    if (arrivee || depart) return { arrivee, depart };
    if (c.arrivee && c.depart && c.depart <= c.arrivee) return { depart: 'Le départ vient après l’arrivée.' };
    if (!c.arrivee && !c.depart && !c.motif) return { motif: present ? 'Donne une heure, ou dis pourquoi.' : 'Dis pourquoi.' };
    return {};
  };
  const rienNeChange = (c: Correction) => c.present === o.dit.present && c.arrivee === o.dit.arrivee && c.depart === o.dit.depart && !c.motif;
  const valider = () => {
    const c = correction();
    const trouvees = fautes(c);
    if (rienNeChange(c) && !trouvees.arrivee && !trouvees.depart) return o.retour();
    if (Object.keys(trouvees).length) return changer(() => (erreurs = trouvees));
    o.corriger(c);
  };

  const apercu = () => {
    const [aQui, auTuteur] = [o.aQui(present), o.auTuteur(present)];
    remplacer(
      'apercu',
      `<p>La feuille dira : ${enMots(correction())}<span class="mono">ce qu’elle dit maintenant y reste visible</span></p>
       <p>La correction ${aQui ? `part à ${esc(aQui)}` : 'reste sur cet appareil'}${auTuteur ? `<span class="mono">son tuteur verra ${enMots({ present: auTuteur === 'present' })}, jamais pourquoi</span>` : ''}</p>`,
    );
  };
  const choix = (valeur: boolean, libelle: string) =>
    `<label><input type="radio" name="dira" value="${valeur}"${present === valeur ? ' checked' : ''}><span class="rond"></span>${libelle}</label>`;
  const uneHeure = (champ: 'arrivee' | 'depart', libelle: string, duCours: number) =>
    `<div class="bloc">${champDeTexte(champ, `${libelle}, si ce n’est pas à ${heure(duCours)}`, saisi[champ], ' inputmode="numeric" autocomplete="off"', erreurs[champ])}</div>`;

  const rendre = () => {
    afficher(
      'tel',
      'Corriger la feuille',
      `<header class="barre"><h1 class="barre-titre">Feuille</h1><span class="mono">${esc(o.classe)}</span></header>
       <main class="page">
         <section><h2 class="tres-gros" tabindex="-1">${esc(o.qui)}</h2><p class="mono">${o.quand}<br>la feuille dit : ${enMots(o.dit)}</p></section>
         ${o.dit.present ? `<section class="bloc"><p class="etiquette" id="dira">Ce qu’elle doit dire</p><div class="choix" role="radiogroup" aria-labelledby="dira">${choix(true, 'Une présence')}${choix(false, 'Une absence')}</div></section>` : ''}
         ${present ? uneHeure('arrivee', 'Arrivée', debut) + uneHeure('depart', 'Départ', fin) : ''}
         <div class="bloc">${champDeTexte('motif', 'Pourquoi', saisi.motif, ' maxlength="120" autocomplete="off"', erreurs.motif)}<p class="mono">On le lit sur la feuille et dans son PDF : rien de médical ici.</p></div>
         <div class="faits-liste" id="apercu"></div>
       </main>
       <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button><button class="touche" data-geste="valider">${ic('pencil', 'ic-24')}<span>Corriger la feuille</span></button></div><div id="faits"></div></footer>`,
      { retour: o.retour, valider },
    );
    apercu();
    remplacer('faits', o.faits());
    const page = document.querySelector('main')!;
    page.oninput = apercu;
    for (const radio of page.querySelectorAll<HTMLInputElement>('[name="dira"]')) {
      radio.onchange = () => changer(() => ([present, erreurs] = [radio.value === 'true', {}]));
    }
  };
  return { aFinir: true, rendre };
}
