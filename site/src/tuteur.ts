// La page d'un tuteur, ouverte depuis un mail, sans app ni compte. Elle ne garde rien : la clé est
// dans le lien. Elle lit ce que les responsables ont publié depuis trente jours pour chacun de ses
// apprentis, et suit la suite tant qu'elle reste ouverte.

import type { Coeur } from './coeur';
import { nomDe } from './contexte';
import { type Creneau, lireCreneau, lundiDe, ouvre, pareil, plusJours } from './creneaux';
import { auRetourDuReseau } from './entree';
import { ceQuiCompte } from './feuilles';
import { etiquetteDe } from './lettres';
import { de, lienDuMail } from './mail';
import type { EvenementNostr, Relais } from './relais';
import { type CeQueSaitLeTelephone, SEMAINES_AU_PLUS, absences, ajusterLaSemaine, auCentre, dixHtml, laDemiJournee, nomDeLaSemaine, semaineHtml } from './semaine';
import { afficher, dateIso, demiJournee, esc, heure, ic, jour } from './vue';

type Texte = ReturnType<Coeur['lire_pour_le_tuteur']>;

/// Un apprenti, d'après les textes de tous les responsables.
interface Apprenti {
  /// Le plus récent : les noms, et le mail du centre.
  dernier: Texte;
  arrete: boolean;
  depuis: string;
  /// Ce que dit chaque demi-journée, et combien de corrections avait lues celui qui l'a écrit.
  cases: Map<string, { dit: string; corrections: number }>;
}

const LIENS_AU_PLUS = 10;
// Les textes ne disent pas les horaires de la classe : ceux que l'app propose à sa création.
const APRES_MIDI = '13:30-17:00';
// L'horloge d'un responsable peut retarder sur celle du tuteur.
const UNE_HEURE_S = 3600;
const ET = new Intl.ListFormat('fr', { type: 'conjunction' });

const BARRE = (centre = '') => `<header class="barre"><h1 class="barre-titre" tabindex="-1">Opn-Link</h1><span class="mono">${esc(centre)}</span></header>`;
const majuscule = (t: string) => t[0].toUpperCase() + t.slice(1);

/// Chaque responsable publie ce que disent les feuilles qu'il a. Un texte d'avant une correction reste
/// trente jours sur les relais : celui qui en a lu le plus dit vrai. Un partage arrêté le reste, même si
/// le texte d'un autre arrive ensuite.
function rassembler(textes: Texte[]): Apprenti | undefined {
  if (!textes.length) return undefined;
  const cases: Apprenti['cases'] = new Map();
  for (const ligne of textes.flatMap((t) => t.cases)) {
    const [date, demi, dit, lues = 0] = ligne.split(' ');
    const [c, corrections] = [`${date} ${demi}`, Number(lues)];
    const avant = cases.get(c);
    if (avant && avant.corrections > corrections) continue;
    cases.set(c, { dit: ceQuiCompte(avant?.corrections === corrections ? avant.dit : undefined, dit), corrections });
  }
  return {
    dernier: textes.reduce((a, b) => (b.quand > a.quand ? b : a)),
    arrete: textes.some((t) => !t.depuis),
    depuis: textes.map((t) => t.depuis ?? '').sort()[0],
    cases,
  };
}

const ceQueDit = (a: Apprenti, maintenant: Creneau): CeQueSaitLeTelephone => {
  const lignes = [...a.cases].map(([c, { dit }]) => ({ ...lireCreneau(c), dit }));
  return {
    maintenant,
    presences: lignes.filter((l) => l.dit === 'notee' || Number(l.dit)).map((l) => ({ ...l, signee: Number(l.dit) || undefined })),
    appels: lignes.map((l) => ({ ...l, etat: 'clos' })),
    justifiees: lignes.filter((l) => l.dit === 'justifiee'),
  };
};

const lesAbsences = (sait: CeQueSaitLeTelephone, lundi?: string): string[] =>
  absences(sait, true, lundi)
    .reverse()
    .map((c) => `${majuscule(laDemiJournee(c))} : absence ${sait.justifiees?.some((j) => pareil(j, c)) ? 'justifiée' : 'pas encore justifiée'}.`);

