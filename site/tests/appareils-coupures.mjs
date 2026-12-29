// Un appel tenu sur le téléphone et sur l'ordinateur d'un formateur, quand l'un des deux perd le réseau, dort ou
// s'éteint. Ce que l'ordinateur a noté sans réseau arrive après la clôture : l'app le dit, et rouvrir l'appel le compte.
// Celui qui a clos s'éteint aussitôt : l'autre envoie la feuille et annonce le prochain cours. Un ordinateur fermé au
// milieu d'un appel retrouve le suivant. Deux clôtures sans réseau : la première compte. L'appel de l'après-midi se
// lance quelques secondes après la clôture du matin : la feuille du matin part quand même.
//
// npm run construire, puis npm run appareils-coupures.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, coeur, horloge, lancerLeNavigateur, pages, regler, serveur, uneClasse } from './banc.mjs';
import { avancer, boiteDe, capturer, capturerLEchec, conclure, deuxAppareils, eteindre, jusqua, lancerLAppel, net, ouvrirUnAppareil, publierSur, rallumer, reseau, stocke, texteDe, verifier } from './banc.mjs';

const MARDI = new Date('2026-11-17T09:05:00+01:00');
const ENTREE = MARDI.getTime() - 9 * 86_400_000;
regler(MARDI);
const relais = await lancerRelais(0, { horloge });
const chez = { tel: await reseau(relais), ordi: await reseau(relais) };
const navigateur = await lancerLeNavigateur();

const [awa, julien, lea, yanis, ines] = Array.from({ length: 5 }, () => new coeur.Appareil());
const APPRENANTS = [['Léa', 'Martin', lea], ['Yanis', 'Haddad', yanis], ['Inès', 'Roux', ines]];
const sio2 = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]], APPRENANTS, ENTREE);
const STOCKAGES = deuxAppareils({ cles: awa.secrets(), moi: { prenom: 'Awa', nom: 'Diallo' }, 'derniere-classe': sio2.code, classes: [sio2.chezUnResponsable('chef')] }, ENTREE);

const lettres = (a, t) =>
  relais.gardes
    .filter((e) => e.tags[0][1] === boiteDe(a))
    .map((e) => JSON.parse(a.ouvrir(e.content)))
    .filter((l) => l.t === t);
/// Les prochains cours annoncés à la classe, dans l'ordre.
const prochains = () =>
  relais.gardes
    .filter((e) => e.tags[0][1] === coeur.etiquette_du_fil(sio2.fil))
    .map((e) => coeur.dechiffrer_du_fil(sio2.fil, e.content))
    .filter((texte) => texte.startsWith('opn-link·prochain'));
const ouvrir = async (nom, options) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, {
    quand: new Date(horloge()),
    liste: { principaux: chez[nom].urls, secours: [] },
    stockage: STOCKAGES[nom],
  });
  page.setDefaultTimeout(12_000);
};
const surLes = (faire) => Promise.all(['tel', 'ordi'].map(faire));
const garde = async (nom) => (await stocke(pages[nom].page, nom, 'appels'))[sio2.code];
const titre = (nom, texte) => pages[nom].page.locator(':is(h1, h2)', { hasText: texte }).first();
const compte = (nom, combien) => titre(nom, new RegExp(`^${combien} sur 3$`)).waitFor();
const geste = (nom, quoi) => pages[nom].page.click(`[data-geste="${quoi}"]`);
/// Le téléphone lance l'appel. L'ordinateur le montre à la salle, et le téléphone passe seul aux noms.
const lancer = async () => {
  await geste('tel', 'lancer');
  await pages.tel.page.locator('[data-geste="voirLeQr"]').waitFor();
  await geste('ordi', 'voirLesNoms');
};
const rangeeDe = async (nom, qui) => net(await pages[nom].page.locator('.rangee', { hasText: qui }).first().innerText());
const signerSur = async (nom, qui) => {
  await pages[nom].page.locator('.rangee', { hasText: qui }).first().click();
  await geste(nom, 'ici');
};
/// L'app a rejoint le relais, ou a vu qu'il ne répond plus.
const couper = async (nom) => {
  chez[nom].couper();
  await pages[nom].page.waitForTimeout(300);
};

