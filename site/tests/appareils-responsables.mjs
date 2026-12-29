// Ce qu'un responsable fait dans sa classe sur un de ses appareils, l'autre l'apprend. Awa invite Sandrine depuis son
// téléphone, et l'accepte à l'ordinateur. Elle accepte Karim sur les deux, sans réseau. Elle règle la classe, vérifie
// l'identité de Léa, corrige son nom et passe la main. À la fin, les deux appareils savent la même chose.
//
// Ce qu'elle envoie à la classe est à part (appareils-envois.mjs), et l'appel aussi (appareils-appel.mjs).
//
// npm run construire, puis npm run appareils-responsables.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, aLaClasse, avancer, boiteDe, capturerLEchec, classeDe, coeur, conclure, deuxAppareils, filmer, horloge, jusqua, lancerLeNavigateur } from './banc.mjs';
import { net, ouvrirUnAppareil, photoDuQr, publierSur, regler, reseau, saventPareil, serveur, simulerUneCamera, surSonFil, textes, uneClasse, verifier } from './banc.mjs';

const MARDI = new Date('2026-11-17T09:05:00+01:00');
const ENTREE = MARDI.getTime() - 9 * 86_400_000;
regler(MARDI);
const relais = await lancerRelais(0, { horloge });
const chez = { tel: await reseau(relais), ordi: await reseau(relais) };
const navigateur = await lancerLeNavigateur();

const [awa, julien, sandrine, lea, yanis, ines, karim] = Array.from({ length: 7 }, () => new coeur.Appareil());
const sio2 = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]], [['Léa', 'Martin', lea], ['Yanis', 'Haddad', yanis]], ENTREE);
const { code } = sio2;
const STOCKAGES = deuxAppareils({ cles: awa.secrets(), moi: { prenom: 'Awa', nom: 'Diallo' }, 'derniere-classe': code, classes: [sio2.chezUnResponsable('chef')] }, ENTREE);

const ecrireA = (a, lettre) => publierSur(relais, boiteDe(a), coeur.sceller(a.boite(), JSON.stringify({ v: 1, code, ...lettre })));
const lettres = (a, t) =>
  relais.gardes
    .filter((e) => e.tags[0][1] === boiteDe(a))
    .map((e) => JSON.parse(a.ouvrir(e.content)))
    .filter((l) => l.t === t);
const demandeDe = (a, prenom, nom) => a.demander_entree(code, prenom, nom, horloge());
const ouvrir = async (nom, options, avant) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), liste: { principaux: chez[nom].urls, secours: [] }, stockage: STOCKAGES[nom], avant });
  page.setDefaultTimeout(12_000);
  return page;
};
const laPorteDe = async (nom) => coeur.lire_porte(code, (await classeDe(nom)).porte);
const RESPONSABLES = [awa, julien, sandrine].map((a) => a.cle());
const acceptation = (texte) => coeur.lire_acceptation(code, texte, RESPONSABLES);
const nomsDes = async (nom) => (await classeDe(nom)).membres.map((m) => acceptation(m).prenom);
const aLEntree = async (page) => {
  while (await page.locator('[data-geste="retour"]').count()) await page.click('[data-geste="retour"]');
};
const auxMembres = async (page) => {
  await aLEntree(page);
  await aLaClasse(page);
  await page.click('[data-onglet="membres"]');
};
const accepter = async (page) => {
  await page.click('[data-geste="accepter"]');
  await page.click('.touche[data-geste="valider"]');
};
const pasLa = (page, geste) => page.locator(`[data-geste="${geste}"]`).waitFor({ state: 'detached' });

