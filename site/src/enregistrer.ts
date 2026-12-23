const EXTENSIONS: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg' };

/// Enregistre un fichier avec ceux que l'appareil a téléchargés. Un PDF et une photo reçoivent leur
/// extension, un autre fichier a déjà la sienne dans son nom.
export function enregistrer(octets: Uint8Array, sorte: string, nom: string): void {
  const extension = EXTENSIONS[sorte];
  // Un navigateur qui ouvrirait le fichier au lieu de l'enregistrer le lirait comme une page de l'app :
  // un fichier HTML ou SVG aurait alors les clés de l'appareil. De simples octets ne s'ouvrent pas.
  const adresse = URL.createObjectURL(new Blob([octets as Uint8Array<ArrayBuffer>], { type: extension ? sorte : 'application/octet-stream' }));
  Object.assign(document.createElement('a'), { href: adresse, download: extension ? `${nom}.${extension}` : nom }).click();
  // Le téléphone peut demander où le ranger avant de le lire.
  setTimeout(() => URL.revokeObjectURL(adresse), 60_000);
}
