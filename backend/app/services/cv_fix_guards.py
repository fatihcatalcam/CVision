"""
Guards for "fix my CV": nothing the AI invents reaches the person's CV.

The prompt forbids invented numbers, names and entries, but a prompt is a
request, not a guarantee. These checks run on every AI output against the CV's
own text (and, for answered questions, the person's answer):

- card_is_safe: a card may not add a number or a name/tool/skill that is not
  already in the CV or the answer, and may not ask the person for a number
  (the founder's rule: many people do not know their figures and make one up),
  or bring in an empty CV cliche the person never wrote.
- document_is_faithful: every company, school, title, date and skill in the
  structured document must come from the CV, and every bullet must be mostly
  made of the CV's words.
- filter_cards: drops unsafe cards and cards whose `before` no longer matches
  the document.

All comparisons go through normalize(), which folds case (Turkish dotted and
dotless i included) and strips accents, so "İSTANBUL" matches "istanbul".
"""

import re
import unicodedata
from typing import Any

from app.services.cv_fix_schema import FixCard, ResumeDocument

# Words that stand for "until now" in a date field. They are a format, not a
# claim, so they never count against faithfulness.
_PRESENT_WORDS = {
    "present", "current", "now", "today", "ongoing",
    "gunumuz", "halen", "devam", "ediyor", "hala",
    "actualidad", "presente", "actual", "heute", "aktuell",
    "aujourd", "hui", "hazirda", "indi",
}

_NUMBER_RE = re.compile(r"\d+(?:[.,]\d+)*")
_WORD_RE = re.compile(r"\w+")
_EDGE_PUNCT = ".,;:!?()[]{}\"'“”‘’«»-—–…"
_INNER_SYMBOLS = set("+#./")
_APOSTROPHES = ("'", "’")
_NUMERICISH = re.compile(r"[\d.,/%:\-–]+")

# Asking for a figure, in the six CV languages (matched on normalize()d text).
_ASKS_NUMBER = re.compile(
    r"\bkac\b|\bne kadar\b|\byuzde|%|\bhow many\b|\bhow much\b|\bpercent|"
    r"\bnumber of\b|\bcuant[oa]s?\b|\bporcentaje|\bwie viele?\b|\bprozent|"
    r"\bcombien\b|\bpourcentage|\bnece\b"
)


# Empty CV phrases the prompt forbids and the model still writes. Compared
# after normalize(), so case and accents do not matter. A phrase the person
# wrote themselves is theirs to keep.
_CLICHES = [
    "sonuc odakli", "kanitlanmis basari", "dinamik ve", "takim oyuncusu",
    "proven track record", "results-driven", "results driven", "team player",
    "go-getter", "detail-oriented self-starter", "synergy",
    "orientado a resultados", "ergebnisorientiert", "oriente resultats",
    "neticeye yonelik",
]


def has_new_cliche(after: str, sources: list[str]) -> bool:
    text = normalize(after)
    source = normalize(" ".join(sources))
    return any(c in text and c not in source for c in _CLICHES)


def normalize(text: str) -> str:
    """Fold case and accents; collapse whitespace."""
    text = (text or "").replace("ı", "i").replace("İ", "I").replace("ə", "e").replace("Ə", "E")
    text = unicodedata.normalize("NFKD", text)
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", text.casefold()).strip()


def numbers_in(text: str) -> set[str]:
    """Every number in the text, with thousand/decimal separators removed."""
    return {re.sub(r"[.,]", "", m) for m in _NUMBER_RE.findall(text or "")}


def _words_only(text: str) -> str:
    return " ".join(_WORD_RE.findall(normalize(text)))


def _words(text: str) -> set[str]:
    return set(_WORD_RE.findall(normalize(text)))


def _covers(token: str, source_words: set[str], source_prefixes: set[str]) -> bool:
    # Turkish (and German) add suffixes freely: "takibi" -> "takibini". A shared
    # five-letter stem is close enough to say the word came from the CV.
    return token in source_words or (len(token) >= 5 and token[:5] in source_prefixes)


def _coverage(text: str, source_words: set[str], source_prefixes: set[str], min_len: int) -> float:
    tokens = [t for t in _WORD_RE.findall(normalize(text)) if len(t) >= min_len and t not in _PRESENT_WORDS]
    if not tokens:
        return 1.0
    hits = sum(1 for t in tokens if _covers(t, source_words, source_prefixes))
    return hits / len(tokens)


