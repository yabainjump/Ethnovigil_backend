"""Client HTTP minimal pour les sources publiques (GBIF, PubChem, doi.org).

N'envoie que des données publiques (identifiants, noms scientifiques). Respecte un délai minimal par hôte
(PubChem : 5 requêtes/s au plus, on en fait 4), borne la taille des réponses et réessaie sur 429/503.
"""

from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

from . import VERSION

USER_AGENT = f'EthnoVigil-science/{VERSION} (research prototype)'
MAX_RESPONSE_BYTES = 2_000_000
MIN_INTERVAL = {'pubchem.ncbi.nlm.nih.gov': 0.25, 'api.gbif.org': 0.2, 'doi.org': 0.2}


class SourceUnavailable(RuntimeError):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


class NotFound(RuntimeError):
    pass


class HttpClient:
    def __init__(self, timeout: float = 30.0, retries: int = 2):
        self.timeout = timeout
        self.retries = retries
        self._last: dict[str, float] = {}

    def get_json(self, url: str) -> Any:
        host = urllib.parse.urlsplit(url).hostname or ''
        for attempt in range(self.retries + 1):
            wait = MIN_INTERVAL.get(host, 0.2) - (time.monotonic() - self._last.get(host, 0.0))
            if wait > 0:
                time.sleep(wait)
            self._last[host] = time.monotonic()
            request = urllib.request.Request(url, headers={'User-Agent': USER_AGENT, 'Accept': 'application/json'})
            try:
                with urllib.request.urlopen(request, timeout=self.timeout) as response:
                    body = response.read(MAX_RESPONSE_BYTES + 1)
                    if len(body) > MAX_RESPONSE_BYTES:
                        raise SourceUnavailable('response_too_large')
                    return json.loads(body.decode('utf-8'))
            except urllib.error.HTTPError as error:
                if error.code == 404:
                    raise NotFound(url) from None
                if error.code in (429, 500, 502, 503, 504) and attempt < self.retries:
                    time.sleep(2 ** attempt * 2)
                    continue
                raise SourceUnavailable(f'http_{error.code}') from None
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
                if attempt < self.retries:
                    time.sleep(2 ** attempt)
                    continue
                raise SourceUnavailable('network') from None
        raise SourceUnavailable('network')
