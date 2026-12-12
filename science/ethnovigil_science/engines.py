"""Table des moteurs d'analyse, par type de job (ADR-0022)."""

from __future__ import annotations

from .phytochemistry import run_manual_metabolite, run_phytochemistry
from .references import run_reference_check
from .toxicity import run_toxicity_import

ENGINES = {
    'phytochemistry': run_phytochemistry,
    'manual_metabolite': run_manual_metabolite,
    'toxicity_import': run_toxicity_import,
    'reference_check': run_reference_check,
}
