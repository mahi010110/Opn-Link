"""Signe des PDF de toutes sortes, fait des feuilles de présence, et contrôle le résultat avec des outils
qui ne viennent pas de nous.

    apt install poppler-utils openssl          (LibreOffice en plus, s'il est là)
    pip install pyhanko pikepdf pypdf reportlab opentimestamps-client
    python papier/outils/controler.py [dossier où garder les PDF]

veraPDF dit si une feuille est bien un PDF/A-3b. Il s'installe à part (https://verapdf.org), et se trouve
dans le PATH ou dans la variable VERAPDF.
"""

import base64
import datetime
import io
import logging
import os
import re
import shutil
import subprocess
import sys
import tempfile
import warnings
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

warnings.filterwarnings("ignore")
# pyHanko raconte en détail ce qu'il pense d'un certificat que personne ne garantit.
logging.disable(logging.CRITICAL)

import pikepdf
from asn1crypto import pem
from asn1crypto import x509 as asn1_x509
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, utils
from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
from pyhanko.pdf_utils.reader import PdfFileReader
from pyhanko.sign import fields, signers
from pyhanko.sign.validation import validate_pdf_signature
from pyhanko_certvalidator import ValidationContext
from pypdf import PdfReader
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

PAPIER = Path(__file__).resolve().parents[1]
SIGNER, FEUILLE = (PAPIER / "target/debug/examples" / nom for nom in ("signer", "feuille"))
VERAPDF = os.environ.get("VERAPDF") or shutil.which("verapdf")
OTS = Path(sys.executable).with_name("ots")
TROIS = ("Signature du stagiaire", "Signature de l'entreprise", "Signature du centre")


def convention(pages=2, tournee=0):
    sortie = io.BytesIO()
    c = canvas.Canvas(sortie, pagesize=A4)
    for page in range(1, pages + 1):
        c.setFont("Helvetica-Bold", 16)
        c.drawString(72, 780, "Convention de stage (exemple fictif)")
        c.setFont("Helvetica", 11)
        c.drawString(72, 750, f"Page {page} sur {pages}. Centre Exemple.")
        c.showPage()
    c.save()
    if not tournee:
        return sortie.getvalue()
    with pikepdf.open(sortie) as pdf:
        for page in pdf.pages:
            page.Rotate = tournee
        return enregistrer(pdf)


def enregistrer(pdf, **options):
    sortie = io.BytesIO()
    pdf.save(sortie, **options)
    return sortie.getvalue()


def avec_cases(pdf, noms, page=-1):
    w = IncrementalPdfFileWriter(io.BytesIO(pdf))
    for rang, nom in enumerate(noms):
        cadre = (60 + 170 * rang, 100, 210 + 170 * rang, 150)
        fields.append_signature_field(w, fields.SigFieldSpec(nom, on_page=page, box=cadre))
    sortie = io.BytesIO()
    w.write(sortie)
    return sortie.getvalue()


def change(pdf, avec, **options):
    with pikepdf.open(io.BytesIO(pdf)) as p:
        avec(p)
        return enregistrer(p, **options)


def case_dans_un_champ(pdf):
    """Le champ et son dessin sont deux objets, et le champ est rangé dans un autre."""
    page = pdf.pages[-1]
    dessin = pdf.make_indirect(pikepdf.Dictionary(Type=pikepdf.Name.Annot, Subtype=pikepdf.Name.Widget, Rect=[300, 100, 500, 150], F=4, P=page.obj))
    champ = pdf.make_indirect(pikepdf.Dictionary(T="apprenant", FT=pikepdf.Name.Sig, Kids=[dessin]))
    autre = pdf.make_indirect(pikepdf.Dictionary(Type=pikepdf.Name.Annot, Subtype=pikepdf.Name.Widget, FT=pikepdf.Name.Tx, T="ville", Rect=[60, 100, 160, 120], P=page.obj))
    groupe = pdf.make_indirect(pikepdf.Dictionary(T="signatures", Kids=[autre, champ]))
    dessin.Parent, champ.Parent, autre.Parent = champ, groupe, groupe
    page.Annots = pdf.make_indirect(pikepdf.Array([autre, dessin]))
    pdf.Root.AcroForm = pikepdf.Dictionary(Fields=pdf.make_indirect(pikepdf.Array([groupe])), DA=pikepdf.String("/Helv 0 Tf"))


def avec_une_piece(pdf):
    pdf.attachments["annexe.txt"] = b"Une annexe du centre"


