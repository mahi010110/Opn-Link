import base64, glob, hashlib, hmac, io, os, time
from cryptography.hazmat.primitives.asymmetric import ec, utils
from cryptography.hazmat.primitives.hashes import SHA256

DIX_SECONDES = 10_000


def octets(texte):
    return base64.urlsafe_b64decode(texte + "=" * (-len(texte) % 4))


def b64(donnees):
    return base64.urlsafe_b64encode(donnees).decode().rstrip("=")


def verifier(cle, signature, signe):
    r, s = octets(signature)[:32], octets(signature)[32:]
    publique = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), octets(cle))
    ecrite = utils.encode_dss_signature(int.from_bytes(r, "big"), int.from_bytes(s, "big"))
    publique.verify(ecrite, signe, ec.ECDSA(SHA256()))


def longue(cle):
    """La clé en 65 octets : une présence porte la sienne en 33."""
    from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

    publique = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), octets(cle))
    return b64(publique.public_bytes(Encoding.X962, PublicFormat.UncompressedPoint))


def heure(millisecondes):
    """Une heure, dans le fuseau de cet ordinateur."""
    return time.strftime("%d/%m/%Y à %H h %M min %S s", time.localtime(int(millisecondes) // 1000))


def code(secret, fenetre):
    calcul = hmac.new(secret, b"opn-link\xc2\xb7code\xc2\xb7v1" + fenetre.to_bytes(8, "big"), hashlib.sha256)
    return f"{int.from_bytes(calcul.digest()[:4], 'big') % 1_000_000:06}"


def lire_les_portes():
    """Le nom de chaque responsable, d'après sa clé, et ce qui désigne la classe."""
    responsables = {}
    for nom in sorted(glob.glob("porte-*.txt")):
        signe, signature = open(nom, "rb").read().rstrip(b"\n").rsplit(b"\n", 1)
        champs = signe.decode().split("\n")
        # La version 2 de la porte a une ligne de plus, les réglages, avant ses responsables.
        premier = 8 if champs[0].endswith("v2") else 7
        verifier(champs[premier + 3], signature.decode(), signe)
        responsables |= {champs[i + 3]: f"{champs[i]} {champs[i + 1]}" for i in range(premier, len(champs), 5)}
        print(f"{nom} : {champs[2]}, {champs[3]}. Matin {champs[4]}, après-midi {champs[5]}.")
    return responsables, champs[1]


def lire_les_identites(responsables, classe):
    """Chacune est signée deux fois : par le téléphone de la personne, et par le responsable qui l'a en face."""
    print("\nidentites.txt")
    for texte in open("identites.txt", encoding="utf-8", newline="").read().split("\n\n"):
        signe, signature = texte.rsplit("\n", 1)
        version, sa_classe, prenom, nom, cle, montre, du_telephone, par, quand = signe.split("\n")
        assert (version, sa_classe) == ("opn-link·identite·v1", classe), "ce n'est pas une identité de cette classe"
        assert par in responsables, "une identité que n'a pas vérifiée un responsable"
        verifier(par, signature, signe.encode())
        verifier(cle, du_telephone, f"opn-link·telephone·v1\n{classe}\n{cle}\n{montre}".encode())
        assert abs(int(quand) - int(montre)) <= 120_000, "un téléphone montré à une autre heure"
        print(f"  {prenom} {nom} : identité vérifiée par {responsables[par]} le {heure(quand)}")


def lire_un_journal(nom, responsables):
    """Rejoue l'appel, ligne par ligne. Rend l'empreinte de chaque ligne."""
    entete, *lignes = open(nom, encoding="utf-8", newline="").read().split("\n")
    assert entete in ("opn-link·feuille·v1", "opn-link·feuille·v2"), "ce n'est pas un journal"
    empreintes, signees, presences, corrigees, notes = [], {}, {}, {}, {}
    ouverte = close = None
    secret = next(octets(l.split("\t")[5]) for l in reversed(lignes) if l.split("\t")[2] == "cloture")
    for rang, ligne in enumerate(lignes):
        numero, quand, sorte, *champs = ligne.split("\t")
        assert numero == str(rang), "les lignes ne se suivent pas"
        quand = int(quand)
        chaine = lambda texte: hashlib.sha256(entete.encode() + (empreintes or [bytes(32)])[-1] + texte.encode()).digest()
        if sorte == "ouverture":
            assert rang == 0, "l'appel s'ouvre deux fois"
            ouverte, (_, seance, date, demi, formateur, engagement), inscrits = quand, champs[:6], champs[6:]
            assert formateur in responsables, "l'appel n'est pas tenu par un responsable de la classe"
            assert b64(hashlib.sha256(b"opn-link\xc2\xb7engagement\xc2\xb7v1" + secret).digest()) == engagement, "un autre secret"
            noms = {inscrits[i + 2]: f"{inscrits[i]} {inscrits[i + 1]}" for i in range(0, len(inscrits), 3)}
        elif sorte in ("presence", "ici", "retard", "depart"):
            assert close is None, "une ligne de l'appel arrive après la clôture"
            if sorte == "presence":
                _, sa_seance, son_code, fenetre, son_heure, courte, signature = champs[1].split(".")
                cle = longue(courte)
                signe = f"opn-link·presence·v1\n{sa_seance}\n{cle}\n{son_code}\n{fenetre}\n{son_heure}"
                verifier(cle, signature, signe.encode())
                assert sa_seance == seance, "une présence d'un autre cours"
                fin = (quand - ouverte) // DIX_SECONDES
                debut = max(0, quand - ouverte - 60_000) // DIX_SECONDES if champs[0] == "reseau" else 0
                vues = range(debut, fin + 1) if fenetre == "-" else [int(fenetre)]
                assert all(debut <= f <= fin for f in vues), "un code que la salle ne montrait pas à cette heure"
                assert any(code(secret, f) == son_code for f in vues), "un code que la salle n'a jamais montré"
            else:
                cle = champs[0]
            assert cle in noms, "quelqu'un qui n'est pas inscrit"
            if sorte in ("retard", "depart"):
                notes.setdefault(cle, []).append(f"{sorte} noté le {heure(champs[1])}")
            else:
                assert cle not in signees, "une présence signée deux fois"
                signees[cle] = f"présence signée le {heure(quand)}, ligne {rang}"
        elif sorte in ("cloture", "correction"):
            sans, signature = ligne.rsplit("\t", 1)
            verifier(formateur, signature, chaine(sans))
            if sorte == "cloture":
                assert close is None, "l'appel se clôt deux fois"
                assert champs[:2] == [str(len(signees)), str(len(noms) - len(signees))], "la clôture compte mal"
                close = quand
            else:
                assert close is not None and champs[0] in noms, "une correction qui n'a pas lieu d'être"
                la, (*heures, motif, _) = champs[1] == "present", champs[2:]
                assert len(heures) == (2 if entete.endswith("v2") else 0), "une correction d'une autre version"
                sues = [int(h) for h in heures if h != "-"]
                assert sues == sorted(set(sues)) and max(sues, default=0) <= quand, "une correction à une heure impossible"
                assert (la or not sues) and (sues or motif != "-" or not heures), "une correction qui ne dit pas pourquoi"
                dites = [f"{quoi} le {heure(h)}" for quoi, h in zip(("arrivée", "départ"), heures) if h != "-"]
                dites += [motif] if motif != "-" or not heures else []
                corrigees[champs[0]] = la
                notes.setdefault(champs[0], []).append(f"correction du {heure(quand)}, ligne {rang} : {', '.join(dites)}")
        else:
            assert sorte == "reouverture" and close is not None and quand - close <= 30_000, "une ligne inconnue"
            close = None
        empreintes.append(chaine(ligne))
    assert close is not None, "l'appel n'est pas clos"
    print(f"\n{nom} : {date}, {demi}. Appel tenu par {responsables[formateur]}, ouvert le {heure(ouverte)}, clos le {heure(close)}.")
    for cle, personne in noms.items():
        la = corrigees.get(cle, cle in signees)
        dit = signees.get(cle, "présence notée, sans signature") if la else "absence"
        print(f"  {personne} : " + ", ".join([dit, *notes.get(cle, [])]))
    print("  Empreinte :", empreintes[-1].hex())
    return empreintes


def lire_une_preuve(nom, empreintes):
    """Refait les calculs d'une preuve OpenTimestamps, jusqu'à la racine d'un bloc."""
    entete = b"\x00OpenTimestamps\x00\x00Proof\x00\xbf\x89\xe2\xe8\x84\xe8\x92\x94\x01\x08"
    lu, blocs = io.BytesIO(open(nom, "rb").read()), []
    assert lu.read(len(entete)) == entete, "ce n'est pas une preuve OpenTimestamps"

    def nombre(source=lu):
        n = rang = 0
        while True:
            o = source.read(1)[0]
            n |= (o & 0x7F) << rang
            if o < 0x80:
                return n
            rang += 7

    def suivre(message):
        while True:
            sorte = lu.read(1)
            fourche = sorte == b"\xff"
            sorte = lu.read(1) if fourche else sorte
            if sorte == b"\x00":
                qui, contenu = lu.read(8), lu.read(nombre())
                if qui == bytes.fromhex("0588960d73d71901"):
                    blocs.append((nombre(io.BytesIO(contenu)), message[::-1].hex()))
            elif sorte == b"\x08":
                suivre(hashlib.sha256(message).digest())
            elif sorte == b"\xf0":
                suivre(message + lu.read(nombre()))
            else:
                assert sorte == b"\xf1", "un calcul inconnu"
                suivre(lu.read(nombre()) + message)
            if not fourche:
                return

    datee = lu.read(32)
    assert datee in empreintes, "cette preuve date autre chose"
    suivre(datee)
    print(f"  {nom} date ce journal jusqu'à la ligne {empreintes.index(datee)}, empreinte {datee.hex()}.")
    for hauteur, racine in blocs:
        print(f"    Le bloc {hauteur} de la chaîne Bitcoin doit avoir pour racine {racine} : à comparer dans un explorateur.")
    if not blocs:
        print("    Pas encore inscrite quand le PDF a été fait : l'outil « ots » la complète.")


responsables, classe = lire_les_portes()
if os.path.exists("identites.txt"):
    lire_les_identites(responsables, classe)
for journal in sorted(set(glob.glob("*.txt")) - set(glob.glob("porte-*.txt")) - {"identites.txt", "verifier.txt"}):
    empreintes = lire_un_journal(journal, responsables)
    for preuve in sorted(glob.glob(journal[:-4] + ".*.ots")):
        lire_une_preuve(preuve, empreintes)
print("\nTout est bon.")
