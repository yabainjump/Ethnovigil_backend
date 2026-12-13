import { describe, expect, it } from 'vitest';
import {
  ImageCleaningError, MAX_IMAGE_BYTES, cleanImageForModel, remainingMetadata, sniffImageType,
} from './ai-photo-image.js';

/**
 * Point 5 de l'ADR-0035 : seuls les pixels partent. C'est la garantie centrale de J11, et le test ne se contente
 * pas de vérifier qu'une fonction a été appelée : il place une coordonnée GPS et un numéro de série d'appareil
 * dans les métadonnées, puis vérifie que ces chaînes **ne se trouvent plus nulle part** dans les octets envoyés.
 *
 * Les images sont construites ici plutôt que lues sur le disque : un test qui dépend d'une photo réelle dépend de
 * ce que cette photo contenait ce jour-là, et ne dit plus rien si on la remplace.
 */

const GPS = 'N 3.8480 E 11.5021';
const APPAREIL = 'SM-S9180-serie-0001';

/** Un segment JPEG : 0xFF, marqueur, longueur sur deux octets, contenu. */
function segment(marker: number, content: Buffer): Buffer {
  const header = Buffer.alloc(4);
  header.writeUInt8(0xff, 0);
  header.writeUInt8(marker, 1);
  header.writeUInt16BE(content.length + 2, 2);
  return Buffer.concat([header, content]);
}

/** Un JPEG structurellement valide, porteur d'un EXIF bavard, d'un JFIF et d'un commentaire. */
function jpegAvecMetadonnees(pixels = Buffer.from('PIXELS-JPEG')): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segment(0xe0, Buffer.from('JFIF\0\u0001\u0002')),                       // APP0
    segment(0xe1, Buffer.from(`Exif\0\0GPS ${GPS} Modele ${APPAREIL}`)),   // APP1 : EXIF, GPS, appareil
    segment(0xe2, Buffer.from('ICC_PROFILE\0profil couleur')),              // APP2
    segment(0xed, Buffer.from('Photoshop 3.0 vignette')),                   // APP13
    segment(0xfe, Buffer.from('commentaire libre')),                        // COM
    segment(0xdb, Buffer.from([0x00, ...Array.from({ length: 64 }, () => 0x10)])), // DQT
    segment(0xc0, Buffer.from([0x08, 0x00, 0x10, 0x00, 0x10, 0x01, 0x01, 0x11, 0x00])), // SOF0
    segment(0xc4, Buffer.from([0x00, 0x01, 0x02])),                         // DHT
    segment(0xda, Buffer.from([0x01, 0x01, 0x00, 0x00, 0x3f, 0x00])),       // SOS
    pixels,
    Buffer.from([0xff, 0xd9]),
  ]);
}

/** Un bloc PNG : longueur, nom, contenu, CRC (non vérifié par le nettoyeur, mais présent comme dans un vrai PNG). */
function bloc(name: string, content: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(content.length, 0);
  head.write(name, 4, 'latin1');
  return Buffer.concat([head, content, Buffer.from([0, 0, 0, 0])]);
}

function pngAvecMetadonnees(pixels = Buffer.from('PIXELS-PNG')): Buffer {
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloc('IHDR', Buffer.from([0, 0, 0, 16, 0, 0, 0, 16, 8, 2, 0, 0, 0])),
    bloc('eXIf', Buffer.from(`GPS ${GPS}`)),
    bloc('tEXt', Buffer.from(`Modele\0${APPAREIL}`)),
    bloc('tIME', Buffer.from([0x07, 0xea, 0x0c, 0x0d, 0x0a, 0x00, 0x00])),
    bloc('IDAT', pixels),
    bloc('IEND', Buffer.alloc(0)),
  ]);
}

