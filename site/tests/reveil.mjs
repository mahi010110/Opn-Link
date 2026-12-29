// Une page endormie, et ses connexions mortes sans que personne ne le dise. Le téléphone de Léa se réveille et voit
// l'appel ouvert pendant qu'il dormait. Sa présence, partie dans une connexion perdue, repart avant que le code ne
// périme. L'ordinateur d'Awa se réveille pendant l'appel : il attend de savoir ce que son téléphone a noté avant de
// laisser clore. Une connexion qui répond ne se rouvre pas.
//
// npm run construire, puis npm run reveil.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, coeur, horloge, lancerLeNavigateur, pages, regler, serveur, uneClasse } from './banc.mjs';
import { avancer, capturer, capturerLEchec, conclure, jusqua, ouvrirUnAppareil, reseau, stocke, texteDe, verifier } from './banc.mjs';

const MARDI = new Date('2026-11-17T09:05:00+01:00');
const ENTREE = MARDI.getTime() - 9 * 86_400_000;
regler(MARDI);
const relais = await lancerRelais(0, { horloge });
const chez = { tel: await reseau(relais), ordi: await reseau(relais), lea: await reseau(relais) };
const navigateur = await lancerLeNavigateur();

const [awa, lea, yanis] = Array.from({ length: 3 }, () => new coeur.Appareil());
const sio2 = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa]], [['Léa', 'Martin', lea], ['Yanis', 'Haddad', yanis]], ENTREE);
const IDS = { tel: coeur.nouvel_identifiant(), ordi: coeur.nouvel_identifiant() };
const RELIES = {
  tel: { moi: IDS.tel, autres: [{ id: IDS.ordi, sorte: 'ordinateur', navigateur: 'Chrome sur Linux', depuis: ENTREE }] },
  ordi: { moi: IDS.ordi, relie: ENTREE, servi: true, responsable: true, autres: [{ id: IDS.tel, sorte: 'telephone', navigateur: 'Chrome sur Android', depuis: ENTREE }] },
};
const SECOURS = { secours: { vue: ENTREE, arretee: ENTREE, notee: ENTREE }, phrase: new coeur.Phrase().texte() };
const ouvrir = async (nom, options, stockage) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, {
    quand: new Date(horloge()),
    liste: { principaux: chez[nom].urls, secours: [] },
    stockage: { 'derniere-classe': sio2.code, ...stockage },
  });
  page.setDefaultTimeout(12_000);
  return page;
};
const deAwa = { cles: awa.secrets(), moi: { prenom: 'Awa', nom: 'Diallo' }, classes: [sio2.chezUnResponsable('chef')] };
const compte = (nom, combien) => pages[nom].page.locator('h2', { hasText: new RegExp(`^${combien} sur 2$`) }).first().waitFor();
const codeDeLAppel = async () => {
  const { journal, secret } = (await stocke(pages.tel.page, 'tel', 'appels'))[sio2.code];
  return coeur.Appel.relire(journal, secret, awa).qr(horloge()).code;
};
const enAttente = (page) => page.locator('.touche.attend', { hasText: 'j’attends ce qu’a noté ton téléphone' });
/// Le temps passe par petits bonds : la page, qui regarde l'heure chaque seconde, ne croit pas avoir dormi.
const attendreEveille = async (ms) => {
  for (const fin = horloge() + ms; horloge() < fin; ) {
    await avancer(3000);
    await pages.tel.page.waitForTimeout(1050);
  }
};

