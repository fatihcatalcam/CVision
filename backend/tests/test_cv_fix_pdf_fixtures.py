"""The PDFs the editor produces are readable the way an ATS reads them.

The fixtures are written by `npm run cv-fix:fixtures` (frontend) from the
fictional sample CV, one per template, and read back here with PyMuPDF - the
same extraction the analysis itself uses.
"""

import json
from pathlib import Path

import fitz
import pytest

FIXTURES = Path(__file__).parent / "fixtures" / "cv_fix_pdfs"
SAMPLE = json.loads((FIXTURES / "sample_doc.json").read_text(encoding="utf-8"))
HEADINGS_IN_ORDER = ["ÖZET", "İŞ DENEYİMİ", "EĞİTİM", "BECERİLER", "DİLLER"]


def _text(template: str) -> str:
    with fitz.open(FIXTURES / f"{template}.pdf") as pdf:
        assert pdf.page_count == 1
        return "\n".join(page.get_text() for page in pdf)


@pytest.mark.parametrize("template", ["klasik", "modern", "kompakt"])
def test_headings_come_out_in_reading_order(template):
    text = _text(template)
    positions = [text.find(h) for h in HEADINGS_IN_ORDER]
    assert -1 not in positions, dict(zip(HEADINGS_IN_ORDER, positions))
    assert positions == sorted(positions)
    assert text.find(SAMPLE["contact"]["full_name"]) < positions[0]


@pytest.mark.parametrize("template", ["klasik", "modern", "kompakt"])
def test_turkish_letters_survive(template):
    text = " ".join(_text(template).split())
    assert " ".join(SAMPLE["summary"].split()) in text
    for letter in "ğşıİöüç":
        assert letter in text


@pytest.mark.parametrize("template", ["klasik", "modern", "kompakt"])
def test_every_bullet_is_readable_and_follows_its_job_title(template):
    text = " ".join(_text(template).split())
    for job in SAMPLE["experience"]:
        title_at = text.find(job["title"])
        assert title_at != -1
        for bullet in job["bullets"]:
            at = text.find(" ".join(bullet.split()))
            assert at > title_at, bullet


@pytest.mark.parametrize("template", ["klasik", "modern", "kompakt"])
def test_the_pdf_is_text_not_an_image(template):
    with fitz.open(FIXTURES / f"{template}.pdf") as pdf:
        assert pdf[0].get_images() == []
        assert len(pdf[0].get_text().strip()) > 400
