"""
AI calls for "fix my CV and download it".

ai_cv_fix is the paid call: it turns the CV text into a structured document and
writes up to 40 improvements as cards (the router writes the rewrites in). ai_cv_fix_answer is the small follow-up that works a
person's free-text answer into one line of their CV.

The prompt asks the model not to invent anything, but nothing here trusts that:
app.services.cv_fix_guards checks every output against the CV before it is
shown. The client is looked up through ai_service at call time so tests that
swap ai_service._get_client reach this module too.
"""

import json
import logging

import openai

from pydantic import ValidationError

from app.config import settings
from app.services import ai_service
from app.services.cv_fix_schema import CvFixOutput

logger = logging.getLogger("cvision.services.cv_fix_ai")

# A dense two-page CV is about 8,000 characters. The router refuses anything
# longer than this before charging, so the model always sees the whole CV.
CV_FIX_MAX_CHARS = 24_000

MAX_CARDS = 40

# Per OpenAI request, with no SDK retries. The router may make up to four
# requests (two attempts, each structured + JSON fallback); 4 x 40 s stays
# under the editor's 200 s wait, so the person never gives up on a fix the
# server then finishes and charges for.
AI_TIMEOUT_SECONDS = 40


def _sampling(temperature: float) -> dict:
    """GPT-6 models accept only their default temperature; sending one fails
    the whole call."""
    if settings.CV_FIX_MODEL.startswith("gpt-6"):
        return {}
    return {"temperature": temperature}


def _fast(client):
    try:
        return client.with_options(timeout=AI_TIMEOUT_SECONDS, max_retries=0)
    except AttributeError:  # very old SDK
        return client