try {
  const [tel, ordi] = await Promise.all([ouvrir('tel', TEL, simulerUneCamera), ouvrir('ordi', ORDI)]);
  // La première fois, le téléphone dit toute la classe. Ensuite, seulement ce qu'elle y fait.
  await jusqua(() => surSonFil(relais, awa, 'classe').length, 'la classe, dite en entier');

  // Le téléphone montre l'invitation, et Sandrine la lit aussitôt. L'ordinateur reçoit sa demande avant de savoir
  // qu'elle est invitée.
  await auxMembres(tel);
  await tel.click('[data-geste="nommer"]');
  await tel.check('input[name="role"][value="centre"]');
  await tel.click('[data-geste="montrerInvitation"]');
  const jeton = (await tel.locator('[data-lien]').getAttribute('data-lien')).split('#a=')[1].split('.')[2];
  await ecrireA(awa, { t: 'adjoint', demande: demandeDe(sandrine, 'Sandrine', 'Robert'), jeton });
  await ordi.click('[data-geste="accepterAdjoint"]');
  await jusqua(async () => (await laPorteDe('tel')).responsables.length === 3, 'Sandrine dans la porte, sur le téléphone');
  await aLEntree(tel);
  await pasLa(tel, 'accepterAdjoint');
  const { role } = (await laPorteDe('tel')).responsables.find((r) => r.cle === sandrine.cle());
  const restent = (await Promise.all(['tel', 'ordi'].map((nom) => classeDe(nom)))).flatMap((c) => [...(c.candidats ?? []), ...(c.invitations ?? [])]);
  verifier(role === 'centre' && !restent.length, 'invitée depuis le téléphone, acceptée à l’ordinateur : Sandrine est responsable sur les deux, n’attend plus nulle part, et son invitation ne sert plus');

  // Inès demande à entrer.
  await ecrireA(awa, { t: 'entree', demande: demandeDe(ines, 'Inès', 'Roux') });
  await ordi.locator('[data-geste="accepter"]').waitFor();
  await accepter(tel);
  await jusqua(async () => (await nomsDes('ordi')).length === 3, 'Inès dans la classe, sur l’ordinateur');
  await pasLa(ordi, 'accepter');
  verifier((await nomsDes('ordi')).sort().join() === 'Inès,Léa,Yanis' && !(await classeDe('ordi')).demandes.length, 'Inès, acceptée sur le téléphone : l’ordinateur ne la propose plus');

  // Karim aussi. Les deux appareils n'ont plus de réseau, et Awa l'accepte sur l'un, puis sur l'autre.
  await ecrireA(awa, { t: 'entree', demande: demandeDe(karim, 'Karim', 'Benali') });
  await Promise.all([tel, ordi].map((page) => page.locator('[data-geste="accepter"]').waitFor()));
  for (const r of Object.values(chez)) r.couper();
  await accepter(tel);
  await avancer(60_000);
  await accepter(ordi);
  for (const r of Object.values(chez)) r.retablir();
  await jusqua(() => lettres(karim, 'admis').length === 2, 'ses deux réponses');
  await saventPareil('tel', 'ordi');
  const acceptations = lettres(karim, 'admis').map((l) => acceptation(l.acceptation).quand);
  const gardee = (await classeDe('ordi')).membres.map(acceptation).filter((m) => m.cle === karim.cle());
  verifier(gardee.length === 1 && gardee[0].quand === Math.min(...acceptations) && acceptations[0] !== acceptations[1], 'Karim, accepté sur les deux sans réseau, n’est dans la classe qu’une fois');

  // Un réglage, allumé à l'ordinateur. Le téléphone vérifie alors l'identité de Léa.
  await auxMembres(ordi);
  await ordi.click('[data-geste="reglages"]');
  await ordi.click('[role="switch"][data-reglage="identite-a-verifier"]');
  await auxMembres(tel);
  await tel.locator(`[data-geste="verifierIdentite"][data-cle="${lea.cle()}"]`).click();
  verifier((await laPorteDe('tel')).reglages.join() === 'identite-a-verifier', 'un réglage allumé à l’ordinateur vaut sur le téléphone');
  await filmer(tel, await photoDuQr(navigateur, lea.montrer_son_telephone(code, horloge())));
  await tel.locator('[data-geste="annulerIdentite"]').waitFor();
  await tel.waitForTimeout(2500);
  verifier(!(await classeDe('ordi')).identitesEnAttente?.length && !(await classeDe('ordi')).identites?.length, 'ce qui attend trente secondes sur le téléphone ne se voit pas à l’ordinateur');
  await avancer(31_000);
  await auxMembres(ordi);
  await ordi.locator('main .rangee', { hasText: 'Léa Martin' }).getByText(/identité vérifiée/).waitFor();
  verifier((await ordi.locator('main [data-geste="verifierIdentite"]').count()) === 3, 'l’identité de Léa, vérifiée au téléphone, l’est à l’ordinateur');

  // Son nom, corrigé à l'ordinateur.
  await ordi.click('[data-geste="moi"]');
  await ordi.click('[data-geste="corrigerNom"]');
  await ordi.fill('#nom', 'Diallo-Sow');
  await ordi.click('[data-geste="corriger"]');
  await avancer(31_000);
  await aLEntree(tel);
  await tel.click('[data-geste="moi"]');
  await tel.getByText('Awa Diallo-Sow').waitFor();
  verifier(true, 'son nom, corrigé à l’ordinateur, change sur le téléphone');

  // La main, passée depuis le téléphone.
  await auxMembres(ordi);
  await ordi.locator('[data-geste="nommer"]').waitFor();
  await auxMembres(tel);
  await tel.click('[data-geste="passer"]');
  await tel.locator('label', { hasText: 'Julien Morel' }).click();
  await tel.click('[data-geste="passerLaMain"]');
  await avancer(31_000);
  await Promise.all([tel, ordi].map((page) => pasLa(page, 'nommer')));
  const chefs = await Promise.all([tel, ordi].map(async (page) => (await textes(page.locator('.rangee', { hasText: 'chef' }))).map(net).join()));
  const roles = (await Promise.all(['tel', 'ordi'].map((nom) => classeDe(nom)))).map((c) => c.role);
  verifier(chefs.every((t) => t.startsWith('Julien Morel')) && roles.join() === 'adjoint,adjoint' && !(await ordi.locator('[data-geste="reglages"]').count()), `elle passe la main depuis le téléphone : l’ordinateur sait qu’elle n’est plus chef (${chefs.join(' / ')})`);

  await saventPareil('tel', 'ordi');
  verifier(true, 'au bout du compte, les deux appareils savent la même chose de la classe');
} catch (e) {
  console.error(e);
  await capturerLEchec();
  verifier(false, `le scénario s’arrête : ${String(e).split('\n')[0]}`);
} finally {
  await navigateur.close();
  serveur.close();
  await Promise.all([chez.tel, chez.ordi].map((r) => r.fermer()));
  await relais.fermer();
}
conclure();
