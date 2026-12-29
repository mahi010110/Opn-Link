// L'écran de la salle, avec un seul appareil. Julien n'a que son téléphone : le QR de l'appel et les noms y prennent
// la place l'un de l'autre. Nadia n'a que son ordinateur, et la salle le voit : l'appel y prend tout l'écran, va sur un
// second écran, ou se réduit en une bande. Un téléphone et un ordinateur reliés sont dans appareils-salle.mjs.
//
// Un guetteur note, dans chaque fenêtre, si un nom d'apprenant passe à côté de ce que voit la salle, même un instant.
//
// npm run construire, puis npm run salle.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, coeur, horloge, lancerLeNavigateur, pages, regler, serveur, uneClasse } from './banc.mjs';
import { agrandir, attendreEveille, avancer, boiteDe, capturer, capturerLEchec, conclure, eteindre, guetterLesNoms, jusqua, nomsALaSalle, ouvrirUnAppareil, publierSur, rallumer, reseau, stocke, texteDe, tientEnLargeur, tropPetits, verifier } from './banc.mjs';

const HEURE = 3_600_000;
const LUNDI_9 = new Date('2026-11-16T09:00:00+01:00').getTime();
regler(new Date(LUNDI_9 + 5 * 60_000));
const relais = await lancerRelais(0, { horloge });
const chezNadia = await reseau(relais);
const navigateur = await lancerLeNavigateur();
const [julien, ines, tom, nadia, zoe, rayan] = Array.from({ length: 6 }, () => new coeur.Appareil());
const mco = uneClasse('BTS MCO 1', [['Julien', 'Morel', julien]], [['Inès', 'Roux', ines], ['Tom', 'Garcia', tom]], LUNDI_9);
const ndrc = uneClasse('BTS NDRC 1', [['Nadia', 'Colin', nadia]], [['Zoé', 'Perrin', zoe], ['Rayan', 'Cherif', rayan]], LUNDI_9);
const NOMS = ['Inès', 'Roux', 'Tom', 'Garcia', 'Zoé', 'Perrin', 'Rayan', 'Cherif'];

// L'écran que garde allumé la page, et le second écran qu'on branche.
const lesEcrans = () => {
  if (location.protocol === 'about:') return;
  window.veilles = 0;
  navigator.wakeLock.request = async () => {
    window.veilles++;
    return Object.assign(new EventTarget(), {
      released: false,
      async release() {
        if (!this.released) window.veilles--;
        this.released = true;
      },
    });
  };
  Object.defineProperty(Screen.prototype, 'isExtended', { get: () => localStorage.getItem('deux-ecrans') === 'oui' });
};
const ouvrir = async (nom, cles, options, classe, qui, urls = [relais.url]) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, {
    quand: new Date(horloge()),
    cles: cles.secrets(),
    liste: { principaux: urls, secours: [] },
    stockage: { classes: [classe], ...(qui && { moi: { prenom: qui[0], nom: qui[1] } }) },
    avant: `${guetterLesNoms(NOMS)} (${lesEcrans})()`,
  });
  page.setDefaultTimeout(12_000);
  return page;
};
const unNom = async (page) => {
  const dit = `${await page.title()} ${await page.evaluate(() => document.body.textContent)}`;
  return NOMS.filter((n) => dit.includes(n)).join(', ');
};
const leQr = (page) => page.locator('[data-qr]').getAttribute('data-qr');
const nEstPlusLa = async (page, quoi) => !(await page.locator(quoi).count());
const compte = (page, combien) => page.locator('h2, .salle-compte', { hasText: new RegExp(`^${combien} sur 2$`) }).first().waitFor();
const appelDe = async (nom, code, cles) => {
  const { journal, secret } = (await stocke(pages[nom].page, nom, 'appels'))[code];
  return coeur.Appel.relire(journal, secret, cles);
};
/// Un apprenant vise ce QR, et son téléphone envoie sa présence.
const viser = (qui, qr, a) => publierSur(relais, boiteDe(a), coeur.sceller(a.boite(), JSON.stringify({ v: 1, t: 'presence', presence: qui.signer_qr(qr, horloge()) })));
const jusquA = (quand) => avancer(quand - horloge());

