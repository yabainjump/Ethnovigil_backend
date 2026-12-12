"""Vérification des références d'une plante (J9 redéfini, ADR-0033).

Une relation plante–métabolite porte un DOI ou, à défaut, un identifiant Wikidata. Le DOI d'une saisie manuelle est
contrôlé au moment de la saisie ; celui d'une relation importée de LOTUS ne l'a jamais été. Ce moteur demande à
doi.org si chaque DOI non encore contrôlé se résout, par lots bornés.

Trois règles, posées par l'ADR :

- un lien introuvable **n'écarte jamais la relation** et ne change pas son rang : il est signalé au réviseur, qui
  décide. doi.org peut être en panne, et une panne n'est pas un verdict sur un article ;
- une référence sans DOI n'est pas un échec : son lien Wikidata reste ouvrable, elle est simplement comptée à part ;
- rien n'est inventé : une réponse que l'on ne comprend pas laisse la relation non vérifiée.
"""

from __future__ import annotations

import urllib.parse
from typing import Any, Callable

from .analysis import AnalysisError, Outcome, fingerprint, load_species, tool_versions
from .http import HttpClient, NotFound, SourceUnavailable
from .phytochemistry import normalize_doi

#: Au-delà, le job s'arrête et rend la main : il sera relancé pour la suite. Le réviseur voit l'avancement.
MAX_PER_RUN = 300
#: Échecs consécutifs du service à partir desquels on arrête : doi.org est en panne, insister n'apprend rien.
MAX_CONSECUTIVE_FAILURES = 5


def _unchecked(conn, species_id: str, limit: int) -> list[dict[str, Any]]:
    rows = conn.execute(
        """SELECT id, reference_doi, reference_wikidata FROM species_metabolite_evidence
           WHERE species_id = %s AND reference_checked = false AND review_status <> 'rejected'
           ORDER BY created_at LIMIT %s""", (species_id, limit)).fetchall()
    return [{'id': str(row[0]), 'doi': row[1], 'wikidata': row[2]} for row in rows]


def _resolves(http: HttpClient, doi: str) -> bool | None:
    """Vrai si doi.org connaît ce DOI, faux s'il ne le connaît pas, None si le service n'a pas répondu."""
    try:
        handle = http.get_json(f'https://doi.org/api/handles/{urllib.parse.quote(doi, safe="/")}')
    except NotFound:
        return False
    except SourceUnavailable:
        return None
    code = handle.get('responseCode')
    if code == 1:
        return True
    # 100 : « handle not found ». Tout autre code est une réponse que l'on ne sait pas interpréter.
    return False if code == 100 else None


def run_reference_check(conn, analysis: dict[str, Any], http: HttpClient, check_cancel: Callable[[int], None]) -> Outcome:
    species = load_species(conn, analysis['species_id'])
    if http is None:
        raise AnalysisError('http_unavailable', "La vérification des liens demande un accès réseau.")
    pending = _unchecked(conn, species['id'], MAX_PER_RUN)
    stats = {'examined': len(pending), 'resolved': 0, 'notFound': 0, 'unavailable': 0, 'withoutDoi': 0, 'remaining': 0}
    failures = 0
    for index, item in enumerate(pending):
        check_cancel(index)
        doi = normalize_doi(item['doi'])
        if not doi:
            # Référence sans DOI exploitable : son lien Wikidata reste ouvrable, et elle n'est pas comptée en échec.
            stats['withoutDoi'] += 1
            continue
        outcome = _resolves(http, doi)
        if outcome is None:
            stats['unavailable'] += 1
            failures += 1
            if failures >= MAX_CONSECUTIVE_FAILURES:
                break
            continue
        failures = 0
        conn.execute(
            """UPDATE species_metabolite_evidence
               SET reference_checked = true, reference_checked_at = now(), reference_check_result = %s
               WHERE id = %s""", ('resolved' if outcome else 'not_found', item['id']))
        stats['resolved' if outcome else 'notFound'] += 1
    stats['remaining'] = int(conn.execute(
        """SELECT count(*) FROM species_metabolite_evidence
           WHERE species_id = %s AND reference_checked = false AND review_status <> 'rejected'""",
        (species['id'],)).fetchone()[0])
    resolved = {'speciesId': species['id'], 'maxPerRun': MAX_PER_RUN}
    return Outcome('completed', stats, fingerprint(resolved), tool_versions(), resolved)