CV_FIX_SYSTEM = """You turn a CV into a clean, structured document and write the improvements yourself, as cards: each rewrite goes straight into the CV, and the owner can put any line back. The result becomes an ATS-friendly PDF.

PART 1 - document (a FAITHFUL copy of the CV, structured):
- Put every piece of the CV into the right field: contact, summary, experience, education, skills, projects, languages, certificates, other.
- Do NOT improve, shorten, translate or add anything in the document. Copy the CV's own words. Only repair text-extraction damage silently: letters split by spaces ("P R O F I L E"), words broken across lines, stray symbols.
- Never invent a company, school, job title, date, skill, tool or number. If something is missing, leave the field "" or [].
- ids: experience exp_1, exp_2...; education edu_1...; projects prj_1... in the CV's order.
- Dates stay as written ("03/2022", "2020", "Present", "Günümüz"). Set current=true only when the CV says the job is ongoing.

PART 2 - cards: the improved CV, one change per card (at most 40).
The person paid for a better CV, not for homework. Write the improvements yourself: every rewrite card is written into their CV as soon as they open it, and they can put any line back. Go through the WHOLE document and write a rewrite for every line you can make clearly better - the summary, the headline, every job title that is unclear, and every bullet of every job and project. Most CVs need 10 to 30 rewrites. Questions are optional extras the person may skip: the CV must already be complete and good without a single answer.
Each card points at ONE place in the document with target_path. Jobs, schools and projects are addressed by id, bullets and languages by position, e.g. "summary", "contact.headline", "experience[exp_2].bullets[1]", "experience[exp_2]" (for its dates), "languages[0].level". Never write two cards for the same target_path.
Kinds:
- rewrite: target_path points at ONE text field (summary, contact.headline, a title, one bullet). "before" is the exact current text there, "after" is your improved version. A rewrite only REWORDS: a clearer structure, a stronger and more precise verb, the person's own words in a better order, a term from elsewhere in THIS CV that names what they did. It never adds a fact. No new result, outcome, purpose, frequency (weekly, daily), audience (to management, for clients), scope, problem solved or claim of any kind that the CV does not state - "I looked after customers" must NOT become "I resolved customer issues and increased repeat orders". A rewrite must make a change the reader notices (structure, verb, order of the person's own words); returning the line as it is, or changing only punctuation or capitals, is a failed card. If a line is already good, or too thin to improve without new facts, leave it alone. Keep every number that is already in the CV exactly as written. Never add a number, percentage, team size, tool, skill or company that is not in the CV.
- What a strong rewrite does with only the CV's own facts:
  * names the tool the CV already lists: "excelde raporlar hazırladım" -> "Excel ile raporlar hazırladım" (NOT "Excel ile haftalık satış raporları hazırladım": "haftalık" and "satış" are new facts);
  * turns a bare noun phrase into an action: "on-call rotation for production issues" -> "Took part in the on-call rotation for production issues";
  * puts what they did and on what first, and joins two halves of one action into one clear line;
  * fixes spelling, capitals and Turkish characters.
  Swapping a verb for a near-synonym ("yardım ettim" -> "destek verdim", "yaptım" -> "gerçekleştirdim") is NOT an improvement: make a real change or leave the line.
- An empty summary is a rewrite too: when the CV has no summary, write one ("before" is "") of 2-3 sentences built only from what the CV states - the most recent role, the field, the main skills and tools, the education if they are new to work. The same for an empty headline: use the most recent job title or the degree, as the CV words it.
- fill_structured: something concrete is missing and only the person knows it (date range of a job or project, city, language level, a headline / target job title, a profile link). "question" asks for it in one short sentence, "fields" describe the inputs (kind "date_range" for dates with keys start/end, "select" with options for a language level, "text" otherwise). "before" and "after" are "".
- fill_free: ONE open question whose answer would make a line stronger; the line is rewritten with the answer later. Ask about scope and ownership (alone or as part of a team), the tools used, or what changed after the work (in words). "before" is the line it is about, "after" is "".
- At most 2 questions (fill_structured and fill_free together), and only where the answer would make a big difference: missing dates of a job, the role they are applying for. Never ask about a line you rewrote. When in doubt, do not ask.

Rules for all cards:
- NEVER ask for a number. No "how many", "how much", "what percentage", no metric. Many people do not know these figures and would make one up. Show impact through scope, ownership, tools and outcomes in words.
- Every card quotes or names something real from THIS CV. No generic advice.
- Do not ask two questions of the same type. Do not ask what the CV already answers.
- No cards about section heading names or spacing - those are fixed silently in the document.
- Keep the tense of the line: an ongoing job stays in the present tense, a finished one in the past.
- Never propose moving text from one field or section to another (e.g. a project's tech line into a bullet): a card changes one field in place.
- Use the report's findings (given below) so the cards agree with the report the person just read.
- title: a short imperative label of what the card does. reason: one short sentence on why it helps.
- Write the cards in the CV's language, in natural wording a native speaker would use. Avoid empty CV cliches ("proven track record", "results-driven", "kanıtlanmış başarı geçmişi", "sonuç odaklı").
"""

ANSWER_SYSTEM = """You rewrite ONE line of a CV using the owner's answer to a question about it.
Rules:
- Use only facts from the original line and the answer. Never add a number, tool, skill, company, result, frequency, audience or claim that is in neither.
- Keep any number from the original line exactly as written.
- One line, at most about 30 words, in the language of the original line, natural wording, no cliches.
- Return ONLY the rewritten line: no quotes, no preamble."""


def _report_block(report_suggestions: list[dict]) -> str:
    lines = []
    for s in report_suggestions or []:
        message = (s or {}).get("message") or ""
        hint = (s or {}).get("rewrite_hint") or ""
        if message:
            lines.append(f"- {message}" + (f" ({hint})" if hint else ""))
    return "\n".join(lines) or "- (no report findings available)"


def _parse_fallback(raw: str | None) -> CvFixOutput | None:
    try:
        return CvFixOutput.model_validate(json.loads(raw or ""))
    except (json.JSONDecodeError, ValidationError) as e:
        logger.error(f"CV fix: JSON fallback did not match the schema: {e}")
        return None


