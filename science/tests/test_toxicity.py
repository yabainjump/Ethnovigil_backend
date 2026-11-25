"""Lecture d'un fichier de résultats de prédiction toxicologique (J8).

Le fichier d'exemple porte des valeurs **fictives** : il sert à vérifier la lecture du format, jamais à documenter
la toxicité d'une molécule. Voir `fixtures/README.md`.
"""

import pytest

from ethnovigil_science.toxicity import UnreadableResults, fold, load_profiles, match_input, parse_results

QUERCETIN = 'C1=CC(=C(C=C1C2=C(C(=O)C3=C(C=C(C=C3O2)O)O)O)O)O'
QUERCETIN_KEY = 'REFJWTPEDVJJIY-UHFFFAOYSA-N'
LUTEOLIN = 'C1=CC(=C(C=C1C2=CC(=O)C3=C(C=C(C=C3O2)O)O)O)O'


@pytest.fixture(scope='session')
def profile():
    return load_profiles()['protox3']


@pytest.fixture
def molecules():
    return [{'id': 'm-quercetin', 'inchikey': QUERCETIN_KEY, 'name': 'Quercetin', 'submitted_smiles': QUERCETIN}]


@pytest.fixture
def example(fixtures_dir):
    return (fixtures_dir / 'toxicity_results_example.csv').read_bytes()


def test_reads_each_endpoint_without_inventing_anything(example, molecules, profile):
    report = parse_results(example, molecules, profile, 'ProTox 3.0')
    by_key = {prediction.endpoint_key: prediction for prediction in report.predictions}

    # Toxicité aiguë : la valeur et son unité viennent du fichier.
    assert by_key['ld50'].category == 'acute'
    assert (by_key['ld50'].outcome, by_key['ld50'].numeric_value, by_key['ld50'].unit) == ('value', 1234.0, 'mg/kg')
    assert by_key['ld50'].probability == pytest.approx(0.67)  # 67 % ramené à une fraction

    # Modèles binaires : actif ou inactif, jamais une valeur inventée.
    assert (by_key['hepatotoxicity'].category, by_key['hepatotoxicity'].outcome) == ('organ', 'inactive')
    assert by_key['nephrotoxicity'].outcome == 'active'
    assert by_key['mutagenicity'].category == 'endpoint'
    assert by_key['cyp3a4'].category == 'metabolism'
    assert by_key['nr-ar'].category == 'pathway'

    # Confiance absente du fichier : reste nulle, aucun défaut.
    assert by_key['cytotoxicity'].outcome == 'inactive'
    assert by_key['cytotoxicity'].probability is None
    assert by_key['cytotoxicity'].numeric_value is None
    assert by_key['cytotoxicity'].class_label is None

    # La classe de toxicité reste un libellé, pas un nombre interprété.
    assert by_key['predicted toxicity class'].outcome == 'class'
    assert by_key['predicted toxicity class'].numeric_value is None

    # La ligne d'origine est conservée telle quelle.
    assert by_key['mutagenicity'].raw_row['Target'] == 'Mutagenicity'


def test_counts_what_it_refuses(example, molecules, profile):
    report = parse_results(example, molecules, profile, 'ProTox 3.0')
    assert report.rows == 13
    assert len(report.predictions) == 10
    assert report.duplicate_rows == 1  # seconde ligne Hepatotoxicity, contradictoire : la première fait foi
    assert report.skipped_rows == 2  # éthanol absent du lot, et une ligne sans cible
    assert report.unmatched_inputs == ['CCO']
    # La même molécule écrite autrement a bien été reconnue : sa ligne Immunotoxicity est retenue.
    assert any(p.endpoint_key == 'immunotoxicity' for p in report.predictions)
    assert report.matched_molecules == {'m-quercetin'}
    # La valeur contradictoire de la ligne dupliquée n'a pas écrasé la première.
    assert next(p for p in report.predictions if p.endpoint_key == 'hepatotoxicity').outcome == 'inactive'


def test_matching_uses_the_structure_not_the_text(molecules, profile):
    index = {fold(QUERCETIN_KEY): 'm-quercetin'}
    # Écriture différente de la même molécule : RDKit la reconnaît.
    assert match_input('O=c1c(O)c(-c2ccc(O)c(O)c2)oc2cc(O)cc(O)c12', index) == 'm-quercetin'
    assert match_input(LUTEOLIN, index) is None
    assert match_input('pas une structure', index) is None
    assert match_input('', index) is None


def test_name_and_semicolon_file(molecules, profile):
    content = 'input;type;Target;Prediction;Probability\nQuercetin;toxicity model;Mutagenicity;active;0,72\n'.encode('utf-8')
    report = parse_results(content, molecules, profile, 'ProTox 3.0')
    assert len(report.predictions) == 1
    assert report.predictions[0].outcome == 'active'
    assert report.predictions[0].probability == pytest.approx(0.72)  # virgule décimale acceptée


@pytest.mark.parametrize('content, code', [
    (b'', 'no_header'),
    (b'a,b,c\n1,2,3\n', 'missing_columns:input,target,prediction'),
    (b'input,Target,Prediction\n', 'empty_file'),
])
def test_unreadable_files_are_refused_not_guessed(content, code, molecules, profile):
    with pytest.raises(UnreadableResults) as error:
        parse_results(content, molecules, profile, 'ProTox 3.0')
    assert error.value.code == code


def test_skips_comment_lines_before_the_header(molecules, profile):
    content = '\n'.join(['# fichier produit par un outil', '', 'input,type,Target,Prediction,Probability',
                         QUERCETIN + ',toxicity model,Mutagenicity,1,0.72', '']).encode('utf-8')
    report = parse_results(content, molecules, profile, 'ProTox 3.0')
    assert len(report.predictions) == 1 and report.predictions[0].endpoint_key == 'mutagenicity'


def test_out_of_range_probability_is_dropped(molecules, profile):
    content = b'input,type,Target,Prediction,Probability\n' + QUERCETIN.encode() + b',toxicity model,Mutagenicity,1,7.5\n'
    report = parse_results(content, molecules, profile, 'ProTox 3.0')
    assert report.predictions[0].probability is None