describe('nettoyage d’une photo avant envoi au modèle', () => {
  it('fait disparaître la position et l’appareil d’un JPEG', () => {
    const propre = cleanImageForModel(jpegAvecMetadonnees());
    const octets = propre.bytes.toString('latin1');
    expect(octets).not.toContain(GPS);
    expect(octets).not.toContain(APPAREIL);
    expect(octets).not.toContain('Exif');
    expect(propre.mediaType).toBe('image/jpeg');
  });

  it('fait disparaître la position et l’appareil d’un PNG', () => {
    const propre = cleanImageForModel(pngAvecMetadonnees());
    const octets = propre.bytes.toString('latin1');
    expect(octets).not.toContain(GPS);
    expect(octets).not.toContain(APPAREIL);
    expect(octets).not.toContain('eXIf');
    expect(propre.mediaType).toBe('image/png');
  });

  it('garde les pixels, qui sont la seule chose à envoyer', () => {
    expect(cleanImageForModel(jpegAvecMetadonnees()).bytes.toString('latin1')).toContain('PIXELS-JPEG');
    expect(cleanImageForModel(pngAvecMetadonnees()).bytes.toString('latin1')).toContain('PIXELS-PNG');
  });

  it('nomme ce qu’il a retiré, sans jamais en rendre le contenu', () => {
    const jpeg = cleanImageForModel(jpegAvecMetadonnees());
    expect(jpeg.removed).toEqual(['APP0', 'APP1', 'APP2', 'APP13', 'COM']);
    expect(jpeg.removed.join(' ')).not.toContain(GPS);
    expect(cleanImageForModel(pngAvecMetadonnees()).removed).toEqual(['eXIf', 'tEXt', 'tIME']);
  });

  it('relit son propre résultat : rien de superflu n’y subsiste', () => {
    expect(remainingMetadata(cleanImageForModel(jpegAvecMetadonnees()).bytes)).toEqual([]);
    expect(remainingMetadata(cleanImageForModel(pngAvecMetadonnees()).bytes)).toEqual([]);
  });

  it('déduit le type des octets, et non de ce qu’on lui annonce', () => {
    expect(sniffImageType(jpegAvecMetadonnees())).toBe('image/jpeg');
    expect(sniffImageType(pngAvecMetadonnees())).toBe('image/png');
    expect(sniffImageType(Buffer.from('GIF89a et le reste'))).toBeNull();
    expect(sniffImageType(Buffer.alloc(0))).toBeNull();
  });

  it('refuse ce qui n’est pas une image qu’on sait nettoyer', () => {
    // Un format que le nettoyeur ne sait pas ouvrir ne doit jamais partir « tel quel » par défaut.
    expect(() => cleanImageForModel(Buffer.from('GIF89a'))).toThrow(ImageCleaningError);
    expect(() => cleanImageForModel(Buffer.from('%PDF-1.7'))).toThrow(ImageCleaningError);
    expect(() => cleanImageForModel(Buffer.alloc(0))).toThrow(ImageCleaningError);
  });

  it('refuse une image tronquée plutôt que d’en envoyer un morceau', () => {
    const jpeg = jpegAvecMetadonnees();
    expect(() => cleanImageForModel(jpeg.subarray(0, 12))).toThrow(ImageCleaningError);
    const png = pngAvecMetadonnees();
    expect(() => cleanImageForModel(png.subarray(0, png.length - 12))).toThrow(ImageCleaningError);
  });

  it('refuse une image trop lourde, au lieu de la couper', () => {
    const enorme = jpegAvecMetadonnees(Buffer.alloc(MAX_IMAGE_BYTES + 1, 0x41));
    expect(() => cleanImageForModel(enorme)).toThrow(/image_too_large/);
  });

  it('n’est pas troublé par le remplissage entre deux segments', () => {
    // Des 0xFF consécutifs avant un marqueur sont légitimes ; un nettoyeur qui s'y perd rejetterait de vraies photos.
    const base = jpegAvecMetadonnees();
    const avecRemplissage = Buffer.concat([base.subarray(0, 2), Buffer.from([0xff, 0xff]), base.subarray(2)]);
    const propre = cleanImageForModel(avecRemplissage);
    expect(propre.bytes.toString('latin1')).toContain('PIXELS-JPEG');
    expect(propre.bytes.toString('latin1')).not.toContain(GPS);
  });
});
