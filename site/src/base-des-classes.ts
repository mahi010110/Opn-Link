// Les classes d'un responsable, dans la base du navigateur : au bout d'une année, une classe pèse 600 000
// caractères, et localStorage s'arrête à cinq millions pour tout le site. Chaque champ a sa rangée, un message
// qui arrive ne réécrit que les messages. localStorage garde une copie de ce qu'il faut pour rester
// responsable : quand la place manque, Chrome efface la base, pas localStorage.

import { type ClasseGardee, brancherLaBase, classes, estResponsable, inscrire } from './etat';
import { garderPourLongtemps, magasin } from './magasin';
import { ecranDArret } from './pages';

const rangees = magasin<Partial<ClasseGardee>>('classes');
const entieres = new Map<string, ClasseGardee>();
// Celles que la base a eues en entier. Jusque-là, localStorage les garde en entier aussi.
const enBase = new Set<string>();
let branchee = false;

const DANS_LA_COPIE: ReadonlySet<string> = new Set<keyof ClasseGardee>([
  'code', 'role', 'porte', 'passations', 'fil', 'secrets', 'demande', 'venuLe', 'membres', 'noms', 'tuteurs', 'mailDuCentre',
]);
const copie = (classe: ClasseGardee): ClasseGardee => ({ ...(Object.fromEntries(Object.entries(classe).filter(([champ]) => DANS_LA_COPIE.has(champ))) as unknown as ClasseGardee), enBase: true });

function garder(classe: ClasseGardee): void {
  const { code } = classe;
  const avant = entieres.get(code);
  entieres.set(code, classe);
  const champs = Object.keys({ ...avant, ...classe }) as (keyof ClasseGardee)[];
  const changes = champs.filter((champ) => classe[champ] !== avant?.[champ]);
  if (!changes.length) return;
  const ecrite = rangees.garder(changes.map((champ) => [`${code} ${champ}`, { [champ]: classe[champ] }]));
  if (enBase.has(code)) {
    if (changes.some((champ) => DANS_LA_COPIE.has(champ))) inscrire(copie(classe));
    return;
  }
  inscrire(classe);
  void ecrite.then((oui) => {
    const ici = entieres.get(code);
    if (!oui || !ici || enBase.has(code)) return;
    enBase.add(code);
    inscrire(copie(ici));
    garderPourLongtemps();
  });
}

/// Vrai une fois que tout ce qui attendait est dans la base.
export const toutEcrit = (): Promise<boolean> => rangees.garder([]);

function oublier(code: string): void {
  entieres.delete(code);
  enBase.delete(code);
  void rangees.effacerTout(`${code} `);
}

/// Relit dans la base les classes que cette page n'a pas encore, et y range celles que localStorage garde en
/// entier. C'est la liste de localStorage qui dit quelles classes suit l'appareil.
export async function ouvrirLaBase(): Promise<void> {
  const inconnues = () => classes().filter((c) => (c.enBase || estResponsable(c)) && !entieres.has(c.code));
  if (branchee && !inconnues().length) return;
  const lues = await rangees.entrees().catch((e) => console.error(e));
  const aReprendre = inconnues();
  if (!lues) {
    // Rien n'y est encore : tout reste dans localStorage, comme chez un apprenant.
    if (!aReprendre.some((c) => c.enBase)) return;
    ecranDArret('Opn-Link ne s’ouvre pas', 'info-box', 'Ce navigateur ne relit pas ce qu’il garde de tes classes. Rien n’est effacé. Libère de la place sur l’appareil ou redémarre-le, puis réessaie.', true);
    return new Promise(() => {});
  }
  const parCode = new Map<string, ClasseGardee>();
  for (const [cle, rangee] of lues) {
    const code = cle.slice(0, cle.indexOf(' '));
    parCode.set(code, Object.assign(parCode.get(code) ?? {}, rangee) as ClasseGardee);
  }
  if (!branchee) brancherLaBase({ lire: (code) => entieres.get(code), garder, oublier });
  branchee = true;
  for (const { enBase: copiee, ...classe } of aReprendre) {
    const { code } = classe;
    const deLaBase = parCode.get(code);
    if (deLaBase) entieres.set(code, deLaBase);
    if (deLaBase && copiee) enBase.add(code);
    else garder(copiee ? { ...classe, effacee: Date.now() } : classe);
  }
}
