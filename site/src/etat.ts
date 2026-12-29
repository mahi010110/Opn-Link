// Ce que l'appareil garde. Les clés de stockage commencent par opl_proto_ : elles disparaîtront
// avec le prototype, et le contrat écrira les vraies.

import type { Appareil, Coeur, Phrase } from './coeur';
import type { Creneau } from './creneaux';
import type { FeuilleGardee } from './feuilles';
import type { MessageGarde } from './messages';
import type { Questionnaire } from './recherche';
import type { Rendu } from './rendus';

export interface Moi {
  prenom: string;
  nom: string;
}

/// L'apprenant : une présence qu'il a signée, et sa réception.
export interface PresenceGardee extends Creneau {
  seance: string;
  presence: string;
  signee: number;
  recu?: { quand: number; par: string };
  /// En deux groupes, les appels qui l'ont refusée, tant qu'un autre peut encore la compter.
  refus?: { de: string; raison: string }[];
}

/// L'annonce de l'appel d'une séance par un responsable, déjà vérifiée. La plus récente de chacun compte.
export interface AnnonceGardee extends Creneau {
  seance: string;
  etat: string;
  quand: number;
  par: string;
}

/// Ce qu'une correction dit d'une personne : si elle était là, et ses heures quand ce ne sont pas
/// celles du cours.
export interface Correction {
  present: boolean;
  arrivee?: number;
  depart?: number;
  motif?: string;
}

/// Le formateur : la correction d'une feuille qu'il a signée, qui s'écrit au bout du délai pour annuler.
export interface CorrectionEnAttente extends Creneau, Correction {
  cle: string;
  part: number;
}

/// L'apprenant : ce qu'un formateur a corrigé de lui. La dernière correction d'une demi-journée compte.
export interface CorrectionRecue extends Creneau, Correction {
  par: string;
  quand: number;
}

/// Une absence justifiée, déjà vérifiée : chez l'apprenant, les siennes ; chez les responsables,
/// celles des apprenants de la classe. La dernière justification d'une absence compte.
export interface JustificationGardee extends Creneau {
  cle: string;
  seance: string;
  /// `maladie`, `transport`, `entreprise` ou `autre`.
  motif: string;
  quand: number;
  /// Le texte du fichier joint, qui porte sa clé. Le fichier est à part (fichiers.ts).
  justificatif?: string;
  /// L'apprenant : quand le fichier est parti en entier, 0 si le téléphone ne l'a plus, et si un
  /// responsable l'a reçu.
  parti?: number;
  recu?: boolean;
  /// Le responsable : le fichier est sur cet appareil.
  arrive?: boolean;
}

/// Un document envoyé par un responsable, déjà vérifié : ce qu'il dit, et ce qui lui est arrivé
/// depuis sur cet appareil.
export interface DocumentGarde {
  id: string;
  /// Les documents envoyés ensemble portent le même : un seul dessin les signe.
  envoi: string;
  /// La clé du responsable qui l'a envoyé.
  par: string;
  quand: number;
  arrivee: number;
  aSigner: boolean;
  /// Réservé au centre : lui seul reçoit la signature.
  pourLeCentre?: boolean;
  /// Le dernier jour pour le signer.
  avant?: string;
  titre: string;
  /// Le texte du fichier, qui porte sa clé. Le fichier est à part (fichiers.ts).
  fichier: string;
  /// Le texte signé, et celui de son retrait.
  texte: string;
  retrait?: string;
  /// Le fichier est sur cet appareil.
  arrive?: boolean;

  /// L'apprenant : il l'a lu jusqu'au bout. Cela ne sort pas de ses appareils (règle 3).
  lu?: boolean;
  signature?: SignatureGardee;
  /// Un responsable lui a redemandé de le signer.
  relance?: Relance;

  /// Rien s'il est envoyé à toute la classe. Sinon, chez les responsables, les clés de ceux qu'on a
  /// choisis.
  pour?: string[];
  /// Les responsables : ceux qui l'ont signé, par leur clé. Les textes signés sont à part (documents-envoyes.ts).
  signatures?: Record<string, SignatureRecue>;
  relances?: RelanceDUnEnvoi[];
  /// Quand son fichier a été redonné aux relais, qui l'effacent au bout de trente jours.
  publie?: number;
  /// Quand son retrait s'est redit à ceux à qui il est envoyé, si ce n'est pas toute la classe.
  redit?: number;
}