try {
  const [tel, telLea] = await Promise.all([
    ouvrir('tel', TEL, { ...deAwa, ...SECOURS, appareils: RELIES.tel }),
    ouvrir('lea', TEL, { cles: lea.secrets(), moi: { prenom: 'Léa', nom: 'Martin' }, classes: [sio2.chezUnApprenant(sio2.membres[0])], ...SECOURS }),
  ]);
  await telLea.getByText('Pas d’appel ouvert').or(telLea.locator('main')).first().waitFor();
  await jusqua(() => relais.connexions.length >= 2, 'les deux téléphones joignent le relais');
  await telLea.waitForTimeout(500);

  // Le débogueur arrête la page, comme le ferait le téléphone : ni minuterie, ni message.
  const outils = await pages.lea.contexte.newCDPSession(telLea);
  await outils.send('Debugger.enable');
  chez.lea.rendreMuettes();
  await outils.send('Debugger.pause');
  await tel.click('[data-geste="lancer"]');
  await compte('tel', 0);
  await tel.waitForTimeout(6500);
  await outils.send('Debugger.resume');
  await outils.send('Debugger.disable');
  verifier(!(await telLea.locator('[data-geste="signer"]').count()), 'endormi, le téléphone de Léa n’a pas su que l’appel s’ouvrait');
  await telLea.locator('[data-geste="signer"]').waitFor({ timeout: 9000 });
  verifier(true, 'réveillé sur une connexion morte, il la rouvre et propose de signer');

  // Le réseau du centre perd la connexion de Léa pendant qu'elle vise le QR.
  chez.lea.rendreMuettes();
  await telLea.click('[data-geste="signer"]');
  for (const n of await codeDeLAppel()) await telLea.click(`[data-geste="chiffre"][data-n="${n}"]`);
  await telLea.waitForTimeout(500);
  await tel.locator('h2', { hasText: /^0 sur 2$/ }).waitFor();
  const parti = horloge();
  await attendreEveille(44_000);
  await compte('tel', 1);
  verifier(horloge() - parti < 60_000, 'sa présence part dans une connexion morte : elle repart à temps, et compte');
  await telLea.getByText(/reçue par Awa Diallo/).first().waitFor();

  // L'ordinateur d'Awa dort pendant que son téléphone compte.
  const ordi = await ouvrir('ordi', ORDI, { ...deAwa, appareils: RELIES.ordi });
  await compte('ordi', 1);
  await ordi.locator('.touche[data-geste="clore"]:not(.attend)').waitFor();
  chez.ordi.rendreMuettes();
  await tel.locator('.rangee', { hasText: 'Yanis Haddad' }).first().click();
  await tel.click('[data-geste="ici"]');
  await compte('tel', 2);
  await avancer(120_000);
  await enAttente(ordi).waitFor();
  verifier((await ordi.locator('h2', { hasText: /^1 sur 2$/ }).count()) === 1, 'réveillé pendant l’appel, l’ordinateur dit qu’il attend ce qu’a noté le téléphone');
  await capturer(ordi, '330-cloture-qui-attend');
  await ordi.click('[data-geste="clore"]', { force: true });
  await ordi.waitForTimeout(300);
  verifier(!/Clos et signé/.test(await texteDe(ordi)), 'il ne laisse pas clore sur un compte qu’il ne connaît pas encore');
  await avancer(6000);
  await compte('ordi', 2);
  await ordi.locator('.touche[data-geste="clore"]:not(.attend)').waitFor();
  verifier(true, 'la connexion rouverte, il a le bon compte et laisse clore');

  // Des connexions qui marchent.
  const avant = relais.connexions.length;
  await avancer(600_000);
  await ordi.waitForTimeout(1500);
  await avancer(8000);
  await ordi.waitForTimeout(1500);
  verifier(relais.connexions.length === avant && !(await enAttente(ordi).count()), 'une page qui se réveille sur une connexion vivante la garde');

  // Un relais lent, et rien de neuf : seule sa réponse redonne la touche.
  relais.lectureMs = 2500;
  await avancer(60_000);
  await enAttente(ordi).waitFor();
  await ordi.locator('.touche[data-geste="clore"]:not(.attend)').waitFor({ timeout: 6000 });
  relais.lectureMs = 0;
  verifier(true, 'un relais lent répond : la touche revient aussitôt');
} catch (e) {
  console.error(e);
  await capturerLEchec();
  verifier(false, `le scénario s’arrête : ${String(e).split('\n')[0]}`);
} finally {
  await navigateur.close();
  serveur.close();
  await Promise.all(Object.values(chez).map((x) => x.fermer()));
  await relais.fermer();
}
conclure();
