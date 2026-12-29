// Le retour du téléphone ferme la fenêtre (docs/regles.md, partie 2). Chez un apprenant, chez un
// responsable, à la tablette et sans classe, l'essai ouvre chaque fenêtre qu'il peut atteindre, et
// revient de chacune avec le retour. À l'écran d'entrée, le retour quitte l'app.
//
// npm run construire, puis npm run retour.

import { lancerRelais } from '../outils/relais.mjs';
import { TEL, auSuivi, avancer, boiteDe, capturerLEchec, choisirUnFichier, coeur, conclure, demander, deposer, enPdf, envoyerASigner, horloge, jusqua, lancerLAppel, lancerLeNavigateur, lireEtSigner, lireJusquAuBout, ouvrirUnAppareil, publierSur, regler, serveur, uneClasse, verifier } from './banc.mjs';

regler(new Date('2026-11-17T10:00:00+01:00'));
const relais = await lancerRelais(0, { horloge });
const liste = { principaux: [relais.url], secours: [] };
const navigateur = await lancerLeNavigateur();

const [awa, julien, lea, noah, ines] = Array.from({ length: 5 }, () => new coeur.Appareil());
const LUNDI_9 = new Date('2026-11-09T09:00:00+01:00').getTime();
const responsables = [['Awa', 'Diallo', awa], ['Julien', 'Morel', julien]];
const sio2 = uneClasse('BTS SIO 2', responsables, [['Léa', 'Martin', lea], ['Noah', 'Petit', noah]], LUNDI_9);
const sio1 = uneClasse('BTS SIO 1', responsables, [['Léa', 'Martin', lea]], LUNDI_9);
const { code, fil } = sio2;
const porte = sio2.signerLaPorte(responsables, LUNDI_9 + 1, ['identite-a-verifier', coeur.regler_la_recherche('alternance', 1, '2026-11-09', ['nombre Candidatures envoyées'])]);
const TABLETTE = { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
/// Ce que chaque page est en train de charger.
const chargements = new WeakMap();
const ouvrir = async (nom, cles, stockage, { options = TEL, url } = {}) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), cles: cles?.secrets(), liste, stockage, url });
  page.setDefaultTimeout(8_000);
  const demandes = new Set();
  page.on('request', (r) => demandes.add(r));
  for (const fin of ['requestfinished', 'requestfailed']) page.on(fin, (r) => demandes.delete(r));
  chargements.set(page, demandes);
  return page;
};
const ecrireA = (cles, lettre) => publierSur(relais, boiteDe(cles), coeur.sceller(cles.boite(), JSON.stringify({ v: 1, code, ...lettre })), 30);
const surLeFil = (texte) => publierSur(relais, coeur.etiquette_du_fil(fil), coeur.chiffrer_pour_le_fil(fil, texte), 30);

// Ce qui envoie, efface ou change quelque chose, ce qui choisit un fichier, et ce qui sort de l'app.
// Tout le reste s'essaie.
const AGISSENT = new RegExp(
  [
    '\\|(accepterAdjoint|agrandir|ajouterCelleCi|annoncerProchain|annuler\\w*|arreter\\w*|basculer|clore|contester|corriger|depart|documentA\\w+|ecouter|effacer|enlever|enregistrer\\w*|envoyer\\w*|exporter|garder|ici|installer|joindre|lancer|noterLaPhrase|page|partir|pasMaClasse|pdf|photo|preparer|publier|reessayer|relancer|retard|retirer\\w*|retour|suivreLaRecherche|valider|verifier|voirLesNoms|voirLeQr)$',
    '^Créer une classe\\|creer$',
    '^Mes (cours|classes)\\|choisir$',
    '^Passer la main\\|passerLaMain$',
    '^Reprendre\\|chercher$',
  ].join('|'),
);
// « Identité » passe d'une personne à la suivante : son « Retour » mène à la liste, pas à la première.
// Sans caméra, « Taper un code » remplace le viseur.
const PLUS_HAUT = /^(Léa Martin\|verifierIdentite|QR\|code)$/;
/// L'écran, une fois la page calme : plus rien ne se charge, et rien n'a bougé depuis un moment. Un geste
/// recharge parfois la page : elle ne répond plus, puis dit « Chargement… » avant de répondre de nouveau.
async function calme(page) {
  for (const fin = Date.now() + 8000; Date.now() < fin; ) {
    const ici = await page
      .evaluate(
        () =>
          new Promise((fini) => {
            let minuterie;
            const attendre = () => {
              clearTimeout(minuterie);
              // L'historique change sans que l'écran bouge.
              const ouvertes = history.state?.ouvertes;
              minuterie = setTimeout(() => {
                if (history.state?.ouvertes !== ouvertes) return attendre();
                veille.disconnect();
                fini(!document.getElementById('chargement') && { titre: document.title.replace(' · Opn-Link', ''), ouvertes: history.state?.ouvertes ?? 0, retour: !!document.querySelector('[data-geste="retour"]') });
              }, 100);
            };
            const veille = new MutationObserver(attendre);
            veille.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
            attendre();
          }),
      )
      .catch(() => undefined);
    if (ici && !chargements.get(page).size) return ici;
  }
  throw new Error(`la page ne se calme pas (${await page.title()})`);
}