def signataire():
    cle = ec.generate_private_key(ec.SECP256R1())
    nom = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, "Garage Exemple")])
    debut = datetime.datetime(2026, 1, 1)
    c = x509.CertificateBuilder().subject_name(nom).issuer_name(nom).public_key(cle.public_key()).serial_number(7)
    c = c.not_valid_before(debut).not_valid_after(debut + datetime.timedelta(days=3650))
    c = c.add_extension(x509.KeyUsage(True, True, False, False, False, False, False, False, False), critical=True)
    c = c.sign(cle, hashes.SHA256())
    formes = serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    from asn1crypto import keys

    return signers.SimpleSigner(
        signing_cert=asn1_x509.Certificate.load(c.public_bytes(serialization.Encoding.DER)),
        signing_key=keys.PrivateKeyInfo.load(cle.private_bytes(*formes)),
        cert_registry=None,
    )


def deja_signe(pdf, certifie):
    w = IncrementalPdfFileWriter(io.BytesIO(pdf))
    meta = signers.PdfSignatureMetadata(field_name="Entreprise", certify=certifie, md_algorithm="sha256")
    return signers.sign_pdf(w, meta, signer=signataire()).getvalue()


def par_libreoffice(dossier, nom, filtre):
    page = dossier / f"{nom}.html"
    page.write_text("<h1>Règlement intérieur</h1><p>Exemple inventé.</p>" + "<p>Article.</p>" * 60, encoding="utf-8")
    subprocess.run(
        ["soffice", f"-env:UserInstallation=file://{dossier}/profil-{nom}", "--headless", "--convert-to", filtre, "--outdir", dossier, page],
        capture_output=True, check=True, timeout=120,
    )
    return (dossier / f"{nom}.pdf").read_bytes()


