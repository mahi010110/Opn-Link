// « Identité » : le responsable regarde la pièce d'identité de quelqu'un, puis vise le QR que son
// téléphone montre dans « Moi ». Le QR d'une autre personne de la classe amène à son nom : on passe
// de table en table, dans l'ordre qu'on veut.

import { couper, poser, viser } from './camera';
import type { CoeurEntier } from './coeur';
import { nomDe } from './contexte';
import type { Identites } from './identites';
import type { Page } from './pages';
import { codeDe, enumerer } from './textes';
import type { Apprenant } from './tuteurs';
import { afficher, esc, heure, ic, ligneDErreur, remplacer } from './vue';

export interface PourVerifier {
  coeur: CoeurEntier;
  identites: Identites;
  apprenants: () => Apprenant[];
  /// Le code et le nom de la classe.
  code: string;
  classe: () => string;
  /// La clé de la personne dont on a touché le nom.
  premier: string;
  autresResponsables: () => string[];
  /// Un appel est ouvert : la barre le dit.
  enCours: () => boolean;
  faits: (texte?: string) => string;
  redessiner: () => void;
  retour: () => void;
}

const VIEILLI = 'Son QR a plus de deux minutes. Vise-le de nouveau.';

export function verifierDesIdentites(o: PourVerifier): Page {
  const { coeur, identites } = o;
  let qui: string | undefined = o.premier;
  // Le QR lu avant qu'on ait vu son nom : la vérification attend la touche.
  let telephone = '';
  let erreur = '';
  let derniere: { cle: string; qr: string } | undefined;
  let dernierQr = '';
  let camera: 'fermee' | 'ouverte' | 'refusee' = 'fermee';

  const personne = (): Apprenant | undefined => {
    const restent = identites.aVerifier();
    return restent.find((a) => a.cle === qui) ?? restent[0];
  };

  const valider = (a: Apprenant, qr: string) => {
    const rang = identites.aVerifier().findIndex((x) => x.cle === a.cle);
    try {
      identites.verifier(a, qr);
      derniere = { cle: a.cle, qr };
      const restent = identites.aVerifier();
      [qui, erreur] = [(restent[rang] ?? restent[0])?.cle, ''];
    } catch {
      erreur = VIEILLI;
    }
    telephone = '';
    o.redessiner();
  };

  const phraseDuQr = (code: string, qr: string): string => {
    if (code === 'signature-invalide') return `Ce QR est celui d’une autre classe. Sur son téléphone, ouvre ${o.classe()}, puis « Moi ».`;
    if (code === 'code-perime') return `Ce QR date de ${heure(Number(qr.split('.')[1]))}, et il est ${heure(Date.now())} ici. Regarde si son téléphone est à l’heure.`;
    return 'Ce n’est pas le bon QR. Il est dans « Moi », sur son téléphone.';
  };
  const dire = (phrase: string) => {
    erreur = phrase;
    o.redessiner();
  };
  // La caméra lit cinq images par seconde, et le QR d'un téléphone change toutes les dix secondes.
  const lu = (qr: string) => {
    if (qr === dernierQr) return;
    dernierQr = qr;
    let cle: string;
    try {
      cle = coeur.cle_du_telephone(o.code, qr, Date.now());
    } catch (e) {
      return dire(phraseDuQr(codeDe(e), qr));
    }
    const ici = personne();
    if (telephone && cle === ici?.cle) return void (telephone = qr);
    if (cle === ici?.cle) return valider(ici, qr);
    const a = o.apprenants().find((x) => x.cle === cle);
    if (!a) return dire('Ce téléphone n’est pas dans la classe. Accepte d’abord sa demande.');
    if (identites.de(cle)) {
      if (cle === derniere?.cle) return; // Il est encore devant la caméra.
      identites.redire(cle);
      return dire(`L’identité de ${nomDe(a)} est déjà vérifiée.`);
    }
    [qui, telephone, erreur] = [cle, qr, ''];
    o.redessiner();
  };

  const suivreLaCamera = () => {
    if (!personne()) return fermer();
    if (camera !== 'fermee') return poser();
    camera = 'ouverte';
    void viser(coeur, lu).then((ouverte) => {
      if (ouverte || camera !== 'ouverte') return;
      camera = 'refusee';
      o.redessiner();
    });
  };
  const fermer = () => {
    if (camera === 'ouverte') couper();
    camera = 'fermee';
  };

  const gestes = {
    retour: o.retour,
    valider: () => {
      const a = personne();
      if (a && telephone) valider(a, telephone);
    },
    // La même personne revient, son téléphone déjà lu : encore devant la caméra, il ne la valide pas
    // de nouveau.
    annulerIdentite: () => {
      if (!derniere) return;
      identites.annuler(derniere.cle);
      [qui, telephone, erreur, derniere] = [derniere.cle, derniere.qr, '', undefined];
      o.redessiner();
    },
  };

  const motDuViseur = () => {
    if (camera === 'refusee') return 'La caméra ne s’ouvre pas';
    return telephone ? 'Ou vise un autre téléphone' : 'Le QR est dans «\u00a0Moi\u00a0», sur son téléphone';
  };
  const pas = (n: string, quoi: string) => `<li><span class="mono">${n}</span><span>${quoi}</span></li>`;
  const corps = (a: Apprenant) => `
    <h2 class="tres-gros" tabindex="-1"${derniere ? ' aria-describedby="derniere"' : ''}>${esc(nomDe(a))}</h2>
    <ol class="pas">${
      telephone ? pas(ic('check'), 'Son téléphone est lu') + pas('2', 'Regarde sa pièce d’identité') : pas('1', 'Regarde sa pièce d’identité') + pas('2', 'Vise le QR de son téléphone')
    }</ol>
    <div class="viseur" role="img" aria-label="La caméra">
      <i class="viseur-coin hg"></i><i class="viseur-coin hd"></i><i class="viseur-coin bg"></i><i class="viseur-coin bd"></i>
      <p class="viseur-mot">${motDuViseur()}</p>
    </div>
    ${camera === 'refusee' ? '<p class="mono">Autorise la caméra pour ce site, dans les réglages de ton navigateur, puis rouvre cet écran.</p>' : ''}
    ${erreur ? ligneDErreur(erreur) : ''}
    <p class="mono">Ta vérification part à ${esc(enumerer([nomDe(a), ...o.autresResponsables()]))}. Si sa pièce porte un autre nom, il se corrige d’abord dans «\u00a0Moi\u00a0», sur son téléphone.</p>`;
  const fini = () => `
    <section class="reponse">${ic('checkbox-on', 'ic-32')}<div><h2 class="tres-gros" tabindex="-1"${derniere ? ' aria-describedby="derniere"' : ''}>Rien à vérifier</h2></div></section>`;

  /// La dernière vérification, et de quoi l'annuler tant qu'elle n'est pas partie. Elle change chaque
  /// seconde : elle s'écrit seule, sans toucher à la caméra.
  const ligneDeLaDerniere = () => {
    const i = derniere && identites.de(derniere.cle);
    if (!i) return '';
    const part = identites.part(i.cle);
    const etat = part ? `identité vérifiée · part dans ${Math.max(1, Math.ceil((part - Date.now()) / 1000))}\u00a0s` : `identité vérifiée à ${heure(i.quand)}`;
    return `<div class="rangee"><div><b>${esc(nomDe(i))}</b><span class="mono">${etat}</span></div>${part ? `<button class="btn" id="annuler" data-geste="annulerIdentite">${ic('undo')}Annuler</button>` : ''}</div>`;
  };

  const rendre = () => {
    const a = personne();
    if (a?.cle !== qui) [qui, telephone] = [a?.cle, ''];
    afficher(
      'tel',
      a ? `Identité · ${nomDe(a)}` : 'Identité',
      `<header class="barre${o.enCours() ? ' maintenant' : ''}"><h1 class="barre-titre">Identité</h1><span class="mono">${identites.aVerifier().length} à vérifier sur ${o.apprenants().length}</span></header>
       <main class="page">${a ? corps(a) : fini()}${derniere ? '<div class="liste" id="derniere"></div>' : ''}</main>
       <footer class="bas"><div class="gestes"><button class="btn retour" data-geste="retour">${ic('arrow-left', 'ic-20')}Retour</button>${
         telephone ? `<button class="touche" data-geste="valider">${ic('check', 'ic-24')}<span>Valider son identité</span></button>` : ''
       }</div><div id="faits"></div></footer>`,
      gestes,
    );
    remplacer('derniere', ligneDeLaDerniere());
    remplacer('faits', o.faits(derniere && identites.part(derniere.cle) ? 'La vérification part dans 30 secondes' : undefined));
    suivreLaCamera();
  };
  return { rendre, fermer };
}
