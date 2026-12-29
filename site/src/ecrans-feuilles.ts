// « Présences », chez les responsables : les feuilles closes d'un mois, une case par demi-journée, puis
// chaque demi-journée, avec ce qui prouve une présence. Leur PDF se fait ici, à la demande.

import type { Appel } from './coeur';
import type { ContexteEntier } from './contexte';
import { nomDe } from './contexte';
import { type Creneau, enJour, enTexte, lireCreneau, lundiDe, pareil, rang } from './creneaux';
import { enregistrer } from './enregistrer';
import type { ClasseGardee } from './etat';
import { type FeuilleEntiere, enMots, sesHeures } from './feuilles';
import type { FeuillesCloses } from './feuilles-closes';
import { aLOrdinateur } from './fenetres';
import { type Colonne, grilleDeLaClasse } from './grille';
import { garderPourLongtemps } from './magasin';
import { type Page, charger } from './pages';
import { deLAutreAppareil, moisAttendus } from './paquets';
import { estComplete } from './registre';
import { deborde, grilleHtml, laDemiJournee, nomDeLaSemaine } from './semaine';
import { codeDe, enumerer } from './textes';
import type { Apprenant } from './tuteurs';
import { afficher, dateIso, esc, heure, ic, jour, ligneDErreur } from './vue';

export interface PourLesEcransDesFeuilles {
  ctx: ContexteEntier;
  feuilles: FeuillesCloses;
  classe: () => ClasseGardee;
  nomDeLaClasse: () => string;
  apprenants: () => Apprenant[];
  /// La demi-journée de maintenant.
  maintenant: () => Creneau;
  /// Cette personne a justifié son absence de cette demi-journée.
  justifiee: (cle: string, c: Creneau) => boolean;
  /// Un tuteur voit les présences de cette personne.
  tuteur: (cle: string) => boolean;
  /// Les noms des autres responsables, qui reçoivent la feuille corrigée.
  autresResponsables: () => string[];
  retour: () => string;
  faits: () => string;
  /// Ouvre une page, ou revient à l'onglet « Présences ».
  vers: (page: Page) => void;
  onglet: () => void;
  redessiner: () => void;
}

type Ligne = ReturnType<Appel['lignes']>[number];
/// Une personne, et la feuille qui compte pour elle.
type Vu = { l: Ligne; f: FeuilleEntiere };

/// La salle montre un code pendant dix secondes.
const UN_CODE_MS = 10_000;
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const enMajuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);
/// « 9 h 02 min 14 s »
const seconde = (ms: number) => `${heure(ms)}\u00a0min\u00a0${String(new Date(ms).getSeconds()).padStart(2, '0')}\u00a0s`;
const moisDe = (date: string) => date.slice(0, 7);
/// « novembre », ou « novembre 2025 » quand ce n'est pas l'année de `aCoteDe`.
const nomDuMois = (mois: string, aCoteDe = ''): string =>
  new Intl.DateTimeFormat('fr-FR', { month: 'long', ...(mois.slice(0, 4) === aCoteDe.slice(0, 4) ? {} : { year: 'numeric' }) }).format(enJour(`${mois}-01`));
/// « mardi 17 novembre 2026, matin »
const enToutesLettres = (c: Creneau): string =>
  `${new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(enJour(c.date))}, ${c.demi === 'matin' ? 'matin' : 'après-midi'}`;

/// Quand deux groupes ont fait l'appel, la première signature passe devant, puis une présence notée, et
/// une absence en dernier.
const ordre = (l: Ligne): number => (l.etat === 'absent' ? Infinity : l.voie === 'notee' ? Number.MAX_SAFE_INTEGER : l.quand);
/// Combien de personnes étaient là, sur combien. Une présence dans un des deux groupes suffit.
function compte(feuilles: FeuilleEntiere[]): { la: number; tous: number } {
  const presents = new Set(feuilles.flatMap((f) => Object.keys(f.presents)));
  return { la: presents.size, tous: new Set([...presents, ...feuilles.flatMap((f) => f.absents)]).size };
}