def originaux(dossier):
    """Les PDF à essayer : leur nom, leurs octets, ce qu'on en attend, et le nombre de cases remplies."""
    simple = convention()
    case = avec_cases(simple, ["SignatureApprenant"])
    tout_en_flux = dict(object_stream_mode=pikepdf.ObjectStreamMode.generate)
    yield "une convention avec sa case", case, "signe", 1
    yield "sans case ni formulaire", simple, "signe", 0
    yield "les objets dans des flux", change(case, lambda p: None, **tout_en_flux), "signe", 1
    yield "préparé pour le web", change(case, lambda p: None, linearize=True), "signe", 1
    yield "préparé pour le web, en flux", change(case, lambda p: None, linearize=True, **tout_en_flux), "signe", 1
    for angle in (90, 180, 270):
        yield f"tourné de {angle} degrés", avec_cases(convention(tournee=angle), ["Signature"]), "signe", 1
    yield "trois cases qui disent leur nom", avec_cases(simple, TROIS), "signe", 2
    yield "deux cases sans nom clair", avec_cases(simple, ["Champ1", "Champ2"]), "signe", 0
    yield "une seule case, au centre", avec_cases(simple, ["Cachet du CFA"]), "signe", 1
    yield "une case dans un groupe de champs", change(simple, case_dans_un_champ), "signe", 1
    yield "le même, en flux", change(change(simple, case_dans_un_champ), lambda p: None, **tout_en_flux), "signe", 1
    yield "avec une pièce déjà jointe", change(simple, avec_une_piece), "signe", 0
    yield "sans fin de ligne au bout", simple.rstrip(), "signe", 0
    yield "quarante pages", convention(40), "signe", 0
    yield "déjà signé par l'entreprise", deja_signe(simple, False), "signe", 0
    yield "certifié", deja_signe(simple, True), "pdf-verrouille", 0
    chiffre = lambda **mots: change(simple, lambda p: None, encryption=pikepdf.Encryption(**mots))
    yield "avec un mot de passe", chiffre(user="secret", owner="chef"), "pdf-protege", 0
    yield "protégé contre les changements", chiffre(user="", owner="chef"), "pdf-protege", 0
    yield "coupé au milieu", case[: len(case) // 2], "pdf-abime", 0
    yield "sa table au mauvais endroit", re.sub(rb"startxref\s+\d+", b"startxref\n12", simple), "pdf-abime", 0
    yield "une image", b"\x89PNG\r\n\x1a\n" + bytes(200), "pas-un-pdf", 0
    if shutil.which("soffice"):
        yield "sorti de LibreOffice", par_libreoffice(dossier, "libre", "pdf"), "signe", 0
        filtre = 'pdf:writer_web_pdf_Export:{"SelectPdfVersion":{"type":"long","value":"2"},"UseTaggedPDF":{"type":"boolean","value":"true"}}'
        yield "sorti de LibreOffice, pour l'archivage", par_libreoffice(dossier, "archive", filtre), "signe", 0


def lancer(*commande, **options):
    return subprocess.run([str(c) for c in commande], capture_output=True, text=True, **options)


def nos_polices(pdf, page=1):
    """Les deux graisses sont dans le fichier, et leurs lettres se copient."""
    polices = lancer("pdffonts", "-f", page, pdf).stdout
    if polices.count("OPNLNK+PublicSans") != 2 or polices.count(" yes yes yes") != 2:
        yield f"les polices ne sont pas dans le fichier : {polices}"


def sortir_les_pieces(pdf, dossier):
    """Enregistre les pièces jointes, et le programme que donne la notice."""
    pieces = {str(p.alternative_name or p.name): p.content for p in PdfReader(pdf).attachment_list}
    for nom, contenu in pieces.items():
        (dossier / nom).write_bytes(contenu)
    (dossier / "verifier.py").write_text(pieces["verifier.txt"].decode().split("Le programme\n\n", 1)[1])
    return pieces


def tout_est_bon(sortie):
    return sortie.returncode == 0 and sortie.stdout.rstrip().endswith("Tout est bon.")


def sceau(pdf, dossier):
    """Ce qu'OpenSSL et pyHanko reprochent au sceau."""
    octets = pdf.read_bytes()
    debut, coupe, reprise, reste = map(int, re.findall(rb"/ByteRange \[(\d+) (\d+) (\d+) (\d+)\]", octets)[-1])
    cms = bytes.fromhex(octets[coupe + 1 : reprise - 1].decode())
    (dossier / "sceau.cms").write_bytes(cms[: 4 + int.from_bytes(cms[2:4], "big")])
    (dossier / "couvert").write_bytes(octets[debut:coupe] + octets[reprise : reprise + reste])
    lu = lancer(
        "openssl", "cms", "-verify", "-binary", "-inform", "DER", "-in", "sceau.cms", "-content", "couvert",
        "-noverify", "-signer", "certificat.pem", "-out", "sortie", cwd=dossier,
    )
    if lu.returncode:
        yield f"OpenSSL refuse le sceau : {lu.stderr}"
        return
    if lancer("openssl", "verify", "-check_ss_sig", "-CAfile", "certificat.pem", "certificat.pem", cwd=dossier).returncode:
        yield "OpenSSL refuse le certificat"
    certificat = asn1_x509.Certificate.load(pem.unarmor((dossier / "certificat.pem").read_bytes())[2])
    with open(pdf, "rb") as f:
        signatures = PdfFileReader(f).embedded_signatures
        etat = validate_pdf_signature(signatures[-1], ValidationContext(trust_roots=[certificat], allow_fetching=False))
        if not (etat.intact and etat.valid and etat.trusted and etat.coverage.name == "ENTIRE_FILE"):
            yield f"pyHanko refuse le sceau : {etat.summary()}"
        for ancienne in signatures[:-1]:
            ancienne.compute_integrity_info()
            if not validate_pdf_signature(ancienne, ValidationContext(allow_fetching=False), skip_diff=True).intact:
                yield "la signature d'avant ne se vérifie plus"


def defauts(origine, signe, dossier, remplies, recu_par, verifiee):
    """Tout ce qui ne va pas dans un PDF signé."""
    avant, octets = origine.read_bytes(), signe.read_bytes()
    lu, ancien = PdfReader(signe), PdfReader(origine)
    derniere = str(len(lu.pages))
    if not octets.startswith(avant):
        yield "les octets du centre ont changé"
    if len(lu.pages) != len(ancien.pages) + 1:
        yield f"{len(lu.pages)} pages au lieu de {len(ancien.pages) + 1}"
    texte = lancer("pdftotext", "-f", derniere, signe, "-")
    if texte.stderr or not all(m in texte.stdout for m in ("Page de signature", "Léa Martin", f"Reçu par {recu_par}", "9 h 14")):
        yield f"la page de signature se lit mal : {texte.stderr or texte.stdout}"
    if verifiee != ("Identité vérifiée face à face par Awa Diallo le" in " ".join(texte.stdout.split())):
        yield f"la page dit mal si l'identité est vérifiée : {texte.stdout}"
    if lancer("pdftotext", "-l", len(ancien.pages), signe, "-").stdout != lancer("pdftotext", origine, "-").stdout:
        yield "les pages du centre se lisent autrement"
    yield from nos_polices(signe, derniere)
    tampons = [a for p in lu.pages for a in (p.get("/Annots") or []) if a.get_object().get("/Subtype") == "/Stamp"]
    if len(tampons) != remplies:
        yield f"{len(tampons)} cases remplies au lieu de {remplies}"

    pieces = sortir_les_pieces(signe, dossier)
    if any(p.content != pieces.get(str(p.alternative_name or p.name)) for p in ancien.attachment_list):
        yield "une pièce du centre s'est perdue"
    (dossier / "change.pdf").write_bytes(octets.replace(b"%PDF-1", b"%PDF-2", 1))
    programme = lambda: lancer(sys.executable, "verifier.py", signe, cwd=dossier)
    lu = programme()
    if not tout_est_bon(lu) or verifiee != ("Identité de Léa Martin vérifiée par Awa Diallo le 17/11/2026 à 08:05:00 (UTC)" in lu.stdout):
        yield f"le programme de la notice ne trouve pas tout bon : {lu.stdout}{lu.stderr}"
    if verifiee:
        yield from identites_refaites(dossier, programme, "identite.txt", 0x21)
    if "pas celui du document" not in lancer(sys.executable, "verifier.py", "change.pdf", cwd=dossier).stderr:
        yield "le programme de la notice accepte un PDF changé"
    yield from sceau(signe, dossier)


def essayer(dossier, rang, nom, octets, attendu, remplies):
    place = dossier / f"{rang:02}"
    place.mkdir(exist_ok=True)
    origine, signe = place / "origine.pdf", place / "signe.pdf"
    origine.write_bytes(octets)
    # Un PDF sur deux est réservé au centre : la porte a une ligne de plus, que lit le programme joint.
    reserve = ["reserve"] if rang % 2 else []
    verifiee = [] if rang % 3 else ["verifiee"]
    sortie = lancer(SIGNER, origine, signe, "contresigne", *reserve, *verifiee)
    if attendu != "signe":
        return nom, [] if f"refusé, {attendu}" in sortie.stdout else [f"attendu {attendu} : {sortie.stdout}{sortie.stderr}"]
    if not signe.exists():
        return nom, [f"pas signé : {sortie.stdout}{sortie.stderr}"]
    trouves = list(defauts(origine, signe, place, remplies, "Sandrine Robert" if reserve else "Awa Diallo", bool(verifiee)))
    # Un centre peut renvoyer un PDF déjà passé par Opn-Link, pour une autre personne.
    encore = place / "encore"
    encore.mkdir(exist_ok=True)
    lancer(SIGNER, signe, encore / "signe.pdf", "contresigne")
    pages = PdfReader(encore / "signe.pdf")
    pieces = [len(list(PdfReader(p).attachment_list)) for p in (signe, encore / "signe.pdf")]
    if len(pages.pages) != len(PdfReader(signe).pages) + 1 or pieces[1] != pieces[0] + 7:
        trouves.append("signé une seconde fois, il perd une page ou une pièce")
    return nom, trouves


def cle_de(n):
    """La clé d'une personne inventée : son secret répète un même octet (examples/)."""
    return ec.derive_private_key(int.from_bytes(bytes([n]) * 32, "big"), ec.SECP256R1())


def b64(octets):
    return base64.urlsafe_b64encode(octets).decode().rstrip("=")


def en_texte(cle):
    return b64(cle.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint))


