// Ce qu'une personne du centre envoie et règle sur un de ses appareils, l'autre l'apprend. Mardi après-midi, Sandrine
// a son téléphone et l'ordinateur du bureau. Elle relance une feuille, prévient une entreprise, écrit d'une absence,
// envoie un document et le contresigne, demande une attestation, dépose un support et publie une annonce : tantôt sur
// l'un, tantôt sur l'autre. À la fin, les deux savent la même chose de la classe.
//
// Les personnes et les réglages sont dans appareils-responsables.mjs, l'appel dans appareils-appel.mjs.
//
// npm run construire, puis npm run appareils-envois.

import { lancerRelais } from '../outils/relais.mjs';
import { ORDI, TEL, aLaClasse, avancer, boiteDe, capturerLEchec, choisirUnFichier, classeDe, coeur, conclure, demander, deposer, dessiner, deuxAppareils } from './banc.mjs';
import { enPdf, enregistre, envoyerASigner, horloge, jusqua, laColonne, lancerLeNavigateur, leSupportDepose, net, ouvrirUnAppareil, pagesDuPdf } from './banc.mjs';
import { publierSur, regler, saventPareil, serveur, surSonFil, texteDe, textes, uneClasse, verifier } from './banc.mjs';

const le = (jour, heure) => new Date(`2026-11-${jour}T${heure}:00+01:00`).getTime();
regler(new Date(le('17', '14:05')));
const relais = await lancerRelais(0, { horloge });
const navigateur = await lancerLeNavigateur();

const [awa, sandrine, lea, yanis, ines] = Array.from({ length: 5 }, () => new coeur.Appareil());
const APPRENANTS = [['Léa', 'Martin', lea], ['Yanis', 'Haddad', yanis], ['Inès', 'Roux', ines]];
const sio2 = uneClasse('BTS SIO 2', [['Awa', 'Diallo', awa], ['Sandrine', 'Robert', sandrine, 'centre']], APPRENANTS, le('02', '09:00'));
const { code } = sio2;
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const RESPONSABLES = [awa.cle(), sandrine.cle()];
const STOCKAGES = deuxAppareils({ cles: sandrine.secrets(), moi: { prenom: 'Sandrine', nom: 'Robert' }, 'derniere-classe': code, classes: [sio2.chezUnResponsable('adjoint')] }, le('09', '10:00'));

const aSandrine = (lettre) => publierSur(relais, boiteDe(sandrine), coeur.sceller(sandrine.boite(), JSON.stringify({ v: 1, code, ...lettre })), 30);
const surLeFil = (texte) => publierSur(relais, coeur.etiquette_du_fil(sio2.fil), coeur.chiffrer_pour_le_fil(sio2.fil, texte), 30);
const sansLesMails = () => {
  const { click } = HTMLAnchorElement.prototype;
  HTMLAnchorElement.prototype.click = function () {
    if (this.protocol !== 'mailto:') click.call(this);
  };
};
const ouvrir = async (nom, options) => {
  const page = await ouvrirUnAppareil(navigateur, nom, options, { quand: new Date(horloge()), liste: { principaux: [relais.url], secours: [] }, stockage: STOCKAGES[nom], avant: sansLesMails });
  page.setDefaultTimeout(12_000);
  return page;
};
const ligne = (page, quoi) => page.locator('.manques > div, .rangee.a-completer', { hasText: quoi });
/// L'écran « À compléter ».
const auBureau = async (page) => {
  while (await page.locator('[data-geste="retour"]').count()) await page.click('[data-geste="retour"]');
  if (await page.locator('.reponse').count()) return;
  if (await page.locator('.cote [data-geste="bureau"]').count()) return page.click('.cote [data-geste="bureau"]');
  await page.click('[data-geste="mesCours"]');
  await page.click('[data-geste="retour"]');
};
/// La classe : à l'ordinateur, elle s'ouvre depuis la colonne du bureau.
const aSaClasse = async (page, onglet) => {
  await auBureau(page);
  const colonne = page.locator('.cote .rangee', { hasText: 'BTS SIO 2' });
  if (await colonne.count()) await colonne.click();
  else await aLaClasse(page);
  await page.click(`[data-onglet="${onglet}"]`);
};
const auxTuteurs = async (page) => {
  await aSaClasse(page, 'membres');
  await page.locator('[data-geste="tuteurs"]').first().click();
  await page.click(`[data-geste="ouvrir"][data-cle="${lea.cle()}"]`);
};
/// Combien de fois un fichier d'un seul morceau est parti sur les relais.
const envoisDe = (fichier) => relais.gardes.filter((e) => e.tags[0][1] === coeur.lire_fichier(fichier).etiquette).length;

