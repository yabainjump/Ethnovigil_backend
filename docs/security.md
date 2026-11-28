# Sécurité du référentiel scientifique

- Toutes les routes catalogue exigent un JWT; seul `admin` lance, interrompt, reprend et publie un import/paquet. `reviewer` examine les candidats; `collector` ne lit que les taxons validés.
- Les clés GBIF/NCBI/iNaturalist sont facultatives, backend seulement, non exposées dans les réponses ou logs.
- Les entrées sont bornées aux frontières; fichiers UI limités à 5 Mo, pagination à 100 entrées et requêtes fournisseurs avec timeout/backoff.
- Les erreurs externes sont réduites à un code sûr. Aucun contenu de réponse, secret, donnée personnelle ou observation n’est journalisé.
- Les médias téléchargés doivent être autorisés, contrôlés par taille/MIME/empreinte et stockés hors racine web. PostgreSQL ne stocke que les métadonnées.
- En production (ADR-0028), l’API est liée à `127.0.0.1` et n’est joignable que par le proxy Apache qui apporte TLS; le worker de calcul n’ouvre aucun port et PostgreSQL reste sur la boucle locale. Le dépôt, le `.env` (`chmod 600`), l’environnement Python et `MEDIA_STORAGE_PATH` vivent hors de la racine web, et les scripts de déploiement refusent de s’exécuter si ce n’est pas le cas.
- Le `.htaccess` de l’application n’autorise aucune origine tierce; `connect-src` ne contient que l’origine de l’API et `script-src` ajoute `'wasm-unsafe-eval'` pour RDKit.js, dont les SVG restent servis en `data:` dans une balise `<img>`. Les réponses de l’API sont en `no-store`, car elles peuvent porter des photographies et des paroles de répondants. Les deux origines de production doivent figurer dans `CORS_ORIGINS`, avec `https://localhost` pour l’application Android.
- La synchronisation sélective Android ne contient que des taxons validés et non sensibles; SQLite reste chiffré par SQLCipher. La synchronisation des enquêtes n’est pas modifiée.