def signer(cle, *lignes):
    r, s = utils.decode_dss_signature(cle.sign("\n".join(lignes).encode(), ec.ECDSA(hashes.SHA256())))
    return b64(r.to_bytes(32, "big") + s.to_bytes(32, "big"))


def identites_refaites(dossier, programme, piece, personne):
    """L'identité de cette personne, signée de nouveau, passe. Bien signée mais fausse, elle se refuse."""
    version, classe, prenom, nom, _, montre, _, _, quand, _ = (dossier / piece).read_text().split("\n\n")[0].split("\n")
    sa_cle, awa, quelqu_un = cle_de(personne), cle_de(0x11), cle_de(0x7E)

    def signee(cle=sa_cle, telephone=sa_cle, par=awa, classe=classe, quand=quand):
        du_telephone = signer(telephone, "opn-link·telephone·v1", classe, en_texte(cle), montre)
        lignes = [version, classe, prenom, nom, en_texte(cle), montre, du_telephone, en_texte(par), quand]
        return "\n".join([*lignes, signer(par, *lignes)])

    yield from essais_du_programme(dossier, programme, [("la même identité", piece, signee())], passe=True)
    fausses = {
        "un autre nom sur l'identité": signee().replace(f"\n{nom}\n", "\nAutre\n"),
        "une identité que n'a pas vérifiée un responsable": signee(par=quelqu_un),
        "une identité sans le téléphone": signee(telephone=quelqu_un),
        "un téléphone montré la veille": signee(quand=str(int(quand) + 86_400_000)),
        "une identité d'une autre classe": signee(classe=classe[:-1] + ("1" if classe[-1] == "0" else "0")),
    }
    if piece == "identite.txt":
        fausses["l'identité de quelqu'un d'autre"] = signee(cle=quelqu_un, telephone=quelqu_un)
    yield from essais_du_programme(dossier, programme, [(quoi, piece, fausse) for quoi, fausse in fausses.items()])