def new_terms(after: str, sources: list[str], lang: str = "") -> set[str]:
    """Names, tools and skills in `after` that none of the sources mention.

    A term is a capitalised word that does not start a sentence, or a word with
    a symbol inside it (C++, C#, Node.js, CI/CD). German capitalises every noun,
    so for German only the symbol rule applies.
    """
    joined = " ".join(sources)
    source_words = _words(joined)
    source_text = normalize(joined)
    found: set[str] = set()

    raw_tokens = (after or "").split()
    for i, raw in enumerate(raw_tokens):
        token = raw.strip(_EDGE_PUNCT)
        for ap in _APOSTROPHES:
            token = token.split(ap)[0]
        if not token or _NUMERICISH.fullmatch(token):
            continue

        sentence_start = i == 0 or raw_tokens[i - 1].rstrip("\"')”’").endswith((".", "!", "?", ":"))
        has_symbol = any(ch in _INNER_SYMBOLS for ch in token)
        capitalised = token[0].isupper() and not sentence_start and lang != "de"
        if not (has_symbol or capitalised):
            continue

        key = normalize(token)
        if has_symbol:
            if key not in source_text:
                found.add(token)
        # A hyphenated name ("E-Ticaret") is in the CV when every part is.
        elif not set(_WORD_RE.findall(key)) <= source_words:
            found.add(token)
    return found


def asks_for_number(text: str) -> bool:
    return bool(_ASKS_NUMBER.search(normalize(text)))


def card_is_safe(card: FixCard, cv_text: str, answer: str = "", lang: str = "") -> bool:
    """False when the card asks for a figure or adds something the CV lacks."""
    question_text = " ".join([card.question] + [f.label for f in card.fields])
    if asks_for_number(question_text):
        return False
    if not card.after:
        return True
    sources = [card.before, cv_text, answer]
    if numbers_in(card.after) - numbers_in(" ".join(sources)):
        return False
    if new_terms(card.after, sources, lang=lang):
        return False
    if has_new_cliche(card.after, sources):
        return False
    return True


def document_is_faithful(doc: ResumeDocument, cv_text: str) -> bool:
    """Every entry in the structured document comes from the CV."""
    source_words = _words(cv_text)
    source_prefixes = {w[:5] for w in source_words if len(w) >= 5}

    exact_fields: list[str] = [doc.contact.full_name]
    loose_fields: list[str] = [doc.summary]
    for e in doc.experience:
        exact_fields += [e.title, e.company, e.location, e.start, e.end]
        loose_fields += e.bullets
    for e in doc.education:
        exact_fields += [e.degree, e.school, e.location, e.start, e.end]
        loose_fields.append(e.details)
    for g in doc.skills:
        exact_fields += g.items
    for p in doc.projects:
        exact_fields.append(p.name)
        loose_fields += p.bullets + [p.tech]
    for lang_item in doc.languages:
        exact_fields.append(lang_item.name)
    for c in doc.certificates:
        exact_fields += [c.name, c.issuer, c.date]
    for o in doc.other:
        loose_fields += o.items

    for value in exact_fields:
        if _coverage(value, source_words, source_prefixes, min_len=1) < 0.8:
            return False
    for value in loose_fields:
        if _coverage(value, source_words, source_prefixes, min_len=3) < 0.6:
            return False
    # Word coverage ignores short tokens, so a "%30" slipped into a reworded
    # bullet would pass it. No number may appear that the CV does not have.
    cv_numbers = numbers_in(cv_text)
    for value in _all_strings(doc.model_dump()):
        if numbers_in(value) - cv_numbers:
            return False
    return True


def _all_strings(value: Any) -> list[str]:
    if isinstance(value, str):
        return [value]
    if isinstance(value, dict):
        # ids (exp_1, edu_2) are ours, not the person's: their digits are not claims.
        return [s for k, v in value.items() if k != "id" for s in _all_strings(v)]
    if isinstance(value, list):
        return [s for v in value for s in _all_strings(v)]
    return []


def _capitalised(line: str, lang: str) -> str:
    """The line with its first letter upper-cased ("iş" -> "İş" in Turkish)."""
    if not line or not line[0].islower():
        return line
    first = "İ" if line[0] == "i" and lang in ("tr", "az") else line[0].upper()
    return first + line[1:]


def sanitize_document(doc: ResumeDocument, cv_text: str, lang: str = "") -> ResumeDocument:
    """Tidy the faithful copy before it becomes the person's CV.

    Lines start with a capital: a CV typed in lowercase otherwise keeps its
    lowercase bullets on every line the AI leaves alone.

    And blank the small labels the AI may fill in on its own.

    A headline, a language level, a skill group name or an extra section's
    heading is a label, not an entry: one invented label should not fail the
    whole (paid) fix, but it must not reach the CV either. Labels the CV
    supports are kept; the rest become "" and the person can fill them in.
    """
    source_words = _words(cv_text)
    source_prefixes = {w[:5] for w in source_words if len(w) >= 5}

    def supported(text: str) -> bool:
        return not text.strip() or _coverage(text, source_words, source_prefixes, min_len=1) >= 0.8

    clean = doc.model_copy(deep=True)
    if not supported(clean.contact.headline):
        clean.contact.headline = ""
    for item in clean.languages:
        if not supported(item.level):
            item.level = ""
    for group in clean.skills:
        if not supported(group.group):
            group.group = ""
    for section in clean.other:
        if not supported(section.heading):
            section.heading = ""
        section.items = [_capitalised(x, lang) for x in section.items]
    clean.summary = _capitalised(clean.summary, lang)
    for item in [*clean.experience, *clean.projects]:
        item.bullets = [_capitalised(b, lang) for b in item.bullets]
    return clean