async function unTelephoneSeul() {
  const tel = await ouvrir('julien', julien, TEL, mco.chezUnResponsable('chef'), ['Julien', 'Morel']);
  const telInes = await ouvrir('ines', ines, TEL, mco.chezUnApprenant(mco.membres.find((m) => coeur.lire_acceptation(mco.code, m, [julien.cle()]).prenom === 'Inès')));

  await tel.click('[data-geste="classe"]');
  await tel.click('[data-onglet="membres"]');
  await tel.click('[data-geste="inviter"]');
  await tel.locator('.qr[data-lien]').waitFor();
  verifier(await nEstPlusLa(tel, '[data-geste="montrer"]'), 'un téléphone seul n’a pas d’autre écran : « Inviter » montre le QR de la classe, sans « Montrer à la salle »');
  for (let n = 0; n < 2; n++) await tel.click('[data-geste="retour"]');

  await tel.click('.touche[data-geste="lancer"]');
  await compte(tel, 0);
  const code = await tel.locator('.grand-code[data-code]').getAttribute('data-code');
  verifier(code === (await appelDe('julien', mco.code, julien)).qr(horloge()).code && !(await unNom(tel)), `lancé, l’appel s’ouvre sur son QR, ses six chiffres et le compte, sans aucun nom${await unNom(tel)}`);
  await capturer(tel, '338-telephone-qr');
  await telInes.click('[data-geste="signer"]');
  for (const n of code) await telInes.click(`[data-geste="chiffre"][data-n="${n}"]`);
  await compte(tel, 1);
  verifier((await tel.locator('[data-qr]').count()) === 1 && !(await unNom(tel)), 'Inès tape les six chiffres qu’elle y lit : le compte passe à « 1 sur 2 », sans dire qui');

  // Le reçu d'Inès est parti, et l'app n'a pas dormi : rien d'autre que l'heure ne redessine l'écran.
  await tel.getByText('Tout est parti').first().waitFor();
  const avant = await leQr(tel);
  await attendreEveille(12_000);
  verifier((await leQr(tel)) !== avant, 'dix secondes plus tard, l’écran montre le QR suivant');
  await jusqua(async () => (await leQr(tel)) === (await appelDe('julien', mco.code, julien)).qr(horloge()).texte, 'le QR du moment');
  await jusqua(() => tel.evaluate(() => window.veilles === 1), 'l’écran gardé allumé');
  verifier(true, 'et il ne s’éteint pas');

  await tel.click('[data-geste="voirLesNoms"]');
  const auxNoms = /Inès Roux.*Tom Garcia|Tom Garcia.*Inès Roux/.test(await texteDe(tel)) && (await nEstPlusLa(tel, '[data-qr], [data-code]'));
  await jusqua(() => tel.evaluate(() => window.veilles === 0), 'l’écran qui peut s’éteindre');
  await tel.click('[data-geste="voirLeQr"]');
  verifier(auxNoms && (await tel.locator('[data-qr]').count()) === 1 && !(await unNom(tel)), '« Liste » met les noms à la place du QR, et « QR » le remet : jamais les deux');

  const petits = [];
  for (const [width, height] of [[390, 844], [360, 640]]) {
    await tel.setViewportSize({ width, height });
    const tient = await tel.evaluate(() => {
      const [corps, bas, chiffres] = ['main', 'footer', '[data-code]'].map((e) => document.querySelector(e).getBoundingClientRect());
      return chiffres.bottom <= bas.top && bas.bottom <= innerHeight + 1 && corps.top >= 0;
    });
    if (!tient || !(await tientEnLargeur(tel)) || (await tropPetits(tel)).length) petits.push(`${width} × ${height}`);
  }
  verifier(!petits.length, `le QR, les six chiffres et « Clore et signer » tiennent sans défiler, sur un petit téléphone aussi (${petits.join(', ') || '390 × 844 et 360 × 640'})`);
  verifier(await agrandir(tel, '339-telephone-qr-200'), 'le texte à 200 % tient en largeur');

  await tel.reload();
  await compte(tel, 1);
  verifier((await tel.locator('[data-qr]').count()) === 1 && !(await unNom(tel)), 'la page se recharge : elle rouvre sur le QR');
  await tel.click('[data-geste="clore"]');
  await tel.getByText('Clos et signé').first().waitFor();
  verifier(await nEstPlusLa(tel, '[data-qr], [data-geste="voirLeQr"]'), '« Clore et signer » se touche aussi depuis le QR');

  // L'après-midi, il oublie de clore.
  await jusquA(LUNDI_9 + 4.6 * HEURE);
  await tel.click('.touche[data-geste="lancer"]');
  await tel.locator('[data-qr]').waitFor();
  await eteindre('julien');
  await jusquA(LUNDI_9 + 24 * HEURE);
  await rallumer('julien');
  await tel.locator('[data-geste="clore"]').waitFor();
  verifier((await nEstPlusLa(tel, '[data-qr]')) && /Tom Garcia/.test(await texteDe(tel)), 'un appel oublié la veille s’ouvre sur les noms, pour le clore : il ne se signe plus');
  for (const nom of ['julien', 'ines']) await eteindre(nom);
}

