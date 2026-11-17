# Sécurité du référentiel scientifique

- Toutes les routes catalogue exigent un JWT; seul `admin` lance, interrompt, reprend et publie un import/paquet. `reviewer` examine les candidats; `collector` ne lit que les taxons validés.
- Les clés GBIF/NCBI/iNaturalist sont facultatives, backend seulement, non exposées dans les réponses ou logs.
- Les entrées sont bornées aux frontières; fichiers UI limités à 5 Mo, pagination à 100 entrées et requêtes fournisseurs avec timeout/backoff.
- Les erreurs externes sont réduites à un code sûr. Aucun contenu de réponse, secret, donnée personnelle ou observation n’est journalisé.
- Les médias téléchargés doivent être autorisés, contrôlés par taille/MIME/empreinte et stockés hors racine web. PostgreSQL ne stocke que les métadonnées.
- La synchronisation sélective Android ne contient que des taxons validés et non sensibles; SQLite reste chiffré par SQLCipher. La synchronisation des enquêtes n’est pas modifiée.
