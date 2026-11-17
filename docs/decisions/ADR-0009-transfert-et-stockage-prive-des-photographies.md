# ADR-0009 — Transfert et stockage privé des photographies

- Statut : accepté
- Date : 29 octobre 2026

## Décision

J3.3 sépare l’enregistrement idempotent des métadonnées et l’envoi binaire du contenu. Le client conserve l’UUID local, enregistre les métadonnées par JSON, puis envoie le JPEG ou PNG sur une route dédiée. Comme une photo est limitée à 12 Mo, une reprise recommence le fichier complet sous le même UUID; aucun protocole par fragments n’est ajouté à cette taille.

Le backend écrit dans un fichier temporaire privé avec des permissions restrictives, vérifie type déclaré, signature binaire, taille et SHA-256, puis effectue un renommage atomique. PostgreSQL conserve les métadonnées et une clé d’objet relative, jamais les octets. Le répertoire est fourni par `MEDIA_STORAGE_PATH`, hors racine web et hors Git. Le téléchargement et la suppression passent exclusivement par des routes authentifiées appliquant propriété et rôle.

IndexedDB et SQLite/SQLCipher conservent l’original local et un état `pending`, `uploading`, `uploaded` ou `error`, avec compteur, prochaine tentative et code d’erreur non sensible. Le moteur traite les médias après la synchronisation de l’observation, séquentiellement pour borner la mémoire, avec le même backoff plafonné. Une suppression distante confirmée précède la suppression de l’original local déjà transféré.

## Conséquences

Un transfert interrompu peut renvoyer tout le fichier, mais l’UUID et les métadonnées immuables empêchent les doublons. Un fichier absent ou altéré reste en erreur locale et n’est jamais marqué transféré. Les originaux ne sont pas purgés après succès. Une évolution vers un stockage objet ou un protocole multipart ne sera nécessaire que si la limite de taille augmente ou si les conditions réseau l’exigent.
