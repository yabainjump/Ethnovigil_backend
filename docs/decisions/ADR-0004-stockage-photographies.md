# ADR-0004 — Stockage privé des photographies

- Statut : accepté
- Date : 26 octobre 2026

## Décision

Sur Android, les octets sont copiés dans `Directory.Data` via Capacitor Filesystem; SQLite ne conserve que l’UUID, le chemin interne, le type, la taille, le SHA-256 et les métadonnées. Sur navigateur, les octets sont des `Blob` dans un store IndexedDB dédié. Les URL d’aperçu ne sont jamais persistées.

Une suppression passe d’abord à l’état `pending-deletion`, supprime le fichier, puis ses métadonnées. Un échec de suppression du fichier conserve la marque afin de permettre une reprise. Les entrées sont limitées aux images JPEG/PNG produites par Camera et à 12 Mo après traitement.

## Conséquences

Les médias ne sont pas téléversés au jalon 2. La copie utilise temporairement de la mémoire proportionnelle à l’image; les dimensions et la qualité sont bornées. La cohérence après arrêt brutal devra être validée sur appareil.
