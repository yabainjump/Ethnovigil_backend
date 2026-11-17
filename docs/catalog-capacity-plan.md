# Plan de capacité du catalogue

Mesure du 31 octobre 2026 sur PostgreSQL local, table temporaire isolée, métadonnées synthétiques détruites à la fermeture :

| Lignes | Insertion | Recherche partielle, 30 résultats | Dernière page, 30 résultats | Taille table + index |
|---:|---:|---:|---:|---:|
| 100 | 10,27 ms | 2,76 ms | 1,97 ms | 81 920 octets |
| 1 000 | 19,09 ms | 2,85 ms | 5,29 ms | 270 336 octets |
| 10 000 | 210,23 ms | 10,35 ms | 54,65 ms | 2 179 072 octets |

Ces chiffres valident uniquement le palier métadonnées local; ils ne promettent pas un stockage illimité. L’OFFSET profond devient visible à 10 000 et devra être remplacé par un curseur si les mesures de production l’exigent. Les médias dominent la capacité : ils nécessitent quotas, stockage privé, miniatures, sauvegarde et suivi séparé.

Avant chaque montée en charge : mesurer temps d’import/recherche, mémoire du worker, taille PostgreSQL, stockage média, coût du paquet Android, sauvegarde et restauration. Les paliers suivants sont 100, 1 000 puis 10 000 après validation du précédent; aucune importation massive automatique.