/// Touche un geste, et rend l'écran d'après. Une caméra ou une page rechargée répond parfois tard : on
/// attend d'abord que quelque chose bouge, deux secondes au plus.
async function toucher(page, n) {
  await page.evaluate(() => {
    window.bouge = new Promise((fini) => {
      new MutationObserver((_, veille) => (veille.disconnect(), fini())).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
      setTimeout(fini, 2000);
    });
  });
  await page.locator('[data-geste]:not([disabled])').nth(n).click();
  // « Créer une classe » recharge la page, qui oublie alors `bouge`. Sur une machine occupée, ça tarde.
  if (await page.evaluate(() => location.hash === '#creer').catch(() => true)) await page.waitForFunction(() => !window.bouge);
  await page.evaluate(() => window.bouge).catch(() => undefined);
  return calme(page);
}

/// Ouvre chaque fenêtre qu'on atteint d'ici, et en revient. Un onglet change le titre, pas la fenêtre. À
/// la tablette, une ligne de l'entrée remplace la fenêtre de droite : seuls les gestes de celle-ci comptent.
/// `depart` : l'écran d'où l'on part, et `chemin`, les fenêtres ouvertes. Rend ce qui ne va pas, et l'écran
/// où l'on finit.
async function parcourir(page, faits, vues, depart, chemin = []) {
  const { ouvertes } = depart;
  for (let ici = depart; ; ) {
    const { titre } = ici;
    const suivant = await page.locator('[data-geste]:not([disabled])').evaluateAll(
      (gestes, [titre, faits, dedans]) =>
        gestes
          .map((g, n) => ({ n, visible: g.offsetParent !== null && !(dedans && g.closest('[data-place="entree"]')), cle: g.dataset.onglet ? `|onglet ${g.dataset.onglet}` : `${titre}|${g.dataset.geste}` }))
          .filter((g) => g.visible && !faits.includes(g.cle))
          .sort((a, b) => a.cle.startsWith('|onglet') - b.cle.startsWith('|onglet') || a.n - b.n)[0],
      [titre, [...faits], ouvertes > 0],
    );
    if (!suivant) return { ici };
    faits.add(suivant.cle);
    if (AGISSENT.test(suivant.cle)) continue;
    ici = await toucher(page, suivant.n);
    if (ici.titre === titre) continue;
    const onglet = suivant.cle.startsWith('|onglet');
    const attendues = ouvertes + (onglet ? 0 : 1);
    if (!ici.retour) return { ennui: `« ${suivant.cle} » ouvre « ${ici.titre} », sans « Retour »` };
    if (ici.ouvertes !== attendues) return { ennui: `« ${suivant.cle} » : ${ici.ouvertes} pages dans l’historique, pour ${attendues} fenêtres` };
    if (chemin.includes(ici.titre)) return { ennui: `« ${suivant.cle} » rouvre « ${ici.titre} » par-dessus elle-même` };
    vues.set(ici.titre, Math.max(ici.ouvertes, vues.get(ici.titre) ?? 0));
    if (onglet) continue;
    // Un document ne se signe que lu en entier.
    if (await page.locator('#touche .touche.attend').count()) await lireJusquAuBout(page).then(() => calme(page));
    const dedans = await parcourir(page, faits, vues, ici, [...chemin, ici.titre]);
    if (dedans.ennui) return dedans;
    ici = dedans.ici;
    if (ici.ouvertes > ouvertes) {
      await page.goBack();
      ici = await calme(page);
    }
    if (PLUS_HAUT.test(suivant.cle) && !ici.ouvertes) return { ici };
    if (ici.titre !== titre || ici.ouvertes !== ouvertes) return { ennui: `« ${suivant.cle} » : le retour mène à « ${ici.titre || page.url()} », pas à « ${titre} »` };
  }
}
/// Le parcours d'un appareil, ce qu'il devait trouver, et combien de fenêtres s'ouvrent l'une sur l'autre.
const toutOuvrir = async (page, qui, niveaux, attendues, faits = new Set()) => {
  const vues = new Map();
  const { ennui } = await parcourir(page, faits, vues, await calme(page));
  const manque = attendues.filter((t) => !vues.has(t));
  const trop = [...vues].filter(([, n]) => n > niveaux).map(([titre, n]) => `${titre} : ${n}`);
  const dit = ennui ?? (manque.length ? `sans ${manque.join(', ')}` : trop.join(', '));
  verifier(!dit, `${qui} : ${vues.size} fenêtres s’ouvrent, ${Math.max(...vues.values())} l’une sur l’autre au plus, et le retour du téléphone ferme chacune${dit ? ` (${dit})` : ''}`);
};
/// À l'entrée, il ne reste rien à fermer : le retour rend la page d'avant l'app.
const quitteLApp = async (page) => {
  await calme(page);
  await page.goBack();
  return page.url() === 'about:blank';
};

