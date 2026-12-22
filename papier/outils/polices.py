"""Taille les polices des PDF dans la Public Sans du matériel : deux graisses fixes, en TrueType.

Un PDF ne sait lire ni le woff2 ni une police variable. À relancer si le matériel change de police :

    pip install fonttools brotli
    python papier/outils/polices.py
"""

from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

DEPOT = Path(__file__).resolve().parents[2]
SOURCE = DEPOT / "maquettes/kit/assets/fonts/PublicSans[wght].woff2"

for nom, graisse in (("Regular", 400), ("SemiBold", 600)):
    police = instantiateVariableFont(TTFont(SOURCE, recalcTimestamp=False), {"wght": graisse}, updateFontNames=False)
    options = Options()
    options.layout_features = []
    options.hinting = False
    options.glyph_names = False
    options.notdef_outline = True
    options.name_IDs = [0, 13, 14]
    options.drop_tables += ["GDEF", "GPOS", "GSUB", "STAT", "HVAR", "MVAR", "avar", "gasp", "DSIG"]
    tailleur = Subsetter(options)
    tailleur.populate(unicodes=[u for u in police.getBestCmap() if u >= 0x20])
    tailleur.subset(police)
    police.flavor = None
    sortie = DEPOT / f"papier/polices/PublicSans-{nom}.ttf"
    police.save(sortie)
    print(f"{sortie.name} : {sortie.stat().st_size} octets, {police['maxp'].numGlyphs} glyphes")
