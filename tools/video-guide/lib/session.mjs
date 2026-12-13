// Fabrique la session que l'application attend dans `sessionStorage`, en passant par l'API
// de démonstration. Les mots de passe viennent de l'environnement : rien n'est écrit en dur ici.
const API = process.env['EVG_API'] ?? 'http://127.0.0.1:3000/api';

async function json(url, token) {
  const response = await fetch(url, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
  if (!response.ok) throw new Error(`${url} → ${response.status}`);
  return response.json();
}

/** `{ accessToken, user, profile }`, dans la forme exacte lue par `SessionStorageService`. */
export async function mintSession(identifier, password) {
  const response = await fetch(`${API}/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  if (!response.ok) throw new Error(`Connexion refusée pour ${identifier} (${response.status})`);
  const { accessToken } = await response.json();
  const [user, profile] = await Promise.all([
    json(`${API}/v1/auth/me`, accessToken),
    json(`${API}/v1/users/me/profile`, accessToken),
  ]);
  return { accessToken, user, profile };
}