/// Une demande d'un responsable, déjà vérifiée : ce qu'elle dit, et ce qui lui est arrivé depuis sur
/// cet appareil.
export interface DemandeGardee {
  id: string;
  /// La clé du responsable qui l'a faite.
  par: string;
  quand: number;
  arrivee: number;
  /// Le dernier jour pour y répondre.
  avant?: string;
  titre: string;
  /// Ce que le titre ne dit pas.
  precision?: string;
  /// Le texte signé, et celui de son retrait.
  texte: string;
  retrait?: string;

  /// L'apprenant : ce qu'il a répondu. Un responsable l'a relancé, ou lui redemande une réponse.
  reponse?: ReponseGardee;
  relance?: Relance;
  redemande?: Redemande;

  /// Rien si elle est faite à toute la classe. Sinon, chez les responsables, les clés de ceux qu'on a
  /// choisis.
  pour?: string[];
  /// Les responsables : la réponse la plus récente de chacun, par sa clé.
  reponses?: Record<string, ReponseRecue>;
  relances?: RelanceDUnEnvoi[];
  redemandes?: Redemande[];
  /// Quand son retrait s'est redit, comme pour un document.
  redit?: number;
}

/// Un support de la documentation, déjà vérifié : un fichier, ou le lien d'un fichier rangé ailleurs.
export interface SupportGarde {
  id: string;
  /// La clé du responsable qui l'a déposé.
  par: string;
  quand: number;
  arrivee: number;
  titre: string;
  /// Le texte du fichier, qui porte sa clé. Le fichier est à part (fichiers.ts).
  fichier?: string;
  lien?: string;
  /// Le texte signé, et celui de son retrait.
  texte: string;
  retrait?: string;
  /// Le fichier est sur cet appareil.
  arrive?: boolean;

  /// Les responsables : rien s'il est à toute la classe, vide s'il leur est réservé.
  pour?: string[];
  /// Quand son fichier a été redonné aux relais, qui l'effacent au bout de trente jours.
  publie?: number;
}

export interface Relance {
  par: string;
  quand: number;
}

/// Un document ou une demande qu'on redemande : à tous ceux qui manquent, ou à un seul.
export interface RelanceDUnEnvoi extends Relance {
  /// La clé de l'apprenant, quand elle n'est allée qu'à lui.
  a?: string;
}

/// Un responsable redemande une réponse : celle de cette heure-là ne va pas, et il dit pourquoi.
export interface Redemande extends Relance {
  /// La clé de l'apprenant.
  cle: string;
  reponse: number;
  mot: string;
  arrivee: number;
}

/// L'apprenant : sa réponse à une demande. Sans mot ni fichier, « C'est fait ».
export interface ReponseGardee {
  texte: string;
  quand: number;
  mot?: string;
  /// Le texte du fichier, qui porte sa clé. Le fichier est à part (fichiers.ts).
  fichier?: string;
  /// Quand les relais ont eu son fichier en entier.
  publie?: number;
  /// Quand elle est partie à chaque responsable, puis quand il l'a reçue.
  parties: Record<string, number>;
  recues?: Record<string, number>;
}

/// Le responsable : la réponse d'un apprenant.
export interface ReponseRecue extends Rendu {
  mot?: string;
}

/// Où un apprenant en est de sa recherche, pour une période du questionnaire de suivi.
export interface PointGarde {
  /// Le lundi où elle commence.
  periode: string;
  quand: number;
  /// `avance`, `bloque` ou `trouve`.
  avancee: string;
  /// Les questions telles qu'elles étaient posées, et ses réponses, dans le même ordre.
  questions: string[];
  reponses: string[];
  /// Le texte de la preuve jointe, qui porte sa clé. Le fichier est à part (fichiers.ts).
  fichier?: string;
}

/// L'apprenant : le sien, avec les mêmes dates qu'une réponse à une demande.
export interface PointSigne extends PointGarde {
  texte: string;
  publie?: number;
  parties: Record<string, number>;
  recues?: Record<string, number>;
}

