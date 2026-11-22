from ethnovigil_science.names import CandidateName, fold, gbif_names, merge


def test_fold_is_case_and_space_insensitive():
    assert fold('  Vernonia   AMYGDALINA ') == 'vernonia amygdalina'


def test_gbif_resolves_ndole_to_its_accepted_name(gbif_routes, fake_http):
    """Vernonia amygdalina est un synonyme homotypique GBIF de Gymnanthemum amygdalinum, nom utilisé par LOTUS."""
    names = gbif_names('5397785', fake_http(gbif_routes))
    kinds = {name.name: name.kind for name in names}
    assert kinds['Gymnanthemum amygdalinum'] == 'gbif_accepted'
    assert kinds['Vernonia amygdalina'] == 'gbif_homotypic_synonym'
    assert all(kind.startswith('gbif_') for kind in kinds.values())


def test_merge_keeps_the_safest_origin_and_a_stable_order(gbif_routes, fake_http):
    names = merge([CandidateName('Vernonia amygdalina', 'accepted_name'), *gbif_names('5397785', fake_http(gbif_routes))])
    assert names[0] == CandidateName('Vernonia amygdalina', 'accepted_name')
    assert names[1] == CandidateName('Gymnanthemum amygdalinum', 'gbif_accepted')
    assert len({fold(name.name) for name in names}) == len(names)
    assert names == merge(list(reversed(names)))


def test_unknown_or_non_numeric_gbif_key(fake_http):
    assert gbif_names('abc', fake_http({})) == []
    assert gbif_names('1', fake_http({})) == []