/// « Une absence, mardi matin. » : la phrase que le tuteur est venu lire.
function laReponse(prenom: string, sait: CeQueSaitLeTelephone): string {
  const toutes = absences(sait, true);
  const justifiees = toutes.length && !absences(sait).length;
  if (toutes.length === 1) return `Une absence${justifiees ? ' justifiée' : ''}, ${laDemiJournee(toutes[0]).replace(/ \d+,/, '')}.`;
  if (toutes.length) return `${toutes.length} absences${justifiees ? ' justifiées' : ''} cette semaine.`;
  if (auCentre(sait, lundiDe(sait.maintenant.date))) return `${prenom} était au centre cette semaine.`;
  return ouvre(sait.maintenant.date) ? 'Pas encore de cours cette semaine.' : 'Pas de cours cette semaine.';
}

/// Les semaines d'avant, à partir du jour dont parlent les feuilles : avant lui, on ne sait rien.
function lesSemainesDAvant(a: Apprenti, sait: CeQueSaitLeTelephone, titre: string): string {
  const lignes = Array.from({ length: SEMAINES_AU_PLUS - 1 }, (_, n) => plusJours(lundiDe(sait.maintenant.date), -7 * (n + 1))).map((lundi) => {
    const yEtait = auCentre(sait, lundi);
    if (!yEtait && lundi < a.depuis) return '';
    const dit = yEtait ? lesAbsences(sait, lundi).map(esc).join('<br>') || 'au centre, aucune absence' : 'pas de cours';
    const sansCours = { annonce: lireCreneau(`${plusJours(lundi, -1)} apres-midi`), cours: lireCreneau(`${plusJours(lundi, 5)} matin`) };
    return `<div class="rangee"><div><b>${nomDeLaSemaine(lundi)}</b><span class="mono">${dit}</span></div>${dixHtml(yEtait ? sait : { ...sait, prochain: sansCours }, lundi)}</div>`;
  });
  return lignes.some(Boolean) ? `<section class="bloc"><p class="etiquette">${esc(titre)}</p><div class="liste">${lignes.join('')}</div></section>` : '';
}

