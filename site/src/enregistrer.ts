/// Enregistre un fichier avec ceux que l'appareil a téléchargés.
export function enregistrer(octets: Uint8Array, sorte: string, nom: string): void {
  const adresse = URL.createObjectURL(new Blob([octets as Uint8Array<ArrayBuffer>], { type: sorte }));
  Object.assign(document.createElement('a'), { href: adresse, download: `${nom}.${sorte === 'application/pdf' ? 'pdf' : 'jpg'}` }).click();
  // Le téléphone peut demander où le ranger avant de le lire.
  setTimeout(() => URL.revokeObjectURL(adresse), 60_000);
}