/// Le responsable : celui d'un apprenant.
export type PointRecu = PointGarde & Rendu;

/// L'apprenant : sa signature d'un document, et ce que les responsables lui ont rendu.
export interface SignatureGardee {
  texte: string;
  quand: number;
  /// Quand elle est partie à chaque responsable, puis quand il l'a reçue.
  parties: Record<string, number>;
  recues?: Record<string, number>;
  /// Le premier reçu, et le contreseing.
  recu?: string;
  contreseing?: string;
}

/// Le responsable : la signature d'un apprenant. `rendu` date le dernier reçu que cet appareil lui a
/// rendu.
export interface SignatureRecue {
  quand: number;
  rendu: number;
  contresignee?: Relance;
}

/// L'identité d'un apprenant, vérifiée face à face par un responsable. Elle vaut pour le nom qu'elle porte.
export interface IdentiteGardee {
  cle: string;
  prenom: string;
  nom: string;
  par: string;
  quand: number;
  /// Le texte signé.
  texte: string;
}

/// Chez les responsables, celui qui suit un apprenant dans son entreprise : son adresse, et la clé du
/// lien qu'il a reçu. Un partage arrêté n'a plus ni l'une ni l'autre.
export interface TuteurGarde {
  /// La clé de l'apprenant.
  cle: string;
  quand: number;
  secret?: string;
  mail?: string;
}

/// Le mail qui prévient l'entreprise d'une absence : qui l'a préparé, et quand.
export interface MailPrepare extends Creneau {
  cle: string;
  par: string;
  quand: number;
}

/// Ce qu'un responsable a fait d'une feuille ou d'une absence qui manque : il a redemandé la feuille à celui
/// qui tient l'appel, il ne l'attend plus, ou il a écrit à l'apprenant. Annulée, elle ne vaut plus.
export interface Suite extends Creneau {
  quoi: 'relance' | 'sans-feuille' | 'message';
  /// La clé de celui qui tient l'appel, ou celle de l'apprenant.
  cle: string;
  par: string;
  quand: number;
  annulee?: boolean;
}

/// Le formateur : l'appel qu'il tient, son journal et son secret, et la fin des présences qui ont
/// déjà leur réponse.
export interface AppelGarde {
  journal: string;
  secret?: string;
  repondues?: string[];
  /// S'il a plusieurs appareils (appel-en-cours.ts) : un autre tient l'appel, les lignes que les autres ne savent pas
  /// encore, et celles qu'un appareil a notées sans que la feuille close les ait.
  suivi?: true;
  aDire?: string[];
  tropTard?: string[];
}

/// Ce qui manque à l'appareil d'un responsable, et qu'il redemande aux autres (restitution.ts).
export interface ARetrouver {
  /// Quand il l'a vu, et quand il l'a demandé pour la dernière fois.
  vu: number;
  quand?: number;
  /// Les clés de ceux à qui il le demande.
  a: string[];
  /// Par la clé de celui qui a répondu : à la demande de quelle heure, depuis quand il a tout reçu lui-même, et
  /// les paquets qui ne sont pas encore rangés ici.
  reponses: Record<string, { pour: number; depuis?: number; attendus: string[] }>;
}
/// Ce qu'un autre responsable redemande à cet appareil.
export interface ARendre {
  /// L'heure de sa demande, depuis quand il lui en manque, et l'empreinte de chaque paquet qu'il a déjà.
  quand: number;
  depuis: number;
  ai: Record<string, string>;
  /// Les paquets à lui rendre, une fois qu'on a commencé, et combien sont partis. Aucun : un autre s'en charge.
  paquets?: string[];
  partis?: number;
}

/// Un appareil suit vingt classes au plus (docs/questions-ouvertes.md, « Le nombre de classes »).
export const CLASSES_AU_PLUS = 20;