_SEGMENT = re.compile(r"^([A-Za-z_]+)(?:\[([^\]]+)\])?$")


def get_at(document: dict, path: str) -> Any:
    """Resolve a target_path (see cv_fix_schema) in a dumped document, or None."""
    obj: Any = document
    for segment in (path or "").split("."):
        m = _SEGMENT.match(segment)
        if not m or not isinstance(obj, dict):
            return None
        obj = obj.get(m.group(1))
        key = m.group(2)
        if key is None:
            continue
        if not isinstance(obj, list):
            return None
        if key.isdigit():
            idx = int(key)
            obj = obj[idx] if idx < len(obj) else None
        else:
            obj = next((item for item in obj if isinstance(item, dict) and item.get("id") == key), None)
        if obj is None:
            return None
    return obj


def set_at(document: dict, path: str, value: str) -> bool:
    """Write a text field at a target_path in a dumped document, in place.
    False (and nothing written) when the path does not lead to a text field."""
    if not isinstance(get_at(document, path), str):
        return False
    head, _, last = (path or "").rpartition(".")
    parent = get_at(document, head) if head else document
    m = _SEGMENT.match(last)
    if not m or not isinstance(parent, dict):
        return False
    if m.group(2) is None:
        parent[m.group(1)] = value
        return True
    items = parent.get(m.group(1))
    if not isinstance(items, list) or not m.group(2).isdigit():
        return False
    items[int(m.group(2))] = value
    return True


# Questions are optional extras now that the fix writes the CV itself; more
# than this and the person is back to filling in a form.
MAX_QUESTIONS = 2

_BULLET_PATH = re.compile(r"^(.*)\.bullets\[(\d+)\]$")


def _copies_a_sibling(card: FixCard, dumped: dict) -> bool:
    """A bullet rewritten into the text of another bullet of the same job or
    project: accepting it would say the same thing twice."""
    m = _BULLET_PATH.match(card.target_path)
    if not m:
        return False
    item = get_at(dumped, m.group(1))
    bullets = item.get("bullets", []) if isinstance(item, dict) else []
    for i, sibling in enumerate(bullets):
        if i == int(m.group(2)) or not isinstance(sibling, str) or not sibling.strip():
            continue
        words = _words(sibling)
        prefixes = {w[:5] for w in words if len(w) >= 5}
        if _coverage(card.after, words, prefixes, min_len=3) >= 0.6:
            return True
    return False


def filter_cards(cards: list[FixCard], doc: ResumeDocument, cv_text: str, lang: str = "") -> list[FixCard]:
    """Keep the cards that are safe and still point at what they describe."""
    dumped = doc.model_dump()
    kept = []
    paths: set[str] = set()
    questions = 0
    # Rewrites first: when a rewrite and a question point at the same line,
    # the line gets better without asking anything.
    cards = sorted(cards, key=lambda c: c.kind != "rewrite")
    for card in cards:
        if not card_is_safe(card, cv_text, lang=lang):
            continue
        card = card.model_copy(deep=True)
        # A date range is written to the item's start and end, so it must
        # point at the item, not at one of its date fields.
        if any(f.kind == "date_range" for f in card.fields):
            card.target_path = re.sub(r"\.(start|end)$", "", card.target_path)
        value = get_at(dumped, card.target_path)
        if value is None:
            continue
        if card.kind in ("rewrite", "fill_free"):
            if not isinstance(value, str) or normalize(value) != normalize(card.before):
                continue
            # The editor compares lines exactly; take the document's own text
            # so a card is not "stale" over case or spacing from the start.
            card.before = value
        if card.kind == "rewrite" and not card.after.strip():
            continue
        # A line that starts with a capital keeps it in its rewrite.
        if card.kind == "rewrite" and card.before[:1].isupper():
            card.after = _capitalised(card.after, lang)
        # A "rewrite" that says the same thing back - or only moves a comma or
        # a capital - is a card that does nothing when accepted.
        if card.kind == "rewrite" and _words_only(card.after) == _words_only(card.before):
            continue
        if card.kind == "rewrite" and _copies_a_sibling(card, dumped):
            continue
        # One change per line: a second card on the same place would go
        # stale the moment the first is written in.
        if card.target_path in paths:
            continue
        if card.kind != "rewrite":
            if questions >= MAX_QUESTIONS:
                continue
            questions += 1
        paths.add(card.target_path)
        kept.append(card)
    # The model picks the ids and may repeat one; the editor keys on them.
    for n, card in enumerate(kept, start=1):
        card.id = f"card_{n}"
    return kept
