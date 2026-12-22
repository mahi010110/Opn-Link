// « Écouter » : la voix française de l'appareil. Une voix en ligne enverrait le texte sur Internet.

const voixLocale = () => ('speechSynthesis' in window ? speechSynthesis.getVoices().find((v) => v.lang.startsWith('fr') && v.localService) : undefined);
export const peutEcouter = (): boolean => voixLocale() !== undefined;

/// Lit des textes à voix haute, l'un après l'autre. `commence` passe au début de chacun, `fini` après
/// le dernier. Rend de quoi se taire.
export function ecouter(textes: string[], commence: (n: number) => void = () => {}, fini: () => void = () => {}): () => void {
  const voix = voixLocale();
  if (!voix) return () => {};
  let coupe = false;
  speechSynthesis.cancel();
  textes.forEach((texte, n) => {
    const dit = new SpeechSynthesisUtterance(texte);
    dit.voice = voix;
    dit.lang = voix.lang;
    dit.onstart = () => coupe || commence(n);
    if (n === textes.length - 1) dit.onend = () => coupe || fini();
    speechSynthesis.speak(dit);
  });
  return () => {
    if (coupe) return;
    coupe = true;
    speechSynthesis.cancel();
  };
}