export interface ClasseGardee {
  code: string;
  /// Les secrets tirés du code, gardés par le cœur (opn-link·secrets·v1) : les tirer prend 140 ms.
  secrets?: string;
  /// « chef » ou « adjoint » chez un responsable : la porte et ses passations disent qui est chef.
  role: 'chef' | 'adjoint' | 'apprenant';
  porte: string;
  fil?: string;
  /// L'apprenant : son acceptation, une fois admis, ou sa demande, tant qu'il attend.
  acceptation?: string;
  demande?: string;
  /// Le chef : les acceptations, les demandes en attente, et les clés de ceux qu'il a laissés dehors.
  membres?: string[];
  demandes?: string[];
  dehors?: string[];
  /// Chez les responsables : le jour où cet appareil a été ouvert pour la dernière fois.
  portePubliee?: number;
  /// Chez les responsables, quand tout ce que sait cet appareil a été écrit aux autres, par lui ou
  /// par l'un d'eux. Rien, si une lettre reçue lui a appris quelque chose que personne n'a écrit à tous.
  partageLe?: number;
  /// Le chef : les demi-journées où l'appel a été clos, huit semaines au plus, et le prochain cours
  /// annoncé à la classe.
  cours?: string[];
  /// Chez l'apprenant, le dernier prochain cours reçu, et qui l'a signé.
  prochain?: { date: string; demi: string; quand: number; par?: string };
  /// Le prochain cours qui attend la fin du délai pour annuler, avant de partir à la classe.
  prochainEnAttente?: { date: string; demi: string; part: number };
  /// Les passations du chef, qui voyagent avec la porte.
  passations?: string[];
  /// Le chef : les invitations d'adjoint qu'il a données, sept jours au plus, et ceux qui y ont
  /// répondu en demandant à être adjoint.
  invitations?: { jeton: string; role: string; quand: number }[];
  candidats?: { demande: string; role: string; jeton: string }[];
  /// Le chef qui passe la main : à qui, et quand la passation part, après le délai pour annuler.
  passationEnAttente?: { vers: string; part: number };
  /// Le chef qui change les horaires : les nouveaux, et quand la porte qui les porte part.
  horairesEnAttente?: { matin: string; apresMidi: string; part: number };
  /// L'apprenant : son dernier nom corrigé, signé. Chez chacun, le nom corrigé qui attend la fin
  /// du délai pour annuler.
  nom?: string;
  nomEnAttente?: { prenom: string; nom: string; part: number };
  /// Les noms corrigés, le plus récent de chacun : ceux des responsables chez tout le monde, et
  /// ceux des membres chez les responsables.
  noms?: string[];
  /// L'apprenant : ses présences, les annonces de l'appel et ce qu'un formateur a corrigé, huit semaines.
  presences?: PresenceGardee[];
  /// Chez un responsable, celles des appels que d'autres tiennent : le jour même, et tant que la feuille
  /// n'est pas là, huit semaines au plus.
  annoncesAppel?: AnnonceGardee[];
  corrections?: CorrectionRecue[];
  /// Chez chacun, les annonces à la classe, signées : la dernière version de chacune, jusqu'à son
  /// retrait, et son retrait jusqu'à la fermeture de la classe.
  annoncesDeLaClasse?: string[];
  /// Le responsable : l'annonce qui part dans trente secondes, une nouvelle version ou un retrait,
  /// le temps d'annuler. Sans texte, c'est un retrait ; sans création, une annonce neuve.
  annonceEnAttente?: { id: string; auteur: string; creee?: number; texte?: string; joint?: string; part: number };
  /// Le responsable : les fichiers que cet appareil n'a pas fini de donner aux relais, et quand arrive ce qui les porte.
  aConfier?: { fichier: string; arrivee: number }[];
  /// Chez chacun, les messages privés écrits et reçus, déjà vérifiés, jusqu'à la fermeture de la classe.
  messages?: MessageGarde[];
  /// Chez les responsables, ce que disent les feuilles closes de la classe, huit semaines, et celles qui
  /// attendent le registre public : un dépôt à faire, ou la suite d'une preuve.
  feuilles?: FeuilleGardee[];
  auRegistre?: { feuille: string; quand: number }[];
  /// Cet appareil seulement : les feuilles qu'il n'a pas exportées dans leur dernière version (la
  /// demi-journée, puis la clé du formateur), et quand il en a exporté pour la dernière fois.
  exports?: { reste: string[]; quand?: number };
  /// Chez les responsables, ce qu'ils ont fait de ce qui manque, huit semaines.
  suites?: Suite[];
  /// Chez un adjoint, l'heure de la première porte où il est : les feuilles d'avant ne lui sont pas venues.
  venuLe?: number;
  /// Le formateur : ce qu'il corrige sur ses feuilles closes, le temps d'annuler.
  correctionsEnAttente?: CorrectionEnAttente[];
  /// Les absences justifiées : huit semaines chez l'apprenant, jusqu'à la fermeture de la classe
  /// chez les responsables.
  justifications?: JustificationGardee[];
  /// Les documents reçus ou envoyés, et ceux qui ont été retirés, jusqu'à la fermeture de la classe.
  documents?: DocumentGarde[];
  /// Les demandes reçues ou faites, et celles qui ont été retirées, jusqu'à la fermeture de la classe.
  /// `demandes`, plus haut, sont celles d'entrer dans la classe.
  demandesSuivies?: DemandeGardee[];
  /// La documentation de la classe, et ce qui en a été retiré, jusqu'à la fermeture de la classe.
  supports?: SupportGarde[];
  /// L'apprenant : ce qu'il a dit de sa recherche, un point par période, et la dernière relance.
  maRecherche?: { points: PointSigne[]; relance?: Relance };
  /// Les responsables : les points de chacun, et sa dernière relance.
  recherches?: { points: Record<string, PointRecu[]>; relances: Record<string, Relance> };
  /// Le chef : le réglage du questionnaire éteint, tel quel, pour le rallumer sans le refaire, et le
  /// questionnaire qui part dans trente secondes, le temps d'annuler.
  questionnaireEteint?: string;
  questionnaireEnAttente?: Questionnaire & { part: number };
  /// Le responsable : ce qui part dans trente secondes, le temps d'annuler. Des documents, une
  /// demande, un support, et ce qu'il retire.
  envoiEnAttente?: EnvoiEnAttente;
  demandeEnAttente?: DemandeEnAttente;
  supportEnAttente?: SupportEnAttente;
  retraitsEnAttente?: { id: string; part: number }[];
  /// Les identités vérifiées, la plus récente de chacun, jusqu'à la fermeture de la classe : chez
  /// l'apprenant, la sienne. Chez un responsable, celles qui partent dans trente secondes.
  identites?: IdentiteGardee[];
  identitesEnAttente?: (IdentiteGardee & { part: number })[];
  /// Chez les responsables, les tuteurs des apprenants, et le mail du centre, où ils écrivent.
  tuteurs?: TuteurGarde[];
  mailDuCentre?: { mail: string; quand: number };
  /// Les mails préparés pour prévenir une entreprise, huit semaines.
  mailsPrepares?: MailPrepare[];
  /// Cet appareil seulement, par la clé de l'apprenant et la date de son dernier mot : quand redire
  /// à son tuteur ce que disent les feuilles, ou aux responsables que le partage est arrêté.
  tuteursADire?: Record<string, number>;
  /// Les partages qui s'arrêtent dans trente secondes, et la date de l'invitation que ça vise.
  arretsEnAttente?: { cle: string; quand: number; part: number }[];
  /// L'apprenant : si un tuteur voit ses présences.
  tuteur?: { suit: boolean; quand: number };
  /// Chez un responsable, dans la liste de localStorage : le reste de la classe est dans la base.
  enBase?: true;
  /// Le responsable : quand le navigateur a effacé la base, ou quand la classe est revenue de sa copie. Il ne reste
  /// que ce que disait la liste, ou la copie.
  effacee?: number;
  /// Quand cet appareil a eu tout ce que gardaient les relais, pour la dernière fois. Eux n'ont plus une lettre au
  /// bout de trente jours.
  toutLu?: number;
  /// Ce qui lui manque et qu'il redemande aux autres, et ce que les autres lui redemandent, par leur clé.
  aRetrouver?: ARetrouver;
  aRendre?: Record<string, ARendre>;
  /// Quand il a perdu des feuilles que personne n'a pu lui rendre.
  perdues?: number;
  /// Les responsables : quand quelqu'un a repris sa place sur un autre appareil, par sa clé.
  reprises?: Record<string, number>;
}