/// Sans classe : le premier écran, et une classe créée depuis lui, ou depuis un lien.
async function sansClasse() {
  const [telTom, telZoe] = await Promise.all([ouvrir('tom'), ouvrir('zoe', undefined, undefined, { url: '/index.html#creer' })]);
  await telTom.locator('.touche[data-geste="viser"]').waitFor();
  await toutOuvrir(telTom, 'sans classe', 2, ['Code', 'QR', 'Créer une classe', 'Reprendre']);
  await telTom.click('[data-geste="creer"]');
  const remplir = async (page) => {
    for (const [champ, valeur] of [['prenom', 'Tom'], ['nom', 'Garcia'], ['classe', 'Atelier'], ['centre', 'Centre Exemple']]) await page.fill(`#${champ}`, valeur);
    await page.click('.touche[data-geste="creer"]');
    await page.locator('.touche[data-geste="inviter"]').waitFor();
  };
  await remplir(telTom);
  verifier(await quitteLApp(telTom), 'la classe créée, le retour quitte l’app : le formulaire ne revient pas');
  await telZoe.locator('#classe').waitFor();
  verifier(await quitteLApp(telZoe), 'un lien a ouvert « Créer une classe » : le retour rend la page d’où il vient');
}

try {
  const [reglement, cours] = await Promise.all(['Le badge se porte dans l’atelier.', 'Un routeur relie deux réseaux.'].map((texte) => enPdf(navigateur, `<p>${texte}</p>`)));
  // Lundi 9, Noah était là, pas Léa.
  const appel = sio2.tenirLAppel(awa, '2026-11-09', 'matin', LUNDI_9, [[noah, 'reseau', 3]]);
  appel.clore(LUNDI_9 + 720_000);
  await ecrireA(awa, { t: 'feuille', porte, journal: appel.journal() });
  await surLeFil(appel.annonce(fil, LUNDI_9 + 760_000));
  const tuteurs = [{ cle: noah.cle(), quand: LUNDI_9, secret: coeur.nouvelle_cle_de_tuteur(), mail: 'm.garnier@garage-exemple.fr' }];
  const chezUn = (role) => ({ ...sio2.chezUnResponsable(role), porte, tuteurs });
  const telAwa = await ouvrir('awa', awa, { classes: [chezUn('chef'), sio1.chezUnResponsable('chef')], moi: { prenom: 'Awa', nom: 'Diallo' } });
  await auSuivi(telAwa);
  await envoyerASigner(telAwa, 'Règlement intérieur', reglement);
  await demander(telAwa, 'Taille de ta blouse');
  await telAwa.click('[data-onglet="documentation"]');
  await deposer(telAwa, 'Chapitre 5', { fichier: 'routage.pdf', octets: cours });
  await telAwa.click('[data-onglet="suivi"]');
  await choisirUnFichier(telAwa, '[data-geste="documentAGarder"]', 'planning.pdf', cours);
  await telAwa.locator('.touche[data-geste="partir"]').waitFor();
  const { titre: aGarder } = await calme(telAwa);
  await telAwa.goBack();
  const { titre: apres } = await calme(telAwa);
  verifier(aGarder === 'À garder' && apres === 'Suivi', `un document choisi ouvre sa fenêtre, et le retour rend « Suivi » (${aGarder}, ${apres})`);
  await telAwa.click('[data-geste="retour"]');

  // Léa.
  const telLea = await ouvrir('lea', lea, { classes: [{ ...sio2.chezUnApprenant(sio2.membres[0]), porte }, sio1.chezUnApprenant(sio1.membres[0])] });
  await telLea.locator('.touche[data-geste="lireEtSigner"]').waitFor();
  await telLea.locator('[data-geste="ouvrirDemande"]').first().waitFor();
  await Promise.all([
    toutOuvrir(telLea, 'chez Léa', 3, ['Mes classes', 'Classe', 'Documentation', 'Support, Chapitre 5', 'Messages', 'Awa Diallo · Messages', 'Mes documents', 'Document, Règlement intérieur', 'Signer', 'Moi', 'Nom', 'Relier · code', 'Mes présences', 'Absence', 'Demande', 'Suivi', 'Secours']),
    sansClasse(),
  ]);

  // Léa répond, signe, justifie son absence et écrit à Awa. Inès demande à entrer.
  await lireEtSigner(telLea);
  await telLea.click('.touche[data-geste="ouvrirDemande"]');
  await telLea.click('[data-geste="fait"]');
  await telLea.click('.touche[data-geste="envoyer"]');
  await telLea.click('.touche[data-geste="faireLePoint"]');
  await telLea.locator('.choix label', { hasText: 'Ça avance' }).click();
  await telLea.click('.touche[data-geste="envoyer"]');
  await telLea.click('[data-geste="presences"]');
  await telLea.click('[data-geste="ouvrir"]');
  await telLea.locator('.choix label', { hasText: /transport/i }).click();
  await telLea.click('.touche[data-geste="envoyer"]');
  await telLea.getByText(/justifiée · transport/).waitFor();
  await telLea.click('[data-geste="retour"]');
  await publierSur(relais, boiteDe(awa), coeur.sceller(awa.boite(), JSON.stringify({ v: 1, t: 'message', code, message: lea.ecrire_message(code, awa.cle(), undefined, 'Je serai en retard demain.', horloge(), horloge()) })), 30);
  await ecrireA(awa, { t: 'entree', demande: ines.demander_entree(code, 'Inès', 'Roux', horloge()) });
  await telAwa.locator('[data-geste="accepter"]').waitFor();
  const tabJulien = await ouvrir('julien', julien, { classes: [chezUn('adjoint')], moi: { prenom: 'Julien', nom: 'Morel' } }, { options: TABLETTE });
  // Noah n'a pas répondu au questionnaire : le tableau le met en haut.
  for (const page of [telAwa, tabJulien]) await page.locator('[data-geste="tableau"]', { hasText: /1 sans nouvelles/ }).first().waitFor();
  const faits = new Set();
  await Promise.all([
    toutOuvrir(
      telAwa,
      'chez Awa',
      5,
      ['Fil', 'Suivi', 'Tableau', 'Noah Petit', 'Ses présences', 'Tuteur', 'Noah Petit · Messages', 'Demande', 'Redemander', 'Document', 'Contresigner', 'Nouvelle demande', 'Présences', 'Feuille', 'Corriger la feuille', 'Documentation', 'Support, Chapitre 5', 'Support', 'Membres', 'Identité · Léa Martin', 'Tuteurs', 'L’e-mail du centre', 'Inviter', 'Adjoint', 'Réglages', 'Questionnaire', 'Horaires', 'Passer la main', 'Messages', 'Mes cours', 'Créer une classe', 'Moi', 'Nom', 'Relier · code', 'Accepter', 'Secours'],
      faits,
    ),
    toutOuvrir(tabJulien, 'à la tablette', 5, ['Tableau', 'Noah Petit', 'Ses présences', 'Noah Petit · Messages', 'Demande', 'Redemander', 'Document', 'Contresigner', 'Nouvelle demande', 'Support', 'Support, Chapitre 5', 'Identité · Léa Martin', 'Tuteur', 'Inviter', 'Rejoindre · BTS SIO 2', 'Ensemble · BTS SIO 2', 'Accepter', 'Messages', 'Moi', 'Nom', 'Relier · code', 'Secours']),
  ]);

  // L'appel, puis sa clôture.
  await lancerLAppel(telAwa);
  await telLea.locator('.touche', { hasText: 'Signer' }).waitFor();
  await Promise.all([toutOuvrir(telAwa, 'pendant l’appel', 2, ['Léa Martin', 'Lire son QR'], faits), toutOuvrir(telLea, 'chez Léa pendant l’appel', 3, ['Présence', 'Réponse'])]);
  // Le QR et les noms se remplacent : aucun n'est une fenêtre de plus.
  await telAwa.click('[data-geste="voirLeQr"]');
  const auQr = await calme(telAwa);
  await telAwa.click('[data-geste="voirLesNoms"]');
  const auxNoms = await calme(telAwa);
  verifier(
    auQr.titre === 'L’appel · QR' && !auQr.ouvertes && !auxNoms.ouvertes,
    `du QR aux noms, l’écran change sans ouvrir de fenêtre (« ${auQr.titre} », ${auQr.ouvertes} ; « ${auxNoms.titre} », ${auxNoms.ouvertes})`,
  );
  await telAwa.click('.touche[data-geste="clore"]');
  await telAwa.locator('[data-geste="changerProchain"]').waitFor();
  await toutOuvrir(telAwa, 'après l’appel', 2, ['Prochain cours'], faits);

  // Le « Retour » de l'écran, la page rechargée et le bouton « Avant » ne laissent rien derrière eux.
  for (const geste of ['moi', 'corrigerNom', 'retour', 'retour']) await telLea.click(`[data-geste="${geste}"]`);
  verifier(await quitteLApp(telLea), 'chez Léa, « Retour » a fermé deux fenêtres : le retour du téléphone quitte l’app');
  for (const geste of ['classe', 'onglet"][data-onglet="membres', 'reglages']) await telAwa.click(`[data-geste="${geste}"]`);
  await telAwa.reload();
  await telAwa.locator('[data-geste="changerProchain"]').waitFor();
  verifier(await quitteLApp(telAwa), 'la page se recharge dans « Réglages » : l’app s’ouvre sur l’entrée, et le retour la quitte');
  await telAwa.goForward();
  await telAwa.locator('[data-geste="changerProchain"]').waitFor();
  await telAwa.click('[data-geste="moi"]');
  await calme(telAwa);
  await telAwa.goBack();
  await calme(telAwa);
  await telAwa.goForward();
  const { titre, ouvertes } = await calme(telAwa);
  verifier(titre === 'Clos et signé' && !ouvertes, `« Avant », après un retour, ne rouvre rien (${titre}, ${ouvertes})`);
  // Un nom corrigé change le titre de la fenêtre ouverte, sans en ouvrir une autre.
  await telAwa.click('[data-geste="messages"]');
  await telAwa.locator('[data-geste="ecrire"]', { hasText: 'Léa Martin' }).click();
  await ecrireA(awa, { t: 'nom', correction: lea.corriger_son_nom(code, 'Léa', 'Martin-Roux', horloge()) });
  await telAwa.locator('.barre-titre', { hasText: 'Léa Martin-Roux' }).waitFor();
  const { ouvertes: deux } = await calme(telAwa);
  await telAwa.goBack();
  const { titre: dessous } = await calme(telAwa);
  await telAwa.goBack();
  const { titre: entree } = await calme(telAwa);
  verifier(deux === 2 && dessous === 'Messages' && entree === 'Clos et signé' && (await quitteLApp(telAwa)), `Léa corrige son nom pendant qu’Awa lit sa conversation : toujours ${deux} fenêtres, un retour pour chacune (${dessous}, ${entree})`);
  // À la tablette, une ligne de l'entrée remplace la fenêtre de droite.
  const aDroite = tabJulien.locator('[data-place="ouverte"] h2').first();
  for (const geste of ['accepter', 'tableau']) await tabJulien.click(`[data-place="entree"] [data-geste="${geste}"]`);
  await calme(tabJulien);
  const remplacee = await aDroite.textContent();
  await tabJulien.goBack();
  await tabJulien.locator('.onglets').waitFor();
  verifier(remplacee === 'Tableau' && (await quitteLApp(tabJulien)), `à la tablette, « Tableau » a remplacé « Accepter » : un retour rend la classe, un autre quitte l’app (${remplacee})`);
} catch (e) {
  await capturerLEchec();
  verifier(false, `le scénario va jusqu’au bout (${e.message})`);
} finally {
  await navigateur.close();
  serveur.close();
  await relais.fermer();
}
conclure();