async function unOrdinateurSeul() {
  await jusquA(LUNDI_9 + 48.1 * HEURE);
  const ordi = await ouvrir('nadia', nadia, ORDI, ndrc.chezUnResponsable('chef'), ['Nadia', 'Colin'], chezNadia.urls);
  const { contexte } = pages.nadia;
  await ordi.click('[data-onglet="fil"]');
  await ordi.fill('#annonce', 'Apportez votre convention.');
  await ordi.click('.touche[data-geste="lancer"]');
  await compte(ordi, 0);
  verifier(
    (await ordi.title()) === 'Appel · BTS NDRC 1 · Opn-Link' && (await nEstPlusLa(ordi, '[data-place]')) && !(await unNom(ordi)),
    'à l’ordinateur, l’appel prend tout l’écran : le QR, les six chiffres et le compte, sans un nom, même dans le titre de la page',
  );
  verifier(await nEstPlusLa(ordi, '[data-geste="autreEcran"]'), 'sans second écran branché, l’app n’en propose pas');
  await capturer(ordi, '340-ordinateur-appel');
  const mesures = [];
  for (const [width, height] of [[1280, 800], [1366, 650], [1920, 1080], [1024, 640]]) {
    await ordi.setViewportSize({ width, height });
    const tient = await ordi.evaluate(() => {
      const [qr, code, bas] = ['.salle-qr', '.salle-code', '.salle-bas'].map((e) => document.querySelector(e).getBoundingClientRect());
      return qr.bottom <= bas.top && code.bottom <= bas.top && code.left >= qr.right && code.right <= innerWidth && bas.bottom <= innerHeight + 1 && document.documentElement.scrollHeight <= innerHeight + 1;
    });
    if (!tient || !(await tientEnLargeur(ordi)) || (await tropPetits(ordi, 32)).length) mesures.push(`${width} × ${height}`);
  }
  await ordi.setViewportSize(ORDI.viewport);
  verifier(!mesures.length, `le QR, les six chiffres et les gestes tiennent dans l’écran, sans se toucher (${mesures.join(', ') || 'quatre tailles d’ordinateur'})`);

  await viser(zoe, await leQr(ordi), nadia);
  await compte(ordi, 1);
  await ordi.click('[data-geste="voirLesNoms"]');
  await ordi.locator('.rangee', { hasText: 'Zoé Perrin' }).first().waitFor();
  const revenu = (await nEstPlusLa(ordi, '[data-qr], .salle-corps')) && (await ordi.inputValue('#annonce')) === 'Apportez votre convention.';
  await ordi.click('[data-geste="voirLeQr"]');
  verifier(revenu && (await ordi.locator('.salle-qr').count()) === 1 && !(await unNom(ordi)), '« Voir les noms » rend les fenêtres, avec l’annonce commencée, et « QR » remet l’écran de la salle');

  // Sans réseau.
  chezNadia.couper();
  await avancer(20_000);
  await ordi.getByText(/^Pas de réseau/).first().waitFor();
  const sansReseau = await leQr(ordi);
  await avancer(10_000);
  await jusqua(async () => (await leQr(ordi)) !== sansReseau, 'le QR suivant, sans réseau');
  verifier(!(await unNom(ordi)), 'le réseau tombe : le QR continue de changer, et la ligne de faits le dit');
  chezNadia.retablir();
  await jusqua(() => nEstPlusLa(ordi, '.salle-gestes .faits, .salle-gestes >> text=/Pas de réseau/'), 'le réseau revenu');

  await ordi.click('[data-geste="clore"]');
  await ordi.getByText(/^Appel clos · /).waitFor();
  const clos = await texteDe(ordi);
  verifier(/1 sur 2/.test(clos) && /Annuler la clôture · \d+ s/.test(clos) && !(await unNom(ordi)), 'clos, l’écran dit l’heure et le compte, jamais qui manque');
  await capturer(ordi, '341-ordinateur-clos');
  await ordi.click('[data-geste="annuler"]');
  await ordi.locator('.salle-qr').waitFor();
  await ordi.reload();
  await ordi.locator('.salle-qr').waitFor();
  await ordi.click('[data-geste="clore"]');
  await ordi.getByText(/^Appel clos · /).waitFor();
  await ordi.click('[data-geste="voirLesNoms"]');
  await ordi.locator('.rangee', { hasText: 'Rayan Cherif' }).first().waitFor();
  verifier(await nEstPlusLa(ordi, '.salle-corps'), '« Annuler la clôture » remet le QR, la page rechargée aussi, et « Revenir au cours » montre qui manque');

  // Un second écran.
  await jusquA(LUNDI_9 + 52.6 * HEURE);
  await ordi.evaluate(() => localStorage.setItem('deux-ecrans', 'oui'));
  const apart = async (geste) => {
    const [fenetre] = await Promise.all([contexte.waitForEvent('page'), ordi.click(`[data-geste="${geste}"]`)]);
    fenetre.setDefaultTimeout(12_000);
    return fenetre;
  };
  await ordi.click('[data-onglet="membres"]');
  await ordi.click('[data-geste="inviter"]');
  await ordi.click('[data-geste="montrer"]');
  await ordi.locator('.salle-qr[data-lien]').waitFor();
  await ordi.evaluate(() => {
    window.ouvrirPourDeVrai = window.open;
    window.open = () => null;
  });
  await ordi.click('[data-geste="autreEcran"]');
  await ordi.getByText('Le navigateur a bloqué la fenêtre. Autorise celles de ce site, puis réessaie.').waitFor();
  verifier((await ordi.locator('.salle-qr[data-lien]').count()) === 1, 'le navigateur bloque la fenêtre : l’écran le dit, et garde le QR de la classe');
  await ordi.evaluate(() => (window.open = window.ouvrirPourDeVrai));
  const salle = await apart('autreEcran');
  await salle.locator('.salle-qr[data-lien]').waitFor();
  await ordi.getByText('Arrêter de montrer').waitFor();
  verifier(
    (await salle.title()) === 'Rejoindre · BTS NDRC 1' && (await salle.evaluate(() => window.guette)) && !(await ordi.getByText('Le navigateur a bloqué').count()),
    'puis « Sur l’autre écran » y met le QR de la classe, et cette fenêtre-ci revient à « Inviter »',
  );
  await salle.evaluate(() => (document.documentElement.requestFullscreen = async () => void (window.enPlein = true)));
  await salle.click('[data-geste="pleinEcran"]');
  verifier(await salle.evaluate(() => window.enPlein), 'son bouton « Plein écran » la met en plein écran');

  await ordi.click('.touche[data-geste="lancer"]');
  await compte(salle, 0);
  await ordi.getByText('L’autre écran montre le QR à la salle').first().waitFor();
  verifier(
    (await ordi.locator('.rangee', { hasText: 'Zoé Perrin' }).count()) > 0 && (await nEstPlusLa(ordi, '[data-qr]')) && (await leQr(salle)) === (await appelDe('nadia', ndrc.code, nadia)).qr(horloge()).texte && !(await unNom(salle)),
    'l’appel lancé prend la place sur l’autre écran, et l’ordinateur garde les noms',
  );
  await viser(rayan, await leQr(salle), nadia);
  await compte(salle, 1);
  await capturer(salle, '342-second-ecran');

  // La bande, au-dessus des diapositives.
  await ordi.click('[data-geste="voirLeQr"]');
  await ordi.locator('.salle-qr[data-qr]').waitFor();
  const bande = await apart('reduire');
  await bande.locator('.bande-corps').waitFor();
  const duMoment = (await appelDe('nadia', ndrc.code, nadia)).qr(horloge()).code;
  verifier((await texteDe(bande)).trim() === `${duMoment.slice(0, 3)} ${duMoment.slice(3)} 1 sur 2` && !(await unNom(bande)), '« Réduire » ouvre une bande, avec les six chiffres et le compte');
  await viser(zoe, await leQr(ordi), nadia);
  await compte(bande, 2);
  await ordi.click('[data-geste="clore"]');
  for (const fenetre of [salle, bande]) await fenetre.getByText(/^Appel clos · /).waitFor();
  await ordi.waitForTimeout(1200);
  const encore = !salle.isClosed() && !bande.isClosed();
  await avancer(3000);
  await jusqua(() => salle.isClosed() && bande.isClosed(), 'les deux fenêtres fermées');
  verifier(encore, 'clos, les deux le disent trois secondes, puis se ferment');

  // Elles ne restent pas sans l'app.
  await ordi.click('[data-geste="annuler"]');
  await ordi.locator('.salle-qr[data-qr]').waitFor();
  const autre = await apart('autreEcran');
  await autre.locator('.salle-qr[data-qr]').waitFor();
  await ordi.reload();
  await jusqua(() => autre.isClosed(), 'la fenêtre fermée avec l’app');
  await ordi.locator('.salle-qr[data-qr]').waitFor();
  verifier(true, 'l’app se recharge : l’autre fenêtre se ferme, et le QR revient sur celle-ci');
}

try {
  await unTelephoneSeul();
  await unOrdinateurSeul();
  const vus = await Promise.all(['julien', 'nadia'].map(async (nom) => {
    if (pages[nom].page.url() === 'about:blank') await rallumer(nom);
    return nomsALaSalle(pages[nom].page);
  }));
  verifier(!vus.some(Boolean), `à aucun moment un écran n’a montré à la fois ce que voit la salle et le nom d’un apprenant${vus.filter(Boolean).map((v) => ` (${v})`).join('')}`);
} catch (e) {
  console.error(e);
  await capturerLEchec();
  verifier(false, `le scénario s’arrête : ${String(e).split('\n')[0]}`);
} finally {
  await navigateur.close();
  serveur.close();
  await chezNadia.fermer();
  await relais.fermer();
}
conclure();