/// La place d'une personne : un seul appareil la tient, et la plus récente l'emporte.
export interface Place {
  id: string;
  depuis: number;
}

/// Ce que l'appareil sait de la phrase de secours, de la copie qu'elle rouvre (copie.ts), et de sa place.
export interface Secours {
  /// Quand les douze mots se sont montrés ici, ou y ont été tapés : depuis, un autre appareil peut prendre
  /// la place.
  vue?: number;
  /// « C'est noté » : la phrase n'est plus due, et la copie part. Puis, quand la copie a été arrêtée.
  notee?: number;
  arretee?: number;
  /// Les morceaux que les relais ont encore d'une copie arrêtée.
  aVider?: string[];
  place?: Place;
  /// Ce que les relais ont de chaque morceau de la copie : son empreinte, et quand il est parti, en secondes.
  morceaux?: Record<string, { empreinte: string; quand: number }>;
  /// Quand la place a été reprise ici, et les codes des classes dont les autres responsables ne le savent pas encore.
  reprise?: { quand: number; classes: string[] };
  /// Une place reprise, que les responsables ne savent pas encore. Sans copie, la personne redemande à entrer
  /// dans ses classes, avec sa clé d'avant.
  aDire?: true;
  sansCopie?: true;
  /// Quand un autre appareil a pris la place, et quand celui-ci s'efface, le temps d'annuler.
  remplacee?: number;
  efface?: number;
}

