"""Worker des analyses in silico : prend les jobs PostgreSQL un par un (FOR UPDATE SKIP LOCKED), sans port réseau.

    python -m ethnovigil_science.worker            # boucle
    python -m ethnovigil_science.worker --once     # traite au plus un job puis s'arrête

Les résultats d'une analyse sont écrits dans une seule transaction ; une annulation ou une erreur l'annule entièrement.
Le suivi (battement, annulation demandée) passe par une seconde connexion en autocommit. Un job dont le worker a
disparu (battement de plus de 10 minutes) est remis en file, au plus 3 tentatives.
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import signal
import socket
import sys
import time
from typing import Any

from .db import connect
from .http import HttpClient
from .analysis import AnalysisError, Cancelled
from .engines import ENGINES

LOG = logging.getLogger('ethnovigil_science.worker')
STALE_MINUTES = 10
MAX_ATTEMPTS = 3
_stop = False


def _request_stop(*_: Any) -> None:
    global _stop
    _stop = True


def recover_stale(control) -> int:
    rows = control.execute(
        f"""UPDATE insilico_analyses SET
              status = CASE WHEN attempts >= {MAX_ATTEMPTS} THEN 'failed' ELSE 'pending' END,
              error_code = CASE WHEN attempts >= {MAX_ATTEMPTS} THEN 'worker_lost' ELSE error_code END,
              safe_message = CASE WHEN attempts >= {MAX_ATTEMPTS} THEN 'Le calcul a été interrompu à plusieurs reprises.' ELSE safe_message END,
              finished_at = CASE WHEN attempts >= {MAX_ATTEMPTS} THEN now() ELSE NULL END, worker_id = NULL
            WHERE status = 'running' AND heartbeat_at < now() - interval '{STALE_MINUTES} minutes' RETURNING id""").fetchall()
    return len(rows)


def claim(control, worker_id: str) -> dict[str, Any] | None:
    row = control.execute(
        """UPDATE insilico_analyses SET status = 'running', started_at = coalesce(started_at, now()), heartbeat_at = now(),
             worker_id = %s, attempts = attempts + 1
           WHERE id = (SELECT id FROM insilico_analyses WHERE status = 'pending' AND NOT cancel_requested
                       ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
           RETURNING id, kind, species_id, requested_by, parameters""", (worker_id,)).fetchone()
    if not row:
        return None
    return {'id': str(row[0]), 'kind': row[1], 'species_id': str(row[2]), 'requested_by': str(row[3]), 'parameters': row[4] or {}}


def _finish(control, analysis_id: str, status: str, **fields: Any) -> None:
    control.execute(
        """UPDATE insilico_analyses SET status = %s, finished_at = CASE WHEN %s IN ('completed','failed','cancelled','awaiting_validation') THEN now() END,
             heartbeat_at = now(), error_code = %s, safe_message = %s,
             result_summary = coalesce(%s::jsonb, result_summary), input_sha256 = coalesce(%s, input_sha256),
             tool_versions = coalesce(%s::jsonb, tool_versions), parameters = coalesce(%s::jsonb, parameters),
             progress = jsonb_build_object('step', 'done')
           WHERE id = %s""",
        (status, status, fields.get('error_code'), fields.get('safe_message'), _json(fields.get('summary')), fields.get('input_sha256'),
         _json(fields.get('tool_versions')), _json(fields.get('parameters')), analysis_id))


def _json(value: Any) -> str | None:
    return None if value is None else json.dumps(value, ensure_ascii=False)


def process(analysis: dict[str, Any], work, control, http: HttpClient) -> str:
    """Exécute une analyse déjà prise ; `work` porte la transaction de résultats, `control` le suivi."""
    engine = ENGINES.get(analysis['kind'])

    def check_cancel(done: int) -> None:
        row = control.execute(
            "UPDATE insilico_analyses SET heartbeat_at = now(), progress = jsonb_build_object('step', 'running', 'processed', %s::int) "
            'WHERE id = %s RETURNING cancel_requested', (done, analysis['id'])).fetchone()
        if not row or row[0] or _stop:
            raise Cancelled()

    if engine is None:
        _finish(control, analysis['id'], 'failed', error_code='unknown_kind', safe_message="Type d'analyse inconnu.")
        return 'failed'
    try:
        with work.transaction():
            outcome = engine(work, analysis, http, check_cancel)
            # Le statut final est écrit dans la même transaction que les résultats : l'interface ne voit jamais
            # « en attente de validation » sans les preuves correspondantes.
            work.execute(
                """UPDATE insilico_analyses SET status = %s, finished_at = now(), heartbeat_at = now(), result_summary = %s::jsonb,
                     input_sha256 = %s, tool_versions = %s::jsonb, parameters = parameters || jsonb_build_object('resolved', %s::jsonb),
                     progress = jsonb_build_object('step', 'done'), error_code = NULL, safe_message = NULL
                   WHERE id = %s""",
                (outcome.status, _json(outcome.summary), outcome.input_sha256, _json(outcome.tool_versions), _json(outcome.parameters),
                 analysis['id']))
        return outcome.status
    except Cancelled:
        if _stop:
            control.execute("UPDATE insilico_analyses SET status = 'pending', worker_id = NULL WHERE id = %s", (analysis['id'],))
            return 'pending'
        _finish(control, analysis['id'], 'cancelled', safe_message='Analyse annulée ; aucun résultat conservé.')
        return 'cancelled'
    except AnalysisError as error:
        _finish(control, analysis['id'], 'failed', error_code=error.code, safe_message=error.message)
        return 'failed'
    except Exception as error:  # noqa: BLE001 — journalise le type seulement, jamais de contenu
        LOG.error('analysis %s failed: %s', analysis['id'], type(error).__name__)
        _finish(control, analysis['id'], 'failed', error_code='internal_error', safe_message='Erreur interne du programme de calcul.')
        return 'failed'


def run(once: bool, poll_seconds: float) -> int:
    signal.signal(signal.SIGINT, _request_stop)
    signal.signal(signal.SIGTERM, _request_stop)
    worker_id = f'{socket.gethostname()}:{os.getpid()}'[:120]
    http = HttpClient()
    with connect(autocommit=True) as control, connect(autocommit=False) as work:
        work.autocommit = True  # les transactions sont ouvertes explicitement par process()
        while not _stop:
            recovered = recover_stale(control)
            if recovered:
                LOG.warning('%s stale analyses requeued', recovered)
            analysis = claim(control, worker_id)
            if analysis:
                status = process(analysis, work, control, http)
                LOG.info('analysis %s (%s): %s', analysis['id'], analysis['kind'], status)
                if once:
                    return 0
                continue
            if once:
                return 0
            time.sleep(poll_seconds)
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description='Worker des analyses in silico EthnoVigil.')
    parser.add_argument('--once', action='store_true', help='traite au plus un job puis s’arrête')
    parser.add_argument('--poll', type=float, default=5.0, help='intervalle d’attente sans job, en secondes')
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
    return run(args.once, max(1.0, args.poll))


if __name__ == '__main__':
    sys.exit(main())