def ai_cv_fix(
    cv_text: str,
    report_suggestions: list[dict],
    domain: str | None,
) -> CvFixOutput | None:
    """Structure the CV and propose cards. None when the AI is off or fails."""
    if not ai_service.is_ai_enabled():
        return None
    client = ai_service._get_client()
    if not client:
        return None

    client = _fast(client)
    text = (cv_text or "")[:CV_FIX_MAX_CHARS]
    lang_name = ai_service.language_name(ai_service.detect_language(text))
    user_prompt = (
        f"CV LANGUAGE: {lang_name} - write the cards in {lang_name}.\n"
        f"FIELD: {domain or 'unknown'}\n\n"
        f"REPORT FINDINGS:\n{_report_block(report_suggestions)}\n\n"
        f"CV TEXT:\n{text}"
    )
    messages = [
        {"role": "system", "content": CV_FIX_SYSTEM},
        {"role": "user", "content": user_prompt},
    ]

    logger.info(
        f"Calling OpenAI for CV fix (model={settings.CV_FIX_MODEL}, "
        f"lang={lang_name}, chars={len(text)})"
    )
    try:
        response = client.beta.chat.completions.parse(
            model=settings.CV_FIX_MODEL,
            messages=messages,
            **_sampling(0.4),
            max_completion_tokens=12000,
            response_format=CvFixOutput,
        )
        parsed = response.choices[0].message.parsed
        if parsed is not None:
            parsed.cards = parsed.cards[:MAX_CARDS]
            return parsed
        logger.warning("CV fix: structured parse returned None, falling back.")
    except AttributeError:
        logger.warning("CV fix: SDK too old for Structured Outputs, using JSON mode.")
    except openai.APITimeoutError:
        # A timeout repeats: the fallback would only double the wait.
        logger.error("CV fix structured call timed out.")
        return None
    except Exception as e:
        logger.error(f"CV fix structured call failed: {e}")

    try:
        response = client.chat.completions.create(
            model=settings.CV_FIX_MODEL,
            messages=[
                messages[0],
                {
                    "role": "user",
                    "content": user_prompt
                    + "\n\nReturn ONLY a valid JSON object with keys document and cards, "
                    "matching the schema described above.",
                },
            ],
            **_sampling(0.4),
            max_completion_tokens=12000,
            response_format={"type": "json_object"},
        )
        out = _parse_fallback(response.choices[0].message.content)
        if out is not None:
            out.cards = out.cards[:MAX_CARDS]
        return out
    except Exception as e:
        logger.error(f"CV fix JSON fallback failed: {e}")
        return None


def ai_cv_fix_answer(bullet: str, question: str, answer: str, cv_text: str) -> str | None:
    """Work the person's answer into one CV line. None on any failure."""
    if not ai_service.is_ai_enabled():
        return None
    client = ai_service._get_client()
    if not client:
        return None

    client = _fast(client)
    lang_name = ai_service.language_name(ai_service.detect_language(f"{bullet} {cv_text}"))
    user_prompt = (
        f"LANGUAGE: {lang_name}\n"
        f"ORIGINAL LINE: {bullet}\n"
        f"QUESTION: {question}\n"
        f"ANSWER: {answer}\n\n"
        f"Surrounding CV (for tone only):\n{(cv_text or '')[:1500]}"
    )
    try:
        response = client.chat.completions.create(
            model=settings.CV_FIX_MODEL,
            messages=[
                {"role": "system", "content": ANSWER_SYSTEM},
                {"role": "user", "content": user_prompt},
            ],
            **_sampling(0.4),
            max_completion_tokens=200,
        )
        out = (response.choices[0].message.content or "").strip()
        if len(out) >= 2 and out[0] == out[-1] and out[0] in ("\"", "'"):
            out = out[1:-1].strip()
        return out or None
    except Exception as e:
        logger.error(f"CV fix answer failed: {e}")
        return None