export type Sorte = 'telephone' | 'tablette' | 'ordinateur';
/// Un autre appareil de la même personne : ce qu'il a dit de lui en se reliant, et quand.
export interface AutreAppareil {
  id: string;
  sorte: Sorte;
  navigateur: string;
  depuis: number;
  /// Quand il sera retiré, le temps d'annuler.
  retire?: number;
}

/// Les appareils d'une personne : tous ont ses clés, un seul tient sa place. Celui qui la tient connaît les
/// autres, et un appareil relié ne connaît que lui.
export interface MesAppareils {
  moi: string;
  /// Quand cet appareil a été relié à celui qui tient la place, et quand il s'efface, le temps d'annuler.
  relie?: number;
  efface?: number;
  /// L'appareil relié : une classe, au moins, est celle d'un responsable, il lui faut le cœur entier. Et ses
  /// classes sont arrivées.
  responsable?: boolean;
  servi?: boolean;
  /// La place vient d'être reprise ici, et les appareils reliés ne le savent pas encore.
  aDire?: boolean;
  autres: AutreAppareil[];
}
export const mesAppareils = (): MesAppareils | undefined => lire('appareils');
export function noterMesAppareils(neuf: MesAppareils): void {
  ecrire('appareils', neuf);
  dispatchEvent(new Event('garde'));
}
/// Cet appareil ne tient pas la place : il ne signe pas de présence, et n'a pas la phrase de secours.
export const estRelie = (): boolean => !!mesAppareils()?.relie;
export const plusieursAppareils = (): boolean => !!mesAppareils()?.autres.length;

/// Un appareil qui se relie : ce que l'autre lui a donné, le temps d'annuler.
export interface Liaison {
  part: number;
  cles: string;
  nom?: Moi;
  /// Le nom de la personne, à montrer avant que ses classes arrivent.
  qui?: string;
  appareils: MesAppareils;
}

/// Une place qu'on reprend avec la phrase de secours : ce qui revient, le temps d'annuler. Jusque-là,
/// l'appareil garde tout ce qu'il avait.
export interface Reprise {
  part: number;
  phrase: string;
  cles: string;
  nom?: Moi;
  classes: ClasseGardee[];
  place: Place;
  morceaux: NonNullable<Secours['morceaux']>;
  /// Ceux que la personne a reliés à l'appareil d'avant.
  appareils?: MesAppareils;
  /// Cet appareil a déjà les clés de la personne : ce qu'il garde reste, et la copie le complète.
  chezLui?: true;
}

/// Un envoi préparé : ses documents, à qui, et le dernier jour pour les signer.
export interface EnvoiEnAttente {
  documents: { id: string; titre: string; fichier: string }[];
  aSigner: boolean;
  pourLeCentre?: boolean;
  pour?: string[];
  avant?: string;
  part: number;
}

/// Une demande préparée. Sans `pour`, elle part à toute la classe.
export interface DemandeEnAttente {
  titre: string;
  precision?: string;
  pour?: string[];
  avant?: string;
  part: number;
}

