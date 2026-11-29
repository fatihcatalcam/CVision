"""Guards that keep invented numbers, names and entries out of the fixed CV."""

from app.services.cv_fix_guards import (
    asks_for_number,
    card_is_safe,
    document_is_faithful,
    filter_cards,
    get_at,
    new_terms,
    normalize,
    numbers_in,
)
from app.services.cv_fix_schema import (
    Contact,
    ExperienceItem,
    FixCard,
    ResumeDocument,
    SkillGroup,
)

CV = """AYŞE YILMAZ
İSTANBUL
ÖRNEK TEKNOLOJİ A.Ş. — Pazarlama Uzmanı (03/2022 - Günümüz)
- Stok takibi yaptım
- Kampanya bütçesini %20 verimle yönettim
Beceriler: Excel, Google Analytics
"""


def card(**kw) -> FixCard:
    base = dict(
        id="c1", section="experience", target_path="experience[exp_1].bullets[0]",
        kind="rewrite", title="t", reason="r", before="Stok takibi yaptım",
        after="Stok takibini düzenli olarak yaptım", question="", fields=[],
    )
    base.update(kw)
    return FixCard(**base)


def doc(**kw) -> ResumeDocument:
    base = dict(
        contact=Contact(full_name="Ayşe Yılmaz", headline="", email="", phone="", location="İstanbul", links=[]),
        summary="",
        experience=[ExperienceItem(
            id="exp_1", title="Pazarlama Uzmanı", company="Örnek Teknoloji A.Ş.", location="",
            start="03/2022", end="Günümüz", current=True,
            bullets=["Stok takibi yaptım", "Kampanya bütçesini %20 verimle yönettim"],
        )],
        education=[], skills=[SkillGroup(group="", items=["Excel", "Google Analytics"])],
        projects=[], languages=[], certificates=[], other=[],
    )
    base.update(kw)
    return ResumeDocument(**base)


# ── normalisation ─────────────────────────────────────────────────────────────

def test_turkish_casing_normalises():
    assert normalize("İSTANBUL") == normalize("istanbul")
    assert normalize("IŞIK") == normalize("ışık")


def test_numbers_in_ignores_thousand_separators():
    assert numbers_in("1.500 rezervasyon, %20") == {"1500", "20"}


# ── cards ─────────────────────────────────────────────────────────────────────

def test_invented_percentage_is_unsafe():
    c = card(after="Stok hatalarını %30 azalttım")
    assert not card_is_safe(c, CV)


def test_keeping_the_cvs_real_number_is_safe():
    c = card(
        target_path="experience[exp_1].bullets[1]",
        before="Kampanya bütçesini %20 verimle yönettim",
        after="Kampanya bütçesini %20 verimle yöneterek raporladım",
    )
    assert card_is_safe(c, CV)


def test_invented_tool_is_unsafe_unless_the_person_said_it():
    c = card(after="Stok takibini Power BI ile yaptım")
    assert not card_is_safe(c, CV)
    assert card_is_safe(c, CV, answer="Power BI kullandım")


def test_tool_names_with_symbols_count_as_terms():
    assert new_terms("Raporları Node.js ile otomatikleştirdim", [CV]) == {"Node.js"}


def test_sentence_start_capital_is_not_a_term():
    assert new_terms("Stok takibini düzenledim. Raporları paylaştım.", [CV]) == set()


def test_german_nouns_are_not_treated_as_names():
    assert new_terms("Verantwortung für die Lagerverwaltung übernommen", ["Lager"], lang="de") == set()


def test_question_asking_for_a_number_is_unsafe():
    assert asks_for_number("Bu kampanyalarla kaç kişiye ulaştınız?")
    assert asks_for_number("How many people were on the team?")
    assert not asks_for_number("Bu işi tek başına mı yaptın, bir ekibin parçası mıydın?")
    c = card(kind="fill_free", after="", question="Kaç müşteriye hizmet verdin?")
    assert not card_is_safe(c, CV)


# ── document ──────────────────────────────────────────────────────────────────

def test_document_matching_the_cv_is_faithful():
    assert document_is_faithful(doc(), CV)


def test_invented_company_is_not_faithful():
    d = doc()
    d.experience[0].company = "Globex Holding"
    assert not document_is_faithful(d, CV)


def test_invented_skill_is_not_faithful():
    d = doc(skills=[SkillGroup(group="", items=["Excel", "Kubernetes"])])
    assert not document_is_faithful(d, CV)


def test_lightly_reworded_bullet_is_faithful():
    d = doc()
    d.experience[0].bullets[0] = "Stok takibini yaptım"
    assert document_is_faithful(d, CV)


# ── paths and filtering ───────────────────────────────────────────────────────

def test_get_at_resolves_ids_and_indexes():
    d = doc().model_dump()
    assert get_at(d, "experience[exp_1].bullets[1]") == "Kampanya bütçesini %20 verimle yönettim"
    assert get_at(d, "contact.location") == "İstanbul"
    assert get_at(d, "experience[exp_9].title") is None


def test_filter_drops_unsafe_and_stale_cards():
    good = card()
    invented = card(id="c2", after="Stok hatalarını %30 azalttım")
    stale = card(id="c3", before="Böyle bir madde yok")
    broken_path = card(id="c4", target_path="experience[exp_9].bullets[0]")
    kept = filter_cards([good, invented, stale, broken_path], doc(), CV)
    assert [c.id for c in kept] == ["c1"]


def test_filter_keeps_structured_fill_cards_on_items():
    fill = card(
        id="c5", kind="fill_structured", target_path="experience[exp_1]", before="", after="",
        question="Bu işin tarih aralığı nedir?",
    )
    assert [c.id for c in filter_cards([fill], doc(), CV)] == ["c5"]


def test_a_cliche_the_cv_did_not_use_is_unsafe():
    # Live run 2026-11-29: the summary rewrite came back "sonuç odaklı bir satış
    # profesyoneliyim" although the prompt forbids exactly that phrase.
    c = card(target_path="summary", before="İşini seven biri.", after="Sonuç odaklı bir satış profesyoneliyim.")
    assert not card_is_safe(c, CV)
    c = card(after="Results-driven stock tracking")
    assert not card_is_safe(c, CV)


def test_a_cliche_the_person_wrote_themselves_stays():
    c = card(before="Sonuç odaklı çalışırım", after="Sonuç odaklı çalışırım ve stok takibi yaptım")
    assert card_is_safe(c, CV + "\nSonuç odaklı çalışırım")
