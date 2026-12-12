/**
 * Déduit un prénom et un nom du nom affiché fourni à `npm run user:create`. Le
 * formulaire de profil exige les deux : sans eux, un compte créé en ligne de commande
 * ouvre l'écran avec deux champs obligatoires vides. Un nom en un seul mot laisse le
 * nom de famille vide, à compléter par la personne elle-même : mieux vaut un champ à
 * remplir qu'une donnée inventée.
 */
export function splitDisplayName(displayName: string): { givenName: string; familyName: string } {
  const words = displayName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { givenName: '', familyName: '' };
  if (words.length === 1) return { givenName: words[0].slice(0, 80), familyName: '' };
  return {
    givenName: words.slice(0, -1).join(' ').slice(0, 80),
    familyName: words[words.length - 1].slice(0, 80),
  };
}