export function ecransDesFeuilles(o: PourLesEcransDesFeuilles) {
  const { coeur, moi } = o.ctx;
  // Le mois affiché, ses feuilles, et les mois qui en ont.
  let mois = '';
  let duMois: FeuilleEntiere[] = [];
  let tous: string[] = [];
  let lues = false;
  let premiereLecture: Promise<void> | undefined;
  // Un PDF se fait, et pourquoi le dernier n'a pas pu se faire.
  let prepare = false;
  let erreur = '';

  /// Les feuilles d'une demi-journée, une par groupe : la mienne d'abord.
  const cellesDe = (c: Creneau) => duMois.filter((f) => pareil(f, c)).sort((a, b) => Number(b.par === moi.cle()) - Number(a.par === moi.cle()) || a.cloture - b.cloture);
  const responsable = (f: FeuilleEntiere) => coeur.lire_porte(o.classe().code, f.porte).responsables.find((r) => r.cle === f.par);
  const tenuPar = (f: FeuilleEntiere) => (f.par === moi.cle() ? 'toi' : esc(nomDe(responsable(f) ?? { prenom: 'un', nom: 'responsable' })));

  // Une lecture après l'autre : une feuille qui arrive pendant qu'on change de mois relit le mois choisi.
  let lecture = Promise.resolve();
  /// Lit les feuilles d'un mois. Un mois sans feuille laisse sa place au dernier qui en a.
  const lire = (quel: () => string) =>
    (lecture = lecture.then(async () => {
      const lesMois = await o.feuilles.mois();
      const choisi = lesMois.includes(quel()) ? quel() : (lesMois[lesMois.length - 1] ?? moisDe(dateIso(Date.now())));
      const feuilles = await o.feuilles.duMois(choisi);
      [tous, mois, duMois, lues] = [lesMois, choisi, feuilles, true];
    }));

  const exporter = async (feuilles: FeuilleEntiere[], nom: string) => {
    if (prepare) return;
    [prepare, erreur] = [true, ''];
    o.redessiner();
    try {
      const { lesFeuillesEnPdf } = await charger(() => import('./papier'));
      // Un mois de cours occupe un téléphone plusieurs secondes : l'écran le dit d'abord.
      await new Promise((ok) => setTimeout(ok, 50));
      const { code, porte, identites = [] } = o.classe();
      const classe = { code, secrets: coeur.secrets_de_la_classe(code), porte, identites: identites.map((i) => i.texte) };
      const aEcrire = feuilles.map((f) => ({ ...f, justifiees: f.absents.filter((cle) => o.justifiee(cle, f)) }));
      const pdf = await lesFeuillesEnPdf(classe, aEcrire, moi);
      enregistrer(pdf, 'application/pdf', `${nom}, ${o.nomDeLaClasse()}`);
      o.feuilles.exportees(feuilles);
    } catch (e) {
      erreur = codeDe(e) === 'sans-reseau' ? 'Pas de réseau pour faire ce PDF. Réessaie quand il revient.' : 'Ce PDF n’a pas pu se faire. Les feuilles restent sur cet appareil.';
    } finally {
      prepare = false;
      o.redessiner();
    }
  };
  const toucheExporter = (libelle: string, sous = '') =>
    `<button class="touche${prepare ? ' attend' : ''}" id="exporter" data-geste="exporter" aria-live="polite" aria-disabled="${prepare}">${
      prepare ? '<span>Je prépare le PDF…</span>' : `${ic('download', 'ic-24')}<span>${libelle}${sous ? `<small>${sous}</small>` : ''}</span>`
    }</button>`;
  const ligneDeLErreur = () => (erreur ? ligneDErreur(erreur) : '');

  const semaine = (lundi: string, enRangs = false): string => {
    const maintenant = o.maintenant();
    return grilleHtml(
      lundi,
      maintenant.date,
      (c) => {
        if (moisDe(c.date) !== mois) return undefined;
        const feuilles = cellesDe(c);
        if (!feuilles.length) {
          const passe = rang(c) < rang(maintenant);
          return `<span class="case${passe ? ' ailleurs' : ''}" role="img" aria-label="${laDemiJournee(c)} : ${passe ? 'pas de feuille' : 'pas encore de feuille'}"></span>`;
        }
        const { la, tous: inscrits } = compte(feuilles);
        return `<button class="case" data-geste="feuille" data-feuille="${enTexte(c)}" aria-label="${laDemiJournee(c)} : ${pluriel(la, 'présence')} sur ${inscrits}">${la}/${inscrits}</button>`;
      },
      enRangs,
    );
  };
  const lundis = () => [...new Set(duMois.map((f) => lundiDe(f.date)))].sort().reverse();
  const lesSemaines = (): string => {
    const cetteSemaine = lundiDe(o.maintenant().date);
    return lundis()
      .map((lundi) => `<section class="bloc"><p class="etiquette">${lundi === cetteSemaine ? 'Cette semaine · ' : ''}${nomDeLaSemaine(lundi)}</p>${semaine(lundi)}</section>`)
      .join('');
  };

  /// À l'ordinateur, la classe entière : une colonne par demi-journée qui a une feuille.
  const grille = (): string => {
    const demis = [...new Map(duMois.map((f): [string, Creneau] => [rang(f), f]))].sort(([a], [b]) => a.localeCompare(b)).map(([, c]) => c);
    const colonnes = demis.map((c): Colonne => {
      const feuilles = cellesDe(c);
      const [presents, absents] = [new Set(feuilles.flatMap((f) => Object.keys(f.presents))), new Set(feuilles.flatMap((f) => f.absents))];
      const { la, tous: inscrits } = compte(feuilles);
      const [semaine, date] = [new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(enJour(c.date)).replace('.', ''), enJour(c.date).getDate()];
      return {
        ouvre: `data-geste="feuille" data-feuille="${enTexte(c)}"`,
        titre: `${semaine}<b>${date}</b>${c.demi === 'matin' ? 'mat.' : 'apr.'}`,
        dit: `${laDemiJournee(c)} : ${pluriel(la, 'présence')} sur ${inscrits}`,
        ici: pareil(c, o.maintenant()),
        laCase: (cle) => {
          if (presents.has(cle)) return { etat: 'faite', dit: 'présence' };
          if (!absents.has(cle)) return { etat: 'ailleurs', dit: 'pas sur la feuille' };
          return o.justifiee(cle, c) ? { etat: 'justifiee', mot: 'J', dit: 'absence justifiée' } : { etat: 'absent', mot: 'A', dit: 'absence' };
        },
      };
    });
    const absences = (cle: string) => demis.filter((c) => cellesDe(c).some((f) => f.absents.includes(cle)) && !cellesDe(c).some((f) => cle in f.presents)).length;
    return grilleDeLaClasse({ nom: `Présences, ${nomDuMois(mois)}`, colonnes, apprenants: o.apprenants(), compte: { titre: 'abs.', de: (cle) => `${absences(cle) || ''}` } });
  };

  /// Un autre appareil de la personne n'a pas encore donné toutes les feuilles à celui-ci.
  const arriventEncore = (): string => {
    const attendus = moisAttendus(o.classe().code);
    if (!attendus.length) return '';
    const dEux = `${deLAutreAppareil()}, quand l’app y est ouverte`;
    if (!duMois.length) return `<p class="mono">Les feuilles arrivent ${dEux}.</p>`;
    return `<p class="mono">D’autres feuilles arrivent encore ${dEux} : ${attendus.length > 3 ? `${attendus.length} mois` : enumerer(attendus.map((m) => nomDuMois(m, mois)))}.</p>`;
  };

  /// L'onglet « Présences » de la classe : un mois à la fois.
  const onglet = (): { contenu: string; touche?: string; erreur?: string; legende?: string } => {
    // Au bureau du centre, une classe s'ouvre ici : ses feuilles se lisent d'abord.
    if (!lues) {
      premiereLecture ??= ouvrir().then(o.redessiner);
      return { contenu: '' };
    }
    if (!duMois.length) return { contenu: arriventEncore() || '<p class="mono">Pas encore de feuille. Elle arrive ici quand un appel est clos.</p>' };
    const ici = tous.indexOf(mois);
    const [avant, apres] = [tous[ici - 1], tous[ici + 1]];
    const enCours = mois === moisDe(o.maintenant().date);
    const dernier = duMois.map((f) => f.date).sort().pop()!;
    const enGrille = aLOrdinateur();
    return {
      contenu: `<section class="bloc"><h2 class="gros">${enMajuscule(nomDuMois(mois))}</h2>
        ${avant || apres ? `<div class="note-gestes">${avant ? `<button class="btn" id="mois-avant" data-geste="mois" data-mois="${avant}">${ic('chevron-left')}${enMajuscule(nomDuMois(avant, mois))}</button>` : ''}${apres ? `<button class="btn" id="mois-apres" data-geste="mois" data-mois="${apres}">${enMajuscule(nomDuMois(apres, mois))}${ic('chevron-right')}</button>` : ''}</div>` : ''}${arriventEncore()}</section>
        ${enGrille ? grille() : lesSemaines()}`,
      legende: enGrille && duMois.some((f) => f.absents.length) ? 'A : absence · J : absence justifiée' : undefined,
      erreur: ligneDeLErreur(),
      touche: toucheExporter(`Exporter ${nomDuMois(mois, mois)}`, `${pluriel(duMois.length, 'feuille')}${enCours ? `, jusqu’au ${jour(enJour(dernier).getTime())}` : ''}`),
    };
  };
  /// Quand un compte ne tient plus dans sa case, avec le texte agrandi, les semaines passent en rangs.
  const ajuster = () => {
    const grilles = [...document.querySelectorAll('.semaine:not(.en-rangs)')];
    if (grilles.some(deborde)) grilles.forEach((grille, n) => (grille.outerHTML = semaine(lundis()[n], true)));
  };

  const une = (c: Creneau, fermer: () => void): Page => {
    let depliee = '';
    // Relire un journal prend un moment : chaque version ne se relit qu'une fois.
    const relues = new Map<string, { appel: Appel; lignes: Ligne[] }>();
    const relue = (f: FeuilleEntiere) => {
      const deja = relues.get(f.empreinte);
      if (deja) return deja;
      const appel = coeur.Appel.relire_connue(f.journal, f.empreinte, moi);
      const neuve = { appel, lignes: appel.lignes() };
      relues.set(f.empreinte, neuve);
      return neuve;
    };
    /// Chacun une fois, par nom de famille, avec la feuille qui compte pour lui.
    const tousDe = (feuilles: FeuilleEntiere[]): Vu[] => {
      const vus = new Map<string, Vu>();
      for (const f of feuilles) {
        for (const l of relue(f).lignes) {
          const avant = vus.get(l.cle);
          if (!avant || ordre(l) < ordre(avant.l)) vus.set(l.cle, { l, f });
        }
      }
      return [...vus.values()].sort((a, b) => a.l.nom.localeCompare(b.l.nom, 'fr') || a.l.prenom.localeCompare(b.l.prenom, 'fr'));
    };

    // Seul celui qui a signé une feuille la corrige.
    const enAttente = ({ l, f }: Vu) => (f.par === moi.cle() ? o.feuilles.correctionEnAttente(l.cle, c) : undefined);
    const comment = (vu: Vu): string => {
      const { l, f } = vu;
      const voie = { reseau: 'sur son téléphone', qr: 'QR montré, sans réseau', ici: 'sur l’appareil du formateur', notee: `notée par ${tenuPar(f)}` }[l.voie] ?? '';
      return [
        l.etat === 'absent' ? (o.justifiee(l.cle, c) ? 'justifiée' : 'pas justifiée') : l.voie === 'notee' ? voie : `${heure(l.quand)} · ${voie}`,
        ...sesHeures({ arrivee: l.retard, depart: l.depart }),
        l.corrections ? 'corrigée' : '',
        enAttente(vu) ? 'correction en attente' : '',
      ]
        .filter(Boolean)
        .join(' · ');
    };
    const fait = (dit: string, sous = '') => `<p>${dit}${sous ? `<span class="mono">${sous}</span>` : ''}</p>`;
    /// « à 9 h 45 », avec le jour quand ce n'est pas celui du cours.
    const aLHeure = (ms: number) => `${dateIso(ms) === c.date ? '' : `${jour(ms)} `}à ${heure(ms)}`;
    /// Ce qui prouve une présence, et ce qui a été corrigé.
    const preuves = ({ l, f }: Vu): string[] => {
      const { appel } = relue(f);
      const p = appel.preuve_de(l.cle);
      const recue = f.par === moi.cle() ? 'par toi, sur ton appareil' : `par ${tenuPar(f)}, sur son appareil`;
      return [
        ...(p?.signee ? [fait(`Signée à ${seconde(p.signee)}`, 'avec la clé de son téléphone')] : []),
        ...(p?.code ? [fait(`Code de l’appel : ${p.code.slice(0, 3)} ${p.code.slice(3)}`, p.montre ? `affiché de ${seconde(p.montre)} à ${seconde(p.montre + UN_CODE_MS)}` : '')] : []),
        ...(p ? [fait(`${p.signee ? 'Reçue' : 'Signée'} à ${seconde(p.recue)}`, recue), fait(`Ligne ${p.ligne} du journal de la feuille`)] : []),
        ...appel.corrections_de(l.cle).map((x) =>
          fait(`Correction ${aLHeure(x.quand)} : ${enMots(x)}`, `par ${tenuPar(f)}${x.motif ? ` · «\u00a0${esc(x.motif)}\u00a0»` : ''}`),
        ),
      ];
    };
    /// Le geste qui corrige, et celui qui l'annule tant qu'il attend. Le même id : le focus y reste.
    const correction = (vu: Vu): string => {
      const { cle } = vu.l;
      const attente = enAttente(vu);
      if (attente) return `<button class="btn" id="correction" data-geste="annulerLaCorrection" data-cle="${cle}">${ic('undo')}Annuler</button>`;
      const laMienne = vu.f.par === moi.cle() && relue(vu.f).appel.se_corrige();
      return laMienne ? `<button class="btn" id="correction" data-geste="corrigerLaFeuille" data-cle="${cle}">${ic('pencil')}Corriger</button>` : '';
    };
    const personne = (vu: Vu): string => {
      const { cle } = vu.l;
      const dit = `<div><b>${esc(nomDe(vu.l))}</b><span class="mono">${comment(vu)}</span></div>`;
      const attente = enAttente(vu);
      const details = [...preuves(vu), ...(attente ? [fait(`Correction : ${enMots(attente)}`, `s’écrit sur la feuille dans ${Math.max(1, Math.ceil((attente.part - Date.now()) / 1000))}\u00a0s`)] : [])];
      const geste = correction(vu);
      if (!details.length && !geste) return `<div class="rangee">${dit}</div>`;
      const ouverte = depliee === cle;
      const dessous = `<div class="depliee bloc">${details.length ? `<div class="faits-liste">${details.join('')}</div>` : ''}${geste ? `<div class="note-gestes">${geste}</div>` : ''}</div>`;
      return `<button class="rangee" data-geste="deplier" data-cle="${cle}" aria-expanded="${ouverte}">${dit}${ic(ouverte ? 'chevron-up' : 'chevron-down')}</button>${ouverte ? dessous : ''}`;
    };
    /// « Corriger » ouvre un écran à part, et en revient à la ligne de cette personne.
    const corrigerLaFeuille = async (cle: string, laPage: Page) => {
      const { l, f } = tousDe(cellesDe(c)).find((vu) => vu.l.cle === cle)!;
      const { corriger } = await charger(() => import('./corriger'));
      const revenir = () => {
        o.vers(laPage);
        document.querySelector<HTMLElement>(`[data-geste="deplier"][data-cle="${cle}"]`)?.focus();
      };
      o.vers(
        corriger({
          qui: nomDe(l),
          classe: o.nomDeLaClasse(),
          creneau: c,
          quand: enToutesLettres(c),
          horaires: coeur.lire_porte(o.classe().code, f.porte),
          dit: { present: l.etat === 'present', arrivee: l.retard, depart: l.depart },
          aQui: (present) => enumerer([...o.autresResponsables(), ...(o.feuilles.leDitALApprenant(cle, c, present) ? [nomDe(l)] : [])]),
          auTuteur: (present) => (o.tuteur(cle) ? o.feuilles.deviendra(cle, c, present) : undefined),
          faits: o.faits,
          retour: revenir,
          corriger: (correction) => {
            o.feuilles.corriger(cle, c, correction);
            revenir();
          },
        }),
      );
    };

    const auRegistre = (f: FeuilleEntiere): string => {
      const p = f.preuves.find((x) => x.longueur === f.longueur);
      if (!p) return fait('Pas encore au registre public', f.par === moi.cle() ? 'ton appareil l’y dépose dès qu’il répond' : 'l’appareil qui a tenu l’appel l’y dépose');
      const deposee = `déposée le ${jour(p.quand)} à ${heure(p.quand)}`;
      return estComplete(coeur, p.texte) ? fait('Datée au registre public', `${deposee} · preuve complète`) : fait('Déposée au registre public', `${deposee} · la preuve se complète dans les heures qui suivent`);
    };
    /// « 2 corrections, visibles » : de qui elles parlent, et quand elles ont été faites.
    const sesCorrections = (f: FeuilleEntiere): string => {
      const { appel, lignes } = relue(f);
      const toutes = lignes.flatMap((l) => appel.corrections_de(l.cle).map(({ quand }) => ({ qui: esc(nomDe(l)), quand }))).sort((x, y) => x.quand - y.quand);
      return toutes.length ? fait(`${pluriel(toutes.length, 'correction')}, visible${toutes.length > 1 ? 's' : ''}`, toutes.map(({ qui, quand }) => `${qui}, ${aLHeure(quand)}`).join('<br>')) : '';
    };
    const cloture = (f: FeuilleEntiere) => {
      const role = responsable(f)?.role === 'centre' ? 'du centre' : 'formateur';
      return fait(`Close et signée à ${heure(f.cloture)}`, f.par === moi.cle() ? 'par toi' : `par ${tenuPar(f)}, ${role}`) + auRegistre(f) + sesCorrections(f);
    };

    const ecran = (feuilles: FeuilleEntiere[], laPage: Page) => {
      const tous = tousDe(feuilles);
      const [absences, presences] = [tous.filter(({ l }) => l.etat === 'absent'), tous.filter(({ l }) => l.etat === 'present')];
      const plusieurs = feuilles.length > 1;
      const bloc = (titre: string, quoi: Vu[]) => (quoi.length ? `<section class="bloc"><p class="etiquette">${titre}${quoi.length > 1 ? 's' : ''}</p><div class="liste">${quoi.map(personne).join('')}</div></section>` : '');
      afficher(
        'tel',
        'Feuille',
        `<header class="barre"><h1 class="barre-titre" tabindex="-1">Feuille</h1><span class="mono">${esc(o.nomDeLaClasse())}</span></header>
         <main class="page">
           <section><h2 class="tres-gros">${pluriel(presences.length, 'présence')}, ${pluriel(absences.length, 'absence')}</h2><p class="mono">${enToutesLettres(c)}<br>${plusieurs ? 'appels tenus' : 'appel tenu'} par ${enumerer(feuilles.map(tenuPar))}</p></section>
           ${bloc('Absence', absences)}
           ${bloc('Présence', presences)}
           <section class="bloc"><p class="etiquette">${plusieurs ? 'Les feuilles' : 'La feuille'}</p><div class="faits-liste">${feuilles.map(cloture).join('')}</div></section>
         </main>
         <footer class="bas">${ligneDeLErreur()}<div class="gestes">${o.retour()}${toucheExporter('Exporter la feuille')}</div>${o.faits()}</footer>`,
        {
          retour: fermer,
          deplier: (b) => {
            depliee = depliee === b.dataset.cle ? '' : b.dataset.cle!;
            o.redessiner();
          },
          corrigerLaFeuille: (b) => corrigerLaFeuille(b.dataset.cle!, laPage),
          annulerLaCorrection: (b) => {
            o.feuilles.annulerLaCorrection(b.dataset.cle!, c);
            o.redessiner();
          },
          exporter: () => exporter(feuilles, `Feuille de présence, ${enToutesLettres(c)}`),
        },
      );
    };
    const laPage: Page = {
      rendre: () => {
        const feuilles = cellesDe(c);
        if (feuilles.length) ecran(feuilles, laPage);
        else fermer();
      },
      fermer: () => {
        erreur = '';
      },
    };
    return laPage;
  };

  /// Lit les feuilles : le dernier mois qui en a.
  const ouvrir = async () => {
    erreur = '';
    await lire(() => '');
    // Le centre ne clôt pas d'appel : c'est ici qu'il a des feuilles à garder.
    if (duMois.length) garderPourLongtemps();
  };

  return {
    onglet,
    ajuster,
    ouvrir: async () => {
      await ouvrir();
      o.onglet();
    },
    /// Ouvre la feuille d'une demi-journée. `fermer` revient d'où elle s'est ouverte.
    ouvrirUne: async (c: Creneau, fermer: () => void) => {
      await lire(() => moisDe(c.date));
      o.vers(une(c, fermer));
    },
    /// Une feuille ou une preuve est arrivée : ce qui est affiché se relit.
    relire: () => lire(() => mois),
    gestes: {
      feuille: (c: HTMLElement) => o.vers(une(lireCreneau(c.dataset.feuille!), o.onglet)),
      mois: async (c: HTMLElement) => {
        erreur = '';
        await lire(() => c.dataset.mois!);
        o.redessiner();
      },
      exporter: () => exporter(duMois, `Feuilles de présence, ${nomDuMois(mois)}`),
    },
  };
}
