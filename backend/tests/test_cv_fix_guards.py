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
    assert [c.id for c in kept] == ["card_1"]
    assert kept[0].after == "Stok takibini düzenli olarak yaptım"


def test_filter_keeps_structured_fill_cards_on_items():
    fill = card(
        id="c5", kind="fill_structured", target_path="experience[exp_1]", before="", after="",
        question="Bu işin tarih aralığı nedir?",
    )
    assert [c.target_path for c in filter_cards([fill], doc(), CV)] == ["experience[exp_1]"]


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


# ── final review fixes ────────────────────────────────────────────────────────

def test_a_number_the_cv_does_not_have_makes_the_document_unfaithful():
    d = doc()
    d.experience[0].bullets[0] = "Stok takibini yaptım, hataları %30 azalttım"
    assert not document_is_faithful(d, CV)


def test_numbers_the_cv_has_keep_the_document_faithful():
    assert document_is_faithful(doc(), CV)  # "%20" and "03/2022" come from the CV


def test_invented_headline_and_level_are_blanked_not_kept():
    from app.services.cv_fix_guards import sanitize_document
    from app.services.cv_fix_schema import LanguageItem

    d = doc(languages=[LanguageItem(name="İngilizce", level="C1")])
    d.contact.headline = "Kıdemli Yazılım Mühendisi"
    clean = sanitize_document(d, CV + "\nİngilizce")
    assert clean.contact.headline == ""
    assert clean.languages[0].level == ""
    assert clean.languages[0].name == "İngilizce"


def test_a_headline_taken_from_the_cv_stays():
    from app.services.cv_fix_guards import sanitize_document

    d = doc()
    d.contact.headline = "Pazarlama Uzmanı"
    assert sanitize_document(d, CV).contact.headline == "Pazarlama Uzmanı"


def test_filter_takes_before_from_the_document_and_numbers_the_cards():
    a = card(id="x", before="stok   TAKİBİ yaptım")  # differs only in case/spaces
    b = card(id="x", target_path="experience[exp_1].bullets[1]",
             before="Kampanya bütçesini %20 verimle yönettim",
             after="Kampanya bütçesini %20 verimle yöneterek raporladım")
    kept = filter_cards([a, b], doc(), CV)
    assert [c.id for c in kept] == ["card_1", "card_2"]
    assert kept[0].before == "Stok takibi yaptım"


def test_a_date_range_card_on_a_date_field_is_moved_to_its_job():
    from app.services.cv_fix_schema import CardField

    c = card(kind="fill_structured", target_path="experience[exp_1].start", before="", after="",
             question="Bu işin tarih aralığı nedir?",
             fields=[CardField(key="dates", label="Tarihler", kind="date_range", options=[])])
    kept = filter_cards([c], doc(), CV)
    assert kept[0].target_path == "experience[exp_1]"


def test_a_rewrite_that_changes_nothing_is_dropped():
    # Production 2026-11-29: a "Tighten the first bullet" card whose after was
    # the bullet itself; accepting it did nothing.
    same = card(after="Stok takibi yaptım")
    spaced = card(id="c2", after="  stok takibi   yaptım ")
    assert filter_cards([same, spaced], doc(), CV) == []


def test_a_rewrite_that_only_changes_punctuation_is_dropped():
    c = card(after="Stok takibi yaptım.")
    assert filter_cards([c], doc(), CV) == []


def test_a_rewrite_that_rewords_survives():
    c = card(after="Stok takibini düzenli olarak yürüttüm")
    assert [k.id for k in filter_cards([c], doc(), CV)] == ["card_1"]


def test_a_rewrite_that_copies_a_sibling_bullet_is_dropped():
    # Live run 2026-11-29: a project line was "rewritten" into the text of the
    # next bullet of the same project, so accepting it duplicated that bullet.
    c = card(target_path="experience[exp_1].bullets[0]", before="Stok takibi yaptım",
             after="Kampanya bütçesini %20 verimle yönettim")
    assert filter_cards([c], doc(), CV) == []


def test_a_hyphenated_name_from_the_cv_is_not_new():
    # "E-Ticaret" from "Örnek E-Ticaret A.Ş." sank a whole summary.
    cv = "Örnek E-Ticaret A.Ş. — Dijital Pazarlama Uzmanı"
    assert new_terms("Dijital pazarlamada Örnek E-Ticaret'te çalıştım.", [cv], lang="tr") == set()
    assert new_terms("Dijital pazarlamada Örnek E-Ihracat'ta çalıştım.", [cv], lang="tr") == {"E-Ihracat"}


def test_lines_start_with_a_capital_in_the_fixed_cv():
    # A CV typed in lowercase kept its lowercase bullets whenever the AI left
    # a line alone; the PDF looked unfinished.
    from app.services.cv_fix_guards import sanitize_document

    d = doc()
    d.experience[0].bullets = ["iş güvenliği eğitimine katıldım", "excelde raporlar hazırladım", "%20 verim"]
    d.summary = "endüstri mühendisiyim."
    clean = sanitize_document(d, CV, lang="tr")
    assert clean.experience[0].bullets == ["İş güvenliği eğitimine katıldım", "Excelde raporlar hazırladım", "%20 verim"]
    assert clean.summary == "Endüstri mühendisiyim."

    d.experience[0].bullets = ["implemented the api"]
    assert sanitize_document(d, CV, lang="en").experience[0].bullets == ["Implemented the api"]


def test_a_rewrite_starts_with_a_capital_like_the_line_it_replaces():
    # gpt-5.4-mini wrote "depoda stok sayımlarına destek verdim" over a line
    # the clean-up had just capitalised.
    d = doc()
    d.experience[0].bullets = ["Stok takibi yaptım"]
    card = FixCard(
        id="c1", section="experience", target_path="experience[exp_1].bullets[0]", kind="rewrite",
        title="t", reason="r", before="Stok takibi yaptım", after="stok takibini yürüttüm", question="", fields=[],
    )
    kept = filter_cards([card], d, CV, lang="tr")
    assert kept[0].after == "Stok takibini yürüttüm"
