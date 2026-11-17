# ADR-0015 — Revue groupée bornée des candidats scientifiques

- Statut : accepté
- Date : 2026-11-02

## Contexte

Un lot scientifique peut contenir plusieurs centaines de candidats. Une file non paginée et une requête HTTP par décision rendent la revue difficile, sans pour autant autoriser une publication automatique.

## Décision

La file de revue est paginée côté serveur et filtrable par lot et par état. Les rôles `reviewer` et `admin` peuvent déclencher une acceptation groupée explicitement confirmée et motivée pour un lot précis.

Cette action traite au maximum 500 candidats `pending` par transaction. Elle exclut les candidats ambigus et les erreurs, conserve une décision et un événement d’audit par candidat, puis crée un taxon `draft` ou relie le candidat à un taxon existant. Elle ne valide ni ne publie jamais une espèce, une image, une source ou une assertion.

## Conséquences

- L’interface affiche les compteurs réels, 20 candidats par page et des filtres d’état.
- Une justification commune est obligatoire avant toute acceptation groupée.
- Au-delà de 500 correspondances exactes, l’action est répétée explicitement; la réponse indique le nombre restant.
- Une erreur transactionnelle annule le groupe courant; aucune mutation partielle du groupe n’est conservée.
- La revue individuelle demeure obligatoire pour tout candidat ambigu.
