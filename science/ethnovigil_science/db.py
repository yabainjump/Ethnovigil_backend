"""Connexion PostgreSQL (psycopg 3)."""

from __future__ import annotations

import psycopg

from .config import database_schema, database_url


def connect(autocommit: bool = False) -> psycopg.Connection:
    schema = database_schema()
    options = f'-c search_path={schema}' if schema else None
    return psycopg.connect(database_url(), autocommit=autocommit, options=options, application_name='ethnovigil-science')
