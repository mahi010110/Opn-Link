// Ce que répond un serveur du registre public (OpenTimestamps), écrit ici : les scénarios et les
// captures jouent le registre sans quitter la machine.

const nombre = (n) => (n < 128 ? [n] : [(n & 127) | 128, ...nombre(n >> 7)]);
const attestation = (sorte, contenu) => [0, ...Buffer.from(sorte, 'hex'), ...nombre(contenu.length), ...contenu];

/// Sa réponse à un dépôt : quatre octets derrière l'empreinte, un SHA-256, et la promesse de l'inscrire.
export const promesse = (adresse) => [0xf0, 4, ...Buffer.from('pair'), 8, ...attestation('83dfe30d2ef90c8e', [...nombre(adresse.length), ...Buffer.from(adresse)])];
/// La suite de la preuve, une fois l'empreinte dans un bloc : quatre octets devant, deux SHA-256, et le
/// bloc.
export const suite = (bloc) => [0xf1, 4, ...Buffer.from('bloc'), 8, 8, ...attestation('0588960d73d71901', nombre(bloc))];
