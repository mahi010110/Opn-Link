// Une caméra que les scénarios et les captures tiennent, à la place de celle du navigateur.

/// À poser avant la première page : elle filme l'image que lui montre `filmer`. `pistes` retient ce
/// qu'elle a filmé, pour voir si elle s'éteint. Elle s'ouvre après `delai` millisecondes, ou pas du
/// tout avec `refus`.
export const simulerUneCamera = () => {
  if (!navigator.mediaDevices) return;
  const toile = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
  const ctx = toile.getContext('2d');
  const camera = (window.__camera = { image: undefined, pistes: [], delai: 0, refus: false });
  // Une main qui bouge un peu : une seule image fixe, ratée par le lecteur, le serait pour toujours.
  const poses = [[-0.05, 330, 0, 0], [-0.03, 340, 6, -4], [-0.07, 322, -5, 3], [-0.04, 346, 3, 5], [-0.06, 328, -3, -6]];
  let n = 0;
  setInterval(() => {
    const [angle, taille, dx, dy] = poses[n++ % poses.length];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#8a8478';
    ctx.fillRect(0, 0, 640, 480);
    if (!camera.image) return;
    ctx.translate(320 + dx, 240 + dy);
    ctx.rotate(angle);
    ctx.drawImage(camera.image, -taille / 2, -taille / 2, taille, taille);
  }, 100);
  navigator.mediaDevices.getUserMedia = async () => {
    await new Promise((ok) => setTimeout(ok, camera.delai));
    if (camera.refus) throw new DOMException('Permission denied', 'NotAllowedError');
    const flux = toile.captureStream(10);
    camera.pistes.push(...flux.getTracks());
    return flux;
  };
};
/// Met une image devant cette caméra : le QR d'un autre téléphone, pris en photo. Rien, sans elle.
export const filmer = (page, image) =>
  page.evaluate(async (octets) => {
    window.__camera.image = octets && (await createImageBitmap(new Blob([Uint8Array.fromBase64(octets)])));
  }, image?.toString('base64'));
/// La photo d'un QR, d'après son dessin.
export async function photoDuDessin(navigateur, svg) {
  const page = await navigateur.newPage({ deviceScaleFactor: 2 });
  await page.setContent(`<div style="width: 244px; padding: 14px; background: #fff">${svg}</div>`);
  const photo = await page.locator('div').screenshot();
  await page.close();
  return photo;
}