/// Un support préparé : un fichier ou un lien. Réservé, seuls les responsables le reçoivent.
export interface SupportEnAttente {
  titre: string;
  fichier?: string;
  lien?: string;
  reserve?: boolean;
  part: number;
}

export const estResponsable = (c: ClasseGardee): boolean => c.role === 'chef' || c.role === 'adjoint';

export const appareil = new URLSearchParams(location.search).get('appareil') ?? 'moi';
export const prefixe = `opl_proto_${appareil}_`;
const cle = (nom: string) => prefixe + nom;

// Ce que le navigateur n'a pas voulu garder : l'appareil marche avec, le temps de la page, et
// réessaie à chaque écriture.
const enMemoire = new Map<string, string>();
/// Pourquoi ce que l'app écrit ne se garde pas : `plein` quand il n'y a plus de place, `ferme` quand
/// le navigateur ne garde rien, `panne` quand c'est la base qui n'écrit plus.
export type Perte = 'plein' | 'ferme' | 'panne';
const refus = new Map<string, Perte>();
/// L'endroit où l'app écrit a refusé, ou de nouveau accepté.
export function noterUnRefus(ou: string, pourquoi?: Perte): void {
  if (pourquoi) refus.set(ou, pourquoi);
  else refus.delete(ou);
}
/// Rien si tout se garde.
export const neSeGardePas = (): Perte | undefined => refus.get('localStorage') ?? refus.values().next().value;

function garde(nom: string): string | null {
  try {
    return localStorage.getItem(cle(nom));
  } catch {
    return null;
  }
}

/// Un texte gardé que l'app ne relit pas lève une erreur : le prendre pour une absence ferait écrire
/// par-dessus.
export function lire<T>(nom: string): T | undefined {
  const texte = enMemoire.get(nom) ?? garde(nom);
  return texte ? (JSON.parse(texte) as T) : undefined;
}

export function ecrire(nom: string, valeur: unknown): void {
  enMemoire.set(nom, valeur === undefined || valeur === null ? '' : JSON.stringify(valeur));
  let perte: Perte | undefined;
  for (const [n, texte] of enMemoire) {
    try {
      if (texte) localStorage.setItem(cle(n), texte);
      else localStorage.removeItem(cle(n));
      enMemoire.delete(n);
    } catch (e) {
      perte = (e as DOMException).name === 'QuotaExceededError' ? 'plein' : 'ferme';
    }
  }
  noterUnRefus('localStorage', perte);
}

/// Les clés de cet appareil. La première fois, elles sortent de la phrase de secours : elle suffit à les
/// retrouver.
export function clesDeLAppareil(coeur: Coeur): Appareil {
  const gardees = lire<string>('cles');
  if (gardees) return coeur.Appareil.relire(gardees);
  const neuves = laPhrase(coeur).appareil();
  ecrire('cles', neuves.secrets());
  return neuves;
}

/// La phrase de secours de cet appareil. Un appareil d'avant elle a déjà ses clés, et la tire quand on
/// l'ouvre : la copie porte ses clés.
export function laPhrase(coeur: Coeur): Phrase {
  const gardee = lire<string>('phrase');
  if (gardee) return coeur.Phrase.relire(gardee);
  const neuve = new coeur.Phrase();
  ecrire('phrase', neuve.texte());
  return neuve;
}

export const secours = (): Secours => lire<Secours>('secours') ?? {};
export const noterLeSecours = (neuf: Partial<Secours>): void => ecrire('secours', { ...secours(), ...neuf });

/// Où vont les classes d'un responsable, trop grosses pour localStorage (base-des-classes.ts). La liste de
/// localStorage n'en a plus qu'une copie, avec de quoi en rester responsable.
export interface BaseDesClasses {
  lire(code: string): ClasseGardee | undefined;
  garder(classe: ClasseGardee): void;
  oublier(code: string): void;
}
let base: BaseDesClasses | undefined;
export const brancherLaBase = (b: BaseDesClasses): void => {
  base = b;
};

const liste = (): ClasseGardee[] => lire<ClasseGardee[]>('classes') ?? [];
export const classes = (): ClasseGardee[] => liste().map((c) => base?.lire(c.code) ?? c);