try {
  // Lundi matin, Léa et Inès étaient absentes. Mardi matin, l'appel d'Awa est clos, et sa feuille se fait attendre.
  const lundi = sio2.tenirLAppel(awa, '2026-11-16', 'matin', le('16', '09:02'), [[yanis, 'reseau', 1]]);
  lundi.clore(le('16', '09:20'));
  await aSandrine({ t: 'feuille', porte: sio2.porte, journal: lundi.journal() });
  const mardi = sio2.tenirLAppel(awa, '2026-11-17', 'matin', le('17', '09:02'), APPRENANTS.map(([, , a]) => [a, 'reseau', 1]));
  mardi.clore(le('17', '09:20'));
  await surLeFil(mardi.annonce(sio2.fil, le('17', '09:20')));

  const [tel, ordi] = await Promise.all([ouvrir('tel', TEL), ouvrir('ordi', ORDI)]);
  // La première fois, le téléphone dit toute la classe. Ensuite, seulement ce qu'elle y fait.
  await jusqua(() => surSonFil(relais, sandrine, 'classe').length, 'la classe, dite en entier');
  await ligne(tel, 'Relancer Awa Diallo').getByText('Relancer Awa Diallo').click();
  await ligne(ordi, 'BTS SIO 2, matin').getByText(/relance à 14\sh\s\d\d/).waitFor();
  await ligne(ordi, 'BTS SIO 2, matin').getByText('Ne plus l’attendre').click();
  await ligne(tel, 'BTS SIO 2, matin').getByText(/plus attendue/).waitFor();
  verifier(true, 'une feuille relancée sur le téléphone, puis plus attendue à l’ordinateur : chacun le voit sur l’autre');

  // Le tuteur de Léa, invité à l'ordinateur. Le téléphone prévient l'entreprise.
  await auxTuteurs(ordi);
  await ordi.fill('#mail', 'm.garnier@garage-exemple.fr');
  await ordi.fill('#centre', 'scolarite@centre-exemple.fr');
  await ordi.click('[data-geste="preparer"]');
  await ordi.getByText('voit ses présences depuis le').waitFor();
  await auBureau(ordi);
  await ligne(ordi, 'Léa Martin').locator('[data-geste="prevenir"]').waitFor();
  await ligne(tel, 'Léa Martin').locator('[data-geste="prevenir"]').click();
  await ligne(ordi, 'Léa Martin').getByText(/mail préparé à 14\sh\s\d\d/).waitFor();
  verifier(true, 'le tuteur invité à l’ordinateur, l’entreprise prévenue du téléphone : l’ordinateur dit que le mail est préparé');

  // Une absence, réglée par un message.
  await ligne(tel, 'Inès Roux').locator('[data-geste="ecrireDUneAbsence"]').click();
  await tel.fill('#message', 'Tu étais absente lundi matin. Que s’est-il passé ?');
  await tel.click('[data-geste="envoyerMessage"]');
  await ligne(ordi, 'Inès Roux').getByText(/message à 14\sh\s\d\d/).waitFor();
  await jusqua(async () => (await classeDe('ordi')).messages?.length === 1, 'le message à Inès, à l’ordinateur');
  verifier(true, 'elle écrit à Inès depuis le téléphone : l’ordinateur a le message, et sait qu’il répond à cette absence');

  // Léa écrit. Sandrine la lit sur le téléphone, et lui répond à l'ordinateur.
  await aSandrine({ t: 'message', message: lea.ecrire_message(code, sandrine.cle(), undefined, 'Je peux passer au secrétariat ?', horloge(), horloge()) });
  await jusqua(async () => (await classeDe('ordi')).messages.some((m) => m.nouveau), 'son message, nouveau à l’ordinateur');
  await auBureau(tel);
  await tel.click('[data-geste="messages"]');
  await tel.locator('main .rangee', { hasText: 'Léa Martin' }).click();
  await tel.getByText('Je peux passer au secrétariat ?').waitFor();
  await jusqua(async () => !(await classeDe('ordi')).messages.some((m) => m.nouveau), 'son message, lu aussi à l’ordinateur');
  await ordi.click('[data-geste="messages"]');
  await ordi.locator('main .rangee', { hasText: 'Léa Martin' }).click();
  await ordi.fill('#message', 'Oui, jusqu’à 17 heures.');
  await ordi.click('[data-geste="envoyerMessage"]');
  await tel.getByText('Oui, jusqu’à 17 heures.').waitFor();
  verifier(true, 'un message lu sur le téléphone n’est plus nouveau à l’ordinateur, et la réponse écrite à l’ordinateur est sur le téléphone');

  // Un document à signer, envoyé de l'ordinateur et contresigné sur le téléphone.
  const reglement = await enPdf(navigateur, '<h1>Règlement intérieur</h1><p>Le centre ouvre à 8 heures.</p>');
  await aSaClasse(ordi, 'suivi');
  await envoyerASigner(ordi, 'Règlement intérieur', reglement);
  await jusqua(async () => (await classeDe('tel')).documents?.[0]?.arrive, 'le document et son fichier, sur le téléphone');
  const [{ texte, fichier: leReglement }] = (await classeDe('tel')).documents;
  for (const [prenom, nom, a] of APPRENANTS.slice(0, 2))
    await aSandrine({ t: 'signature', signature: a.signer_document(code, texte, RESPONSABLES, prenom, nom, 'nom', `${prenom} ${nom}`, horloge()), quand: horloge() });
  await aSaClasse(tel, 'suivi');
  await tel.locator('[data-geste="document"]', { hasText: 'Règlement intérieur' }).getByText('2 sur 3').waitFor();
  await laColonne(ordi, 'Règlement intérieur').click();
  await ordi.locator('[data-geste="contresigner"]', { hasText: 'Contresigner les 2' }).waitFor();
  await tel.locator('[data-geste="document"]', { hasText: 'Règlement intérieur' }).click();
  await tel.locator('[data-geste="contresigner"]', { hasText: 'Contresigner les 2' }).click();
  await tel.locator('.dessin').waitFor();
  await dessiner(tel);
  await tel.click('.touche[data-geste="valider"]');
  await ordi.getByText('contresigné').nth(1).waitFor();
  const signe = (await pagesDuPdf((await enregistre(ordi, `#pdf-${lea.cle()}`)).octets)).at(-1);
  verifier((await ordi.locator('[data-geste="contresigner"]').count()) === 0 && /Contresigné par Sandrine Robert/.test(signe), 'contresigné sur le téléphone : l’ordinateur n’a plus rien à contresigner, et son PDF porte les deux signatures');

  // Une demande, partie du téléphone et relancée à l'ordinateur.
  const ATTESTATION = 'Attestation de responsabilité civile';
  await tel.click('[data-geste="retour"]');
  await demander(tel, ATTESTATION);
  await ordi.click('[data-geste="retour"]');
  await laColonne(ordi, ATTESTATION).waitFor();
  const { id } = (await classeDe('ordi')).demandesSuivies[0];
  await aSandrine({ t: 'reponse', reponse: yanis.repondre(code, id, 'Mon assurance me l’envoie.', undefined, horloge()), quand: horloge() });
  await laColonne(ordi, ATTESTATION).getByText('1 sur 3').waitFor();
  await laColonne(ordi, ATTESTATION).click();
  await ordi.locator('[data-geste="relancer"]', { hasText: 'Relancer les 2' }).click();
  await tel.locator('[data-geste="demande"]', { hasText: ATTESTATION }).click();
  await tel.getByText(/^Relance le mar\. 17 nov\., 14\sh\s\d\d/).waitFor();
  verifier((await tel.locator('[data-geste="relancer"]').count()) === 0 && (await texteDe(tel)).includes('Mon assurance me l’envoie.'), 'relancée à l’ordinateur : le téléphone, d’où elle est partie, ne propose plus de la relancer');

  // Un support, déposé à l'ordinateur et retiré du téléphone.
  await ordi.click('[data-geste="retour"]');
  await ordi.click('[data-onglet="documentation"]');
  await deposer(ordi, 'Le livret d’accueil', { fichier: 'livret.docx', sorte: DOCX, octets: Buffer.from('le livret') });
  await jusqua(async () => (await classeDe('tel')).supports?.[0]?.arrive, 'le livret, sur le téléphone');
  const { fichier: leLivret } = (await classeDe('tel')).supports[0];
  // À chaque ouverture, l'app renvoie ce qui n'était pas parti en entier.
  await tel.reload();
  await aSaClasse(tel, 'documentation');
  await leSupportDepose(tel, 'Le livret d’accueil').click();
  await tel.waitForTimeout(1500);
  verifier(envoisDe(leReglement) === 1 && envoisDe(leLivret) === 1, `ce que l’ordinateur a envoyé, le téléphone ne le renvoie pas en se rouvrant (${envoisDe(leReglement)}, ${envoisDe(leLivret)})`);
  await tel.click('[data-geste="retirerLeSupport"]');
  await tel.getByText(/sera retiré dans/).waitFor();
  await tel.waitForTimeout(1500);
  const pendant = await leSupportDepose(ordi, 'Le livret d’accueil').innerText();
  await avancer(31_000);
  await leSupportDepose(ordi, 'Le livret d’accueil').waitFor({ state: 'detached' });
  verifier(!/retiré/.test(pendant), `un support retiré du téléphone disparaît à l’ordinateur, une fois les trente secondes passées (${net(pendant)})`);

  // Une annonce et son fichier, publiés du téléphone. L'ordinateur la modifie.
  for (const page of [tel, ordi]) await page.click('[data-onglet="fil"]');
  await tel.fill('#annonce', 'Lundi, le cours a lieu en salle B12.');
  await choisirUnFichier(tel, '[data-geste="joindre"]', 'plan.pdf', reglement);
  await tel.click('[data-geste="publier"]:not(.attend)');
  await tel.locator('[data-geste="annulerAnnonce"]').waitFor();
  await avancer(31_000);
  await ordi.locator('article.note', { hasText: 'salle B12' }).getByText(/PDF · \d/).waitFor();
  await ordi.locator('article.note', { hasText: 'salle B12' }).locator('[data-geste="modifier"]').click();
  await ordi.fill('#annonce', 'Lundi, le cours a lieu en salle C04.');
  await ordi.click('[data-geste="publier"]:not(.attend)');
  await ordi.locator('[data-geste="annulerAnnonce"]').waitFor();
  await avancer(31_000);
  await tel.locator('article.note', { hasText: 'salle C04' }).waitFor();
  await tel.waitForTimeout(1000);
  const lePlan = coeur.lire_annonce(sio2.fil, (await classeDe('tel')).annoncesDeLaClasse[0], RESPONSABLES).joint;
  verifier((await tel.locator('article.note').count()) === 1 && envoisDe(lePlan) === 1, `une annonce publiée du téléphone se modifie à l’ordinateur, sans que son fichier reparte (${envoisDe(lePlan)})`);

  // Le partage avec l'entreprise, arrêté du téléphone.
  await auxTuteurs(tel);
  await tel.click('[data-geste="arreter"]');
  await avancer(31_000);
  await jusqua(async () => (await classeDe('ordi')).tuteurs.every((t) => !t.secret), 'le partage arrêté, à l’ordinateur');
  await auxTuteurs(ordi);
  verifier((await ordi.locator('#mail').count()) === 1 && !(await texteDe(ordi)).includes('voit ses présences depuis'), 'le partage arrêté du téléphone l’est à l’ordinateur');

  await saventPareil('tel', 'ordi');
  await auBureau(tel);
  await auBureau(ordi);
  await tel.locator('.reponse').waitFor();
  const gestes = await Promise.all([tel, ordi].map(async (page) => (await textes(page.locator('.manques .btn, .rangee.a-completer .btn'))).join()));
  verifier(gestes[0] === 'Lui écrire' && gestes[1] === gestes[0], `au bout du compte, les deux appareils savent la même chose de la classe, et « À compléter » propose le même geste (${gestes.join(' ; ')})`);
} catch (e) {
  console.error(e);
  await capturerLEchec();
  verifier(false, `le scénario s’arrête : ${String(e).split('\n')[0]}`);
} finally {
  await navigateur.close();
  serveur.close();
  await relais.fermer();
}
conclure();