def essais_du_programme(dossier, programme, changements, passe=False):
    """Ce que le programme de la notice accepte ou refuse à tort. Chaque pièce changée est remise après."""
    for quoi, piece, contenu in changements:
        avant = (dossier / piece).read_bytes()
        contenu = contenu.encode() if isinstance(contenu, str) else contenu
        if contenu == avant:
            yield f"{quoi} : rien n'a changé"
        (dossier / piece).write_bytes(contenu)
        if passe != (programme().returncode == 0):
            yield f"le programme de la notice {'refuse' if passe else 'accepte'} {quoi}"
        (dossier / piece).write_bytes(avant)


def journaux_changes(dossier, nom):
    """Ce que le programme de la notice doit refuser : la pièce touchée, son contenu changé."""
    journal, porte = (dossier / nom).read_text(), (dossier / "porte-1.txt").read_text()
    lignes = journal.split("\n")
    signee = next(l for l in lignes if "\tpresence\t" in l)
    code = signee.split("OPS1.")[1].split(".")[1]
    correction = next(l for l in lignes if "\tcorrection\t" in l)
    preuve = (dossier / nom.replace(".txt", ".1.ots")).read_bytes()
    yield "un nom changé", nom, journal.replace("\tMartin\t", "\tMartine\t").encode()
    yield "une heure changée", nom, journal.replace(signee, re.sub(r"\t(\d+)", lambda m: f"\t{int(m[1]) + 1}", signee, count=1)).encode()
    yield "un code changé", nom, journal.replace(f".{code}.", f".{(int(code) + 1) % 1_000_000:06}.").encode()
    yield "une correction retournée", nom, journal.replace(correction, correction.replace("\tpresent\t", "\tabsent\t")).encode()
    yield "une arrivée avancée", nom, journal.replace(correction, re.sub(r"\t(\d+)\t-\t", lambda m: f"\t{int(m[1]) - 60_000}\t-\t", correction)).encode()
    yield "une correction en trop", nom, f"{journal}\n{len(lignes) - 1}{correction[correction.index(chr(9)) :]}".encode()
    yield "une feuille d'une autre version", nom, journal.replace("·v2", "·v1", 1).encode()
    yield "un autre centre", "porte-1.txt", porte.replace("\nCentre Exemple\n", "\nAutre centre\n").encode()
    yield "la preuve d'autre chose", nom.replace(".txt", ".1.ots"), preuve.replace(preuve[33:65], bytes(32))
    yield "une preuve sans sa fin", nom.replace(".txt", ".1.ots"), preuve[:-1]