/// Ce téléphone suit une classe autrement qu'en apprenant : il lui faut les écrans des responsables.
export const pourUnResponsable = (): boolean => classes().some((c) => c.role !== 'apprenant');

/// Met une classe à sa place dans la liste de localStorage, ou à la fin si elle est neuve.
export function inscrire(classe: ClasseGardee): void {
  const toutes = liste();
  const ici = toutes.findIndex((c) => c.code === classe.code);
  if (ici < 0) toutes.push(classe);
  else toutes[ici] = classe;
  ecrire('classes', toutes);
}
export function garderClasse(classe: ClasseGardee): void {
  if (base && estResponsable(classe)) base.garder(classe);
  else inscrire(classe);
  dispatchEvent(new Event('garde'));
}

/// Oublie une classe, et ce qui partait avec elle : son appel, et la dernière classe montrée.
export function oublierClasse(code: string): void {
  ecrire('classes', liste().filter((c) => c.code !== code));
  base?.oublier(code);
  if (appelGarde(code)) garderAppel(code, undefined);
  if (lire<string>('derniere-classe') === code) ecrire('derniere-classe', null);
  dispatchEvent(new Event('garde'));
}

// Les relais par défaut, mesurés le 15 novembre 2026 (docs/architecture.md). Les tests donnent les leurs.
const RELAIS_PAR_DEFAUT = {
  principaux: ['wss://nostr.sathoarder.com', 'wss://nos.lol'],
  secours: ['wss://nostr-relay.corb.net', 'wss://nostr-01.yakihonne.com'],
};
/// Ce qui attend de partir, gardé d'une ouverture à l'autre.
export const envois = { lire: () => lire<string[]>('envois') ?? [], ecrire: (e: string[]) => ecrire('envois', e) };
export const listeDesRelais = (): { principaux: string[]; secours: string[] } => lire('relais') ?? RELAIS_PAR_DEFAUT;

/// Le thème choisi dans « Moi », ou rien pour suivre le téléphone.
export type Theme = 'clair' | 'sombre' | undefined;
const sombre = matchMedia('(prefers-color-scheme: dark)');
export function appliquerLeTheme(): void {
  const choix = lire<Theme>('theme');
  const fonce = choix === 'sombre' || (choix !== 'clair' && sombre.matches);
  document.documentElement.dataset.theme = fonce ? 'dark' : 'light';
}
sombre.addEventListener('change', appliquerLeTheme);

/// L'appel que tient ce téléphone dans une classe.
export const appelGarde = (code: string): AppelGarde | undefined => lire<Record<string, AppelGarde>>('appels')?.[code];
export function garderAppel(code: string, appel: AppelGarde | undefined): void {
  const appels = { ...lire<Record<string, AppelGarde>>('appels') };
  if (appel) appels[code] = appel;
  else delete appels[code];
  ecrire('appels', appels);
}

/// Avant le 24 novembre 2026, le téléphone ne suivait qu'une classe : l'appel du formateur, et les
/// présences, les annonces et le prochain cours de l'apprenant, étaient gardés à part. Ils
/// rejoignent leur classe, sans rien perdre. L'écran de la salle était une page à part jusqu'au 29 décembre
/// 2026 : ce qu'elle gardait des classes s'efface.
export function rangerParClasse(): void {
  const gardees = liste();
  const appel = lire<AppelGarde>('appel');
  const responsable = gardees.find(estResponsable);
  if (appel && responsable && !appelGarde(responsable.code)) garderAppel(responsable.code, appel);
  const apprenant = gardees.find((c) => c.role === 'apprenant');
  const anciennes = { presences: lire<PresenceGardee[]>('presences'), annoncesAppel: lire<AnnonceGardee[]>('annonces-appel'), prochain: lire<ClasseGardee['prochain']>('prochain') };
  if (apprenant && Object.values(anciennes).some(Boolean)) garderClasse({ ...anciennes, ...apprenant });
  for (const ancienne of ['appel', 'presence', 'presences', 'annonces-appel', 'prochain', 'classe-de-la-salle', 'classes-de-la-salle']) ecrire(ancienne, null);
}