export function pageDuTuteur(coeur: Coeur, relais: Relais, ancre: string): void {
  const textes = new Map<string, { lien: string; lus: Texte[] }>();
  const liens = ancre.split('.').slice(0, LIENS_AU_PLUS);
  for (const lien of liens) {
    try {
      textes.set(coeur.etiquette_du_tuteur(lien), { lien, lus: [] });
    } catch {
      // Un lien coupé par la messagerie : la page le dit.
    }
  }
  const coupe = textes.size < new Set(liens).size;
  let etat: 'cherche' | 'sans-reseau' | 'lu' = 'cherche';

  const message = (titre: string, icone: string, suite: string) =>
    afficher('tel', titre, `${BARRE()}<main class="page"><section class="reponse">${ic(icone, 'ic-32')}<div><h2 class="tres-gros">${titre}</h2><p class="mono">${suite}</p></div></section></main>`, {});

  // Avec plusieurs apprentis, les réponses se suivent, et les semaines d'avant viennent après.
  const cetteSemaine = (a: Apprenti, sait: CeQueSaitLeTelephone, centre: string) => {
    const { prenom, classe } = a.dernier;
    const qui = nomDe(a.dernier);
    const partie = (reponse: string, suite: string) =>
      `<section class="bloc apprenti" aria-label="${esc(qui)}"><div><p class="mono">${esc([qui, classe, centre].filter(Boolean).join(' · '))}</p><h2 class="tres-gros">${esc(reponse)}</h2></div>${suite}</section>`;
    if (a.arrete) return partie('Ce partage est arrêté.', `<p class="mono">Le centre ne partage plus les présences ${esc(de(prenom))} avec ce lien.</p>`);
    const absents = lesAbsences(sait);
    return partie(
      laReponse(prenom, sait),
      `<p class="etiquette">Cette semaine · ${nomDeLaSemaine(lundiDe(sait.maintenant.date))}</p>
       ${semaineHtml(sait)}
       ${absents.length ? `<p class="mono">${absents.map(esc).join('<br>')}</p>` : ''}`,
    );
  };
  const ecrireAuxCentres = (apprentis: Texte[]) =>
    [...new Set(apprentis.flatMap((a) => a.adresse ?? []))]
      .map((adresse) => {
        const objet = ET.format(apprentis.filter((a) => a.adresse === adresse).map(nomDe));
        return `<div class="note-gestes"><a class="btn" href="${esc(lienDuMail({ a: adresse, objet }))}">${ic('mail')}Écrire au centre</a><span class="mono">${esc(adresse)}</span></div>`;
      })
      .join('');

  const rendre = () => {
    if (!textes.size) return message('Ce lien est incomplet.', 'link', 'Ouvrez-le depuis le mail, ou copiez-le en entier.');
    const apprentis = [...textes.values()].map((t) => rassembler(t.lus)).filter((a) => a !== undefined);
    if (!apprentis.length) {
      if (etat === 'cherche') return afficher('tel', 'Présences', `${BARRE()}<main class="page"><p class="mono" role="status">Je cherche les présences…</p></main>`, {});
      if (etat === 'sans-reseau') return message('Pas de réseau.', 'reload', 'Les présences s’afficheront dès qu’il revient.');
      return message('Rien depuis trente jours.', 'calendar', 'Il n’y a pas eu de cours, ou le partage est arrêté. Le centre peut vous le dire.');
    }
    const plusieurs = apprentis.length > 1;
    const maintenant = { date: dateIso(Date.now()), demi: demiJournee(Date.now(), APRES_MIDI) };
    const saits = apprentis.map((a) => ceQueDit(a, maintenant));
    const centres = new Set(apprentis.map((a) => a.dernier.centre));
    const centre = centres.size === 1 ? apprentis[0].dernier.centre : '';
    const muets = etat === 'lu' ? textes.size - apprentis.length : 0;
    const suivis = apprentis.filter((a) => !a.arrete).map((a) => a.dernier);
    const pied = [
      ...(muets ? [`Rien depuis trente jours pour ${muets > 1 ? `${muets} autres apprentis` : 'un autre apprenti'} de ce lien.`] : []),
      ...(suivis.length ? [`Vous voyez seulement les présences et les absences ${ET.format(suivis.map((a) => de(a.prenom)))}.`] : []),
      ...apprentis.map(({ dernier: { prenom, quand } }) => `${plusieurs ? `${prenom} : mis` : 'Mis'} à jour ${jour(quand)} à ${heure(quand)}.`),
    ];
    afficher(
      'tel',
      ET.format(apprentis.map((a) => nomDe(a.dernier))),
      `${BARRE(centre)}
       <main class="page">
         ${coupe ? '<p class="avis"><b>Ce lien est coupé</b>Ouvrez-le depuis le mail, ou copiez-le en entier, pour voir tous vos apprentis.</p>' : ''}
         ${apprentis.map((a, n) => cetteSemaine(a, saits[n], centre ? '' : a.dernier.centre)).join('')}
         ${apprentis.map((a, n) => (a.arrete ? '' : lesSemainesDAvant(a, saits[n], plusieurs ? `Avant · ${a.dernier.prenom}` : 'Avant'))).join('')}
         ${ecrireAuxCentres(apprentis.map((a) => a.dernier))}
         <p class="mono tuteur-pied">${pied.map(esc).join('<br>')}</p>
       </main>`,
      {},
    );
    const actifs = saits.filter((_, n) => !apprentis[n].arrete);
    document.querySelectorAll('.semaine').forEach((semaine, n) => ajusterLaSemaine(actifs[n], semaine));
  };

  const lire = (e: EvenementNostr) => {
    const t = textes.get(etiquetteDe(e));
    try {
      t?.lus.push(coeur.lire_pour_le_tuteur(t.lien, e.content));
    } catch {
      // Un texte que la clé du lien n'a pas signé ne compte pas.
    }
  };
  const chercher = async () => {
    const filtre = { kinds: [8571], '#x': [...textes.keys()] };
    try {
      for (const e of await relais.chercher(filtre)) lire(e);
      etat = 'lu';
    } catch {
      etat = 'sans-reseau';
      auRetourDuReseau(relais, chercher);
    }
    rendre();
  };

  rendre();
  if (!textes.size) return;
  chercher();
  relais.ecouter('tuteur', { kinds: [8571], '#x': [...textes.keys()], since: Math.floor(Date.now() / 1000) - UNE_HEURE_S }, (e) => {
    lire(e);
    if (etat === 'lu') rendre();
  });
  // Une page laissée ouverte change de semaine toute seule.
  setInterval(rendre, 60_000);
}
