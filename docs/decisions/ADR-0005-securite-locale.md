# ADR-0005 — Politique de sécurité locale

- Statut : accepté
- Date : 26 octobre 2026

## Décision

SQLCipher protège la base Android au repos avec un secret non codé en dur. Les fichiers restent dans le répertoire privé de l’application, la sauvegarde Android et le trafic clair sont désactivés, et les permissions caméra/GPS sont demandées au moment de l’usage. Les répondants sont référencés par pseudonyme; l’interface rappelle de minimiser les données personnelles.

La journalisation native Capacitor est désactivée, y compris dans les APK de diagnostic, afin que les paramètres SQL et les contenus collectés ne soient jamais écrits dans Logcat.

IndexedDB ne reçoit pas de chiffrement applicatif au jalon 2 : sa sécurité dépend du profil navigateur et du système. Aucune localisation ou photographie n’est envoyée à un service public.

## Conséquences

Le chiffrement au repos ne remplace pas l’authentification ni le verrouillage d’écran. Il n’existe encore ni sauvegarde chiffrée, ni récupération, ni révocation hors ligne. Ces sujets sont requis avant une collecte réelle à grande échelle ou une synchronisation.
