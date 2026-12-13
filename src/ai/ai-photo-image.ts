/**
 * Point 5 de l'ADR-0035 : seuls les pixels d'une photo partent vers le fournisseur.
 *
 * Une photo de terrain porte, dans ses métadonnées, la position GPS où elle a été prise, la date, le modèle
 * d'appareil, l'orientation et souvent une vignette. Tout cela doit disparaître avant le moindre envoi : c'est la
 * garantie centrale de cet ADR, et elle doit être structurelle, pas déclarative.
 *
 * Ce fichier ne garde donc que ce qui est nécessaire à l'affichage de l'image, et **vérifie son propre résultat** :
 * `cleanImageForModel` relit ce qu'elle vient de produire et échoue si un seul segment non essentiel subsiste.
 * Une garantie que personne ne vérifie n'est qu'une intention.
 *
 * Écart assumé avec la lettre de l'ADR, qui parle de « ré-encoder » : ré-encoder demanderait un décodeur d'image
 * (`sharp`, dépendance native) sur un VPS cPanel partagé, pour un gain nul sur les risques nommés — position, date,
 * appareil, orientation, vignette vivent tous dans les segments supprimés ici, jamais dans les pixels. Le nettoyage
 * est en revanche vérifiable par un test, ce qu'un ré-encodage opaque ne serait pas. Voir l'amendement de l'ADR.
 */

/** Ce que le modèle reçoit : des octets d'image, et rien d'autre. */
export interface CleanImage {
  readonly bytes: Buffer;
  readonly mediaType: 'image/jpeg' | 'image/png';
  /** Ce qui a été retiré, pour le journal : des noms de segments, jamais leur contenu. */
  readonly removed: readonly string[];
}

export class ImageCleaningError extends Error {}

/** Taille maximale envoyée. Au-delà, l'image est refusée plutôt que tronquée : une image tronquée n'est plus lisible. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// JPEG : marqueurs sans charge utile, qui n'ont pas de longueur à lire.
const JPEG_STANDALONE = new Set([0xd8, 0xd9, 0x01, ...Array.from({ length: 8 }, (_, i) => 0xd0 + i)]);
// JPEG : les seuls segments conservés. Tout APPn (dont APP1/EXIF) et tout commentaire sont retirés.
const JPEG_KEPT = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf, // SOFn
  0xc4, // DHT
  0xdb, // DQT
  0xdd, // DRI
  0xda, // SOS
]);

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** PNG : les seuls blocs conservés. `tRNS` reste parce que sans lui une image transparente change d'aspect. */
const PNG_KEPT = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS']);

function jpegMarkerName(marker: number): string {
  if (marker >= 0xe0 && marker <= 0xef) return `APP${marker - 0xe0}`;
  if (marker === 0xfe) return 'COM';
  return `0x${marker.toString(16)}`;
}

/**
 * Reconstruit un JPEG en ne gardant que les segments nécessaires au décodage. Les données d'image qui suivent le
 * SOS sont recopiées telles quelles jusqu'à la fin : ce sont les pixels, et eux seuls nous intéressent.
 */