try {
  await surLes((nom) => ouvrir(nom, nom === 'tel' ? TEL : ORDI));
  await lancer();
  await surLes((nom) => compte(nom, 0));

  // L'ordinateur perd le réseau, et note Yanis. Le téléphone clôt sans le savoir.
  await couper('ordi');
  await signerSur('ordi', 'Yanis Haddad');
  await compte('ordi', 1);
  await pages.ordi.page.getByText('Pas de réseau · ton téléphone en a peut-être compté d’autres').first().waitFor();
  verifier(!(await pages.ordi.page.locator('[data-geste="clore"]').getAttribute('class')).includes('attend'), 'sans réseau, l’ordinateur dit que le téléphone en sait peut-être plus, et peut clore quand même');
  await signerSur('tel', 'Léa Martin');
  await compte('tel', 1);
  await geste('tel', 'clore');
  await titre('tel', 'Clos et signé').waitFor();
  chez.ordi.retablir();
  await titre('ordi', 'Clos et signé').waitFor();
  const TARD = 'Yanis Haddad une absence ce matin · signature arrivée après la clôture';
  await surLes((nom) => pages[nom].page.locator('.rangee', { hasText: 'signature arrivée après la clôture' }).waitFor());
  verifier((await rangeeDe('tel', 'Yanis Haddad')) === TARD && (await rangeeDe('ordi', 'Yanis Haddad')) === TARD, 'la signature notée sans réseau arrive après la clôture : elle ne compte pas, et les deux écrans le disent');
  await capturer(pages.tel.page, '329-signature-apres-la-cloture');
  await geste('ordi', 'annuler');
  await surLes((nom) => compte(nom, 2));
  verifier((await rangeeDe('tel', 'Yanis Haddad')).startsWith('Yanis Haddad sur ton appareil 9:'), 'la clôture annulée, elle compte sur les deux');

  // L'ordinateur clôt et s'éteint. Deux minutes après, le téléphone prend sa suite.
  await geste('ordi', 'clore');
  await titre('tel', 'Clos et signé').waitFor();
  await eteindre('ordi');
  await avancer(60_000);
  await pages.tel.page.waitForTimeout(1500);
  verifier(!lettres(julien, 'feuille').length && !prochains().length, 'l’ordinateur clôt puis s’éteint : le téléphone lui laisse le temps d’envoyer la feuille');
  await avancer(120_000);
  await jusqua(() => lettres(julien, 'feuille').length === 1, 'la feuille, partie du téléphone');
  await pages.tel.page.getByText(/part à la classe dans/).first().waitFor();
  await avancer(31_000);
  await jusqua(() => prochains().length === 1, 'le prochain cours, annoncé du téléphone');
  verifier(true, 'il ne revient pas : le téléphone envoie la feuille et annonce le prochain cours');
  await rallumer('ordi');
  await pages.ordi.page.locator('[data-geste="voirLaFeuille"]').waitFor();
  await pages.ordi.page.waitForTimeout(2500);
  verifier(lettres(julien, 'feuille').length === 1 && prochains().length === 1, 'l’ordinateur se rallume : il ne refait ni l’un ni l’autre');

  // L'après-midi, l'ordinateur se ferme au milieu de l'appel. Le lendemain, le téléphone en a lancé un autre.
  await avancer(4.5 * 3_600_000);
  await lancer();
  await surLes((nom) => compte(nom, 0));
  await signerSur('ordi', 'Inès Roux');
  await surLes((nom) => compte(nom, 1));
  await eteindre('ordi');
  await geste('tel', 'clore');
  await avancer(40_000);
  await jusqua(() => lettres(julien, 'feuille').length === 2, 'la feuille de l’après-midi');
  await avancer(19 * 3_600_000);
  await lancerLAppel(pages.tel.page);
  await compte('tel', 0);
  await rallumer('ordi');
  await geste('ordi', 'voirLesNoms');
  await compte('ordi', 0);
  const [debutTel, debutOrdi] = await Promise.all(['tel', 'ordi'].map(async (nom) => (await garde(nom)).journal.split('\n')[1]));
  verifier(debutTel === debutOrdi, 'fermé pendant l’appel de la veille, l’ordinateur le voit clos, et suit celui du jour');

  // Les deux sans réseau. Chacun clôt de son côté : la première clôture compte.
  await surLes(couper);
  await surLes((nom) => pages[nom].page.getByText(/en a peut-être compté d’autres/).first().waitFor());
  await signerSur('tel', 'Léa Martin');
  await geste('tel', 'clore');
  await avancer(5000);
  await signerSur('ordi', 'Inès Roux');
  await geste('ordi', 'clore');
  await surLes((nom) => titre(nom, 'Clos et signé').waitFor());
  await surLes((nom) => chez[nom].retablir());
  await jusqua(async () => (await garde('tel')).journal === (await garde('ordi')).journal, 'la même feuille sur les deux');
  const feuille = coeur.Appel.relire((await garde('ordi')).journal, undefined, awa);
  verifier(feuille.lignes().filter((l) => l.etat === 'present').map((l) => l.prenom).join() === 'Léa' && /Inès Roux une absence ce matin · signature arrivée après la clôture/.test(net(await texteDe(pages.ordi.page))), 'close deux fois sans réseau, la première clôture compte sur les deux');

  // Jeudi, le matin se clôt juste avant l'heure où l'app passe à l'après-midi.
  await avancer(new Date('2026-11-19T12:29:35+01:00').getTime() - horloge());
  await lancer();
  await surLes((nom) => compte(nom, 0));
  await signerSur('tel', 'Yanis Haddad');
  await compte('ordi', 1);
  await geste('tel', 'clore');
  await surLes((nom) => titre(nom, 'Clos et signé').waitFor());
  const duMatin = () => lettres(julien, 'feuille').filter((l) => /\t2026-11-19\tmatin\t/.test(l.journal)).length;
  const avantDeRelancer = duMatin();
  await avancer(new Date('2026-11-19T12:30:01+01:00').getTime() - horloge());
  await lancer();
  await surLes((nom) => compte(nom, 0));
  await jusqua(duMatin, 'la feuille de jeudi matin');
  await pages.ordi.page.waitForTimeout(1500);
  verifier(!avantDeRelancer && duMatin() === 1, 'l’appel de l’après-midi se lance moins de trente secondes après la clôture : la feuille du matin part aussitôt, une fois');
} catch (e) {
  console.error(e);
  await capturerLEchec();
  verifier(false, `le scénario s’arrête : ${String(e).split('\n')[0]}`);
} finally {
  await navigateur.close();
  serveur.close();
  await Promise.all([chez.tel.fermer(), chez.ordi.fermer()]);
  await relais.fermer();
}
conclure();
