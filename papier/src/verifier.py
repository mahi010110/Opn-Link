import base64, hashlib, sys, time
from cryptography.hazmat.primitives.asymmetric import ec, utils
from cryptography.hazmat.primitives.hashes import SHA256


def octets(texte):
    return base64.urlsafe_b64decode(texte + "=" * (-len(texte) % 4))


def empreinte(donnees):
    return base64.urlsafe_b64encode(hashlib.sha256(donnees).digest()).decode().rstrip("=")


def verifier(cle, signature, signe):
    r, s = octets(signature)[:32], octets(signature)[32:]
    publique = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), octets(cle))
    ecrite = utils.encode_dss_signature(int.from_bytes(r, "big"), int.from_bytes(s, "big"))
    publique.verify(ecrite, signe, ec.ECDSA(SHA256()))


def lire(nom, rang_de_la_cle):
    """Vérifie la signature d'un texte, et rend ses champs."""
    try:
        texte = open(nom, "rb").read()
    except FileNotFoundError:
        return None, None
    signe, signature = texte.rsplit(b"\n", 1)
    champs = signe.decode().split("\n")
    verifier(champs[rang_de_la_cle], signature.decode(), signe)
    return champs, texte


def heure(millisecondes):
    return time.strftime("%d/%m/%Y à %H:%M:%S (UTC)", time.gmtime(int(millisecondes) // 1000))


pdf = open(sys.argv[1], "rb").read()
# La version 2 de la porte a une ligne de plus, les réglages, avant ses responsables.
premier = 8 if b"porte\xc2\xb7v2" in open("porte.txt", "rb").readline() else 7
porte, _ = lire("porte.txt", premier + 3)
responsables = {porte[i + 3]: f"{porte[i]} {porte[i + 1]}" for i in range(premier, len(porte), 5)}
acceptation, _ = lire("acceptation.txt", 6)
identite, _ = lire("identite.txt", 7)
document, _ = lire("document.txt", 4)
signature, texte_signe = lire("signature.txt", 4)
recu, _ = lire("recu.txt", 4)
contreseing, _ = lire("contreseing.txt", 4)

_, _, attendue, taille, _, _ = document[11].split(".")
assert empreinte(pdf[: int(taille)]) == attendue, "ce PDF n'est pas celui du document"
assert signature[2:4] == [document[2], attendue], "la signature est celle d'un autre document"
assert acceptation[4] == signature[4], "la clé acceptée n'est pas celle qui a signé"
if identite:
    assert identite[4] == signature[4], "l'identité vérifiée est celle d'une autre clé"
    # Le téléphone de la personne a signé sa clé et l'heure, devant le responsable.
    verifier(identite[4], identite[6], "\n".join(["opn-link·telephone·v1", identite[1], *identite[4:6]]).encode())
    assert abs(int(identite[8]) - int(identite[5])) <= 120_000, "un téléphone montré à une autre heure"
for texte, rang in ((document, 4), (acceptation, 6), (identite, 7), (recu, 4), (contreseing, 4)):
    assert texte is None or texte[rang] in responsables, "signé par quelqu'un d'autre qu'un responsable"
for texte in (acceptation, identite, document, signature, recu, contreseing):
    assert texte is None or texte[1] == porte[1], "les textes ne sont pas de la même classe"
for texte, rang in ((recu, 3), (contreseing, 8)):
    assert texte is None or texte[rang] == empreinte(texte_signe), "ce texte parle d'une autre signature"

print("Classe :", porte[2], "-", porte[3])
print("Document :", document[10])
print("Signé par", signature[5], signature[6], "le", heure(signature[7]))
if identite:
    print("Identité de", identite[2], identite[3], "vérifiée par", responsables[identite[7]], "le", heure(identite[8]))
if recu:
    print("Reçu par", responsables[recu[4]], "le", heure(recu[5]))
if contreseing:
    print("Contresigné par", contreseing[5], contreseing[6], "le", heure(contreseing[7]))
print("Tout est bon.")