def essayer_une_feuille(dossier, nom, *options):
    """Tout ce qui ne va pas dans une feuille de présence, ou dans celles d'un mois."""
    place = dossier / nom.replace(" ", "-")
    place.mkdir(exist_ok=True)
    pdf = place / "feuille.pdf"
    subprocess.run([FEUILLE, pdf, *options], check=True, capture_output=True)
    trouves = list(nos_polices(pdf))
    with pikepdf.open(pdf) as ouvert:
        trouves += [f"qpdf : {souci}" for souci in ouvert.check_pdf_syntax()]
    if VERAPDF:
        verdict = lancer(VERAPDF, "--flavour", "3b", "--format", "text", "-v", pdf).stdout
        if not verdict.startswith("PASS"):
            trouves.append(f"ce n'est pas un PDF/A-3b : {verdict}")
    lu = lancer("pdftotext", "-layout", pdf, "-")
    pages = lu.stdout.replace("\xa0", " ").split("\f")
    du_17 = next((p for p in pages if "Mardi 17 novembre 2026, matin\n" in p), "")
    if lu.stderr or not re.search(r"Martin Léa +9 h 02 min 26 s +sur son téléphone +13 +3 h 30\n", du_17):
        trouves.append(f"la page se lit mal : {lu.stderr or du_17}")

    pages_d_identites = [" ".join(p.split()) for p in pages if "Identités vérifiées" in p]

    pieces = sortir_les_pieces(pdf, place)
    # Le programme écrit les heures dans le fuseau de l'ordinateur, et ces pages dans celui de Paris.
    programme = lambda: lancer(sys.executable, "verifier.py", cwd=place, env={**os.environ, "TZ": "Europe/Paris"})
    lu = programme()
    if not tout_est_bon(lu) or "Léa Martin : présence signée le 17/11/2026 à 09 h 02 min 26 s, ligne 13\n" not in lu.stdout:
        trouves.append(f"le programme de la notice ne retrouve pas la feuille : {lu.stdout}{lu.stderr}")
    # Un journal ne sait rien de l'autre groupe : pour lui, qui n'est pas là est une absence.
    compte = r"\n(\d+) présences?, (\d+) absences?(?:, (\d+) personnes? dans l'autre groupe)?\n"
    comptes = [(int(la), int(absents) + int(autres or 0)) for p in pages for la, absents, autres in re.findall(compte, p)]
    ecrits = [(j.count(" : présence "), len(re.findall(" : absence[,\n]", j))) for j in lu.stdout.split(". Appel tenu par ")[1:]]
    if sorted(comptes) != sorted(ecrits) or len(comptes) != (40 if options else 1):
        trouves.append(f"les pages et les journaux ne comptent pas pareil : {comptes}, {ecrits}")
    dits = dict(re.findall(r"  (\S+\.ots) date .*\n +(.*)", lu.stdout))
    for preuve in (n for n in pieces if n.endswith(".ots")):
        detail = lancer(OTS, "info", place / preuve).stdout
        racine = re.search(r"merkle root ([0-9a-f]{64})", detail)
        if (racine[1] if racine else "Pas encore inscrite") not in dits[preuve] or not ("Pending" in detail or racine):
            trouves.append(f"l'outil ots lit autre chose dans {preuve} : {detail}")
    if "  Léa Martin : identité vérifiée par Awa Diallo le 17/11/2026 à 09 h 18 min 00 s\n" not in lu.stdout:
        trouves.append(f"le programme de la notice ne retrouve pas les identités : {lu.stdout}")
    if not all(dit in " ".join(pages_d_identites) for dit in ("Camille Mercier (sur la pièce : Camille Mercier-Petit)", "Pas encore, quand ce PDF a été fait : Noah Petit, Inès Roux.")):
        trouves.append(f"les pages disent mal les identités : {pages_d_identites}")
    trouves += essais_du_programme(place, programme, journaux_changes(place, "2026-11-17-matin.txt"))
    trouves += identites_refaites(place, programme, "identites.txt", 0x40)
    trouves += sceau(pdf, place)
    return nom, trouves


def main():
    subprocess.run(["cargo", "build", "--quiet", "--examples"], cwd=PAPIER, check=True)
    with tempfile.TemporaryDirectory() as passager:
        dossier = Path(sys.argv[1] if len(sys.argv) > 1 else passager)
        dossier.mkdir(parents=True, exist_ok=True)
        with ThreadPoolExecutor(4) as ensemble:
            essais = [ensemble.submit(essayer, dossier, n, *o) for n, o in enumerate(originaux(dossier))]
            essais += [ensemble.submit(essayer_une_feuille, dossier, *f) for f in (("la feuille d'une demi-journée",), ("les feuilles d'un mois", "mois"))]
            resultats = [e.result() for e in essais]
    for nom, trouves in resultats:
        print("✗" if trouves else "✓", nom, *(f"\n    {t}" for t in trouves))
    if not VERAPDF:
        print("veraPDF n'est pas là : rien ne dit que les feuilles sont des PDF/A-3b.")
    sys.exit(any(trouves for _, trouves in resultats))


main()