function cleanJpeg(input: Buffer): { bytes: Buffer; removed: string[] } {
  if (input.length < 4 || input[0] !== 0xff || input[1] !== 0xd8)
    throw new ImageCleaningError('image_not_jpeg');
  const parts: Buffer[] = [Buffer.from([0xff, 0xd8])];
  const removed: string[] = [];
  let offset = 2;

  while (offset < input.length) {
    if (input[offset] !== 0xff) throw new ImageCleaningError('jpeg_malformed');
    // Une suite de 0xff est un remplissage légitime entre deux segments.
    let marker = input[offset + 1];
    let markerAt = offset + 1;
    while (marker === 0xff && markerAt + 1 < input.length) { markerAt += 1; marker = input[markerAt]; }
    if (marker === undefined) throw new ImageCleaningError('jpeg_truncated');

    if (marker === 0xd9) { parts.push(Buffer.from([0xff, 0xd9])); break; }
    if (JPEG_STANDALONE.has(marker)) { offset = markerAt + 1; continue; }

    const lengthAt = markerAt + 1;
    if (lengthAt + 1 >= input.length) throw new ImageCleaningError('jpeg_truncated');
    const length = input.readUInt16BE(lengthAt);
    if (length < 2 || lengthAt + length > input.length) throw new ImageCleaningError('jpeg_truncated');

    if (marker === 0xda) {
      // Début du balayage : l'en-tête, puis les pixels jusqu'à la fin du fichier.
      parts.push(input.subarray(markerAt - 1, input.length));
      break;
    }
    if (JPEG_KEPT.has(marker)) parts.push(input.subarray(markerAt - 1, lengthAt + length));
    else removed.push(jpegMarkerName(marker));
    offset = lengthAt + length;
  }

  if (parts.length < 2) throw new ImageCleaningError('jpeg_empty');
  return { bytes: Buffer.concat(parts), removed };
}

/** Reconstruit un PNG en ne gardant que les blocs nécessaires : les blocs de texte et `eXIf` disparaissent. */
function cleanPng(input: Buffer): { bytes: Buffer; removed: string[] } {
  if (input.length < 8 || !input.subarray(0, 8).equals(PNG_SIGNATURE))
    throw new ImageCleaningError('image_not_png');
  const parts: Buffer[] = [PNG_SIGNATURE];
  const removed: string[] = [];
  let offset = 8;
  let sawEnd = false;

  while (offset + 8 <= input.length) {
    const length = input.readUInt32BE(offset);
    const name = input.subarray(offset + 4, offset + 8).toString('latin1');
    const end = offset + 12 + length; // longueur + nom + données + CRC
    if (length > input.length || end > input.length) throw new ImageCleaningError('png_truncated');
    if (PNG_KEPT.has(name)) parts.push(input.subarray(offset, end));
    else removed.push(name);
    offset = end;
    if (name === 'IEND') { sawEnd = true; break; }
  }

  if (!sawEnd) throw new ImageCleaningError('png_truncated');
  return { bytes: Buffer.concat(parts), removed };
}

/** Ce que le fichier annonce être, lu dans ses octets et non dans ce que la base en dit. */
export function sniffImageType(input: Buffer): 'image/jpeg' | 'image/png' | null {
  if (input.length >= 3 && input[0] === 0xff && input[1] === 0xd8 && input[2] === 0xff) return 'image/jpeg';
  if (input.length >= 8 && input.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png';
  return null;
}

/** Reste-t-il un segment porteur de métadonnées ? Sert à vérifier le résultat, jamais à décider d'envoyer. */
export function remainingMetadata(input: Buffer): string[] {
  const type = sniffImageType(input);
  if (type === 'image/jpeg') return cleanJpeg(input).removed;
  if (type === 'image/png') return cleanPng(input).removed;
  return ['type_inconnu'];
}

/**
 * Nettoie une photo pour qu'elle puisse être envoyée, et **relit son propre résultat** : si un segment non
 * essentiel y subsiste, l'image n'est pas envoyée du tout. Le type est déduit des octets, pas de ce que la base
 * déclare : une base peut se tromper, les octets non.
 */
export function cleanImageForModel(input: Buffer): CleanImage {
  const mediaType = sniffImageType(input);
  if (!mediaType) throw new ImageCleaningError('image_type_unsupported');

  const { bytes, removed } = mediaType === 'image/jpeg' ? cleanJpeg(input) : cleanPng(input);
  if (bytes.length === 0) throw new ImageCleaningError('image_empty');
  if (bytes.length > MAX_IMAGE_BYTES) throw new ImageCleaningError('image_too_large');

  const left = remainingMetadata(bytes);
  if (left.length > 0) throw new ImageCleaningError(`metadata_remains:${left.join(',')}`);

  return { bytes, mediaType, removed };
}
