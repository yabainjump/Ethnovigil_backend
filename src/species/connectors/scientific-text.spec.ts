import { describe, expect, it } from 'vitest';
import { cleanScientificText } from './scientific-text.js';

describe('cleanScientificText', () => {
  it('retire la mise en forme échappée renvoyée par Europe PMC', () => {
    expect(cleanScientificText('Stress phenotyping of wild &lt;i&gt;Acacia senegal&lt;/i&gt; seedlings')).toBe(
      'Stress phenotyping of wild Acacia senegal seedlings',
    );
  });

  it('retire aussi la mise en forme brute', () => {
    expect(cleanScientificText('<i>In Vitro</i> Anthelmintic Activity')).toBe('In Vitro Anthelmintic Activity');
  });

  it('décode les entités nommées et numériques', () => {
    expect(cleanScientificText('Dose &amp; effet &#8212; 50&#xB5;g')).toBe('Dose & effet — 50µg');
  });

  it('ne mange pas un chevron qui n’est pas une balise', () => {
    expect(cleanScientificText('toxicité significative (p &lt; 0.05) pour n &gt; 30')).toBe(
      'toxicité significative (p < 0.05) pour n > 30',
    );
  });

  it('résiste à un double échappement', () => {
    expect(cleanScientificText('&amp;lt;i&amp;gt;Vernonia&amp;lt;/i&amp;gt; amygdalina')).toBe('Vernonia amygdalina');
  });

  it('normalise les espaces sans toucher aux mots', () => {
    expect(cleanScientificText(' Antidiabetic\n\tpotential   of  Zingiberaceae ')).toBe(
      'Antidiabetic potential of Zingiberaceae',
    );
  });

  it('recolle la ponctuation laissée seule par une balise retirée', () => {
    expect(cleanScientificText('Activity of <i>Piper nigrum</i>, <i>Albizia ferruginea</i> and others.')).toBe(
      'Activity of Piper nigrum, Albizia ferruginea and others.',
    );
    expect(cleanScientificText('glucose (<i>p</i> = 0.03)')).toBe('glucose (p = 0.03)');
  });

  it('ne recolle pas un chevron de comparaison à son nombre', () => {
    expect(cleanScientificText('p &lt; 0.05 et n &gt; 30')).toBe('p < 0.05 et n > 30');
  });

  it('ne change rien à un texte déjà propre', () => {
    const text = 'Hepatoprotective effect of Vernonia amygdalina leaf extract in Wistar rats';
    expect(cleanScientificText(text)).toBe(text);
  });

  it('accepte une valeur absente', () => {
    expect(cleanScientificText(undefined)).toBe('');
    expect(cleanScientificText(null)).toBe('');
  });

  it('remplace un point de code hors plage au lieu d’échouer', () => {
    expect(cleanScientificText('a&#x110000;b')).toBe('a b');
  });
});
