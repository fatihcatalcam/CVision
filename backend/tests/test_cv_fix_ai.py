"""The paid AI call behind "fix my CV": structured output, JSON fallback, prompt rules."""

import json
from types import SimpleNamespace

from app.services import cv_fix_ai
from app.services.cv_fix_ai import CV_FIX_MAX_CHARS, ai_cv_fix, ai_cv_fix_answer
from app.services.cv_fix_schema import Contact, CvFixOutput, FixCard, ResumeDocument

TR_CV = (
    "Ayşe Yılmaz\nİstanbul\nÖzet\nDeneyim\nÖrnek Teknoloji A.Ş. - Pazarlama Uzmanı\n"
    "- Kampanyaları yönettim ve raporladım\nEğitim\nÖrnek Üniversitesi - İşletme\n"
    "Beceriler\nExcel, Google Analytics\nDiller\nİngilizce\n"
)


def sample_output() -> CvFixOutput:
    doc = ResumeDocument(
        contact=Contact(full_name="Ayşe Yılmaz", headline="", email="", phone="", location="İstanbul", links=[]),
        summary="",
        experience=[],
        education=[],
        skills=[],
        projects=[],
        languages=[],
        certificates=[],
        other=[],
    )
    card = FixCard(
        id="c1", section="summary", target_path="summary", kind="rewrite",
        title="Özet ekle", reason="Özet yok", before="", after="Pazarlama uzmanı.",
        question="", fields=[],
    )
    return CvFixOutput(document=doc, cards=[card])


import pytest


@pytest.fixture(autouse=True)
def _fast_client_is_the_same_mock(request):
    """ai_cv_fix calls client.with_options(...) for a short timeout; route that
    back to the configured mock so each test's return values still apply."""
    if "mock_openai_client" in request.fixturenames:
        client = request.getfixturevalue("mock_openai_client")
        client.with_options.return_value = client


def _parsed(value):
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(parsed=value))])


def _text(value: str):
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=value))])


def test_cv_fix_returns_parsed_output(mock_openai_client):
    out = sample_output()
    mock_openai_client.beta.chat.completions.parse.return_value = _parsed(out)

    assert ai_cv_fix(TR_CV, [], "Marketing & Communications") == out


def test_cv_fix_falls_back_to_json_mode(mock_openai_client):
    mock_openai_client.beta.chat.completions.parse.side_effect = AttributeError("old sdk")
    mock_openai_client.chat.completions.create.return_value = _text(
        json.dumps(sample_output().model_dump())
    )

    result = ai_cv_fix(TR_CV, [], None)

    assert isinstance(result, CvFixOutput)
    assert result.cards[0].after == "Pazarlama uzmanı."


def test_cv_fix_returns_none_when_fallback_json_is_invalid(mock_openai_client):
    mock_openai_client.beta.chat.completions.parse.side_effect = AttributeError("old sdk")
    mock_openai_client.chat.completions.create.return_value = _text("{not json")

    assert ai_cv_fix(TR_CV, [], None) is None


def test_cv_fix_returns_none_without_client():
    assert ai_cv_fix(TR_CV, [], None) is None


def test_cv_fix_prompt_carries_language_and_rules(mock_openai_client):
    mock_openai_client.beta.chat.completions.parse.return_value = _parsed(sample_output())

    ai_cv_fix(TR_CV, [{"message": "Özet yok", "rewrite_hint": ""}], None)

    messages = mock_openai_client.beta.chat.completions.parse.call_args.kwargs["messages"]
    system, user = messages[0]["content"], messages[1]["content"]
    assert "never ask for a number" in system.lower()
    assert "CV LANGUAGE: Turkish" in user
    assert "Özet yok" in user


def test_cv_fix_sends_up_to_24000_chars(mock_openai_client):
    mock_openai_client.beta.chat.completions.parse.return_value = _parsed(sample_output())
    text = "a" * CV_FIX_MAX_CHARS + "ZZZ" + "b" * 5000

    ai_cv_fix(text, [], None)

    user = mock_openai_client.beta.chat.completions.parse.call_args.kwargs["messages"][1]["content"]
    assert CV_FIX_MAX_CHARS == 24_000
    assert "a" * CV_FIX_MAX_CHARS in user
    assert "ZZZ" not in user


def test_answer_returns_stripped_text(mock_openai_client):
    mock_openai_client.chat.completions.create.return_value = _text('  "Kampanyaları tek başıma yönettim."  ')

    out = ai_cv_fix_answer("Kampanyaları yönettim", "Tek başına mı?", "Evet, tek başıma", TR_CV)

    assert out == "Kampanyaları tek başıma yönettim."


def test_answer_returns_none_on_error(mock_openai_client):
    mock_openai_client.chat.completions.create.side_effect = RuntimeError("boom")

    assert ai_cv_fix_answer("x", "y", "z", TR_CV) is None


def test_answer_returns_none_without_client():
    assert ai_cv_fix_answer("x", "y", "z", TR_CV) is None


def test_module_reads_the_client_through_ai_service():
    # Tests swap ai_service._get_client; cv_fix_ai must look it up there at call time.
    assert not hasattr(cv_fix_ai, "_get_client")


def test_rewrites_are_told_to_reword_not_add_facts(mock_openai_client):
    """Live run 2026-11-29: "Müşterilerle ilgilendim" came back as "resolved issues
    and increased repeat orders". No guard can catch an invented claim without a
    number or a name, so the prompt has to forbid it in so many words."""
    mock_openai_client.beta.chat.completions.parse.return_value = _parsed(sample_output())

    ai_cv_fix(TR_CV, [], None)

    system = mock_openai_client.beta.chat.completions.parse.call_args.kwargs["messages"][0]["content"]
    assert "A rewrite only REWORDS" in system
    assert "never adds a fact" in system
    # The fix writes the CV itself; questions are a rare, optional extra.
    assert "write a rewrite for every line you can make clearly better" in system
    assert "At most 2 questions" in system


def test_the_paid_call_has_a_short_timeout_and_no_retries(mock_openai_client):
    """The editor waits 200 s. Two attempts of structured + fallback calls must
    finish well inside that, so each call gets 40 s and no SDK retries."""
    mock_openai_client.beta.chat.completions.parse.return_value = _parsed(sample_output())

    ai_cv_fix(TR_CV, [], None)

    mock_openai_client.with_options.assert_called_with(timeout=40, max_retries=0)
    assert cv_fix_ai.AI_TIMEOUT_SECONDS * 4 < 200


def test_a_timed_out_call_is_not_tried_again_through_the_fallback(mock_openai_client):
    """A timeout repeats: the JSON fallback would only double the wait."""
    import httpx
    import openai
    mock_openai_client.beta.chat.completions.parse.side_effect = openai.APITimeoutError(
        request=httpx.Request("POST", "https://api.openai.com/v1/chat/completions"))

    assert ai_cv_fix(TR_CV, [], None) is None
    mock_openai_client.chat.completions.create.assert_not_called()


def test_the_prompt_forbids_cards_that_change_nothing(mock_openai_client):
    """Production 2026-11-29: after the "only reword" rule the model returned
    many rewrites identical to the line, and cards that moved text between
    fields - all of them did nothing when accepted."""
    mock_openai_client.beta.chat.completions.parse.return_value = _parsed(sample_output())

    ai_cv_fix(TR_CV, [], None)

    system = mock_openai_client.beta.chat.completions.parse.call_args.kwargs["messages"][0]["content"]
    assert "a change the reader notices" in system
    assert "Never propose moving text" in system


def test_the_prompt_keeps_the_tense_of_the_line(mock_openai_client):
    mock_openai_client.beta.chat.completions.parse.return_value = _parsed(sample_output())
    ai_cv_fix(TR_CV, [], None)
    system = mock_openai_client.beta.chat.completions.parse.call_args.kwargs["messages"][0]["content"]
    assert "Keep the tense of the line" in system


def test_a_gpt6_model_is_called_without_a_temperature(mock_openai_client, monkeypatch):
    """GPT-6 models refuse any temperature but the default; with one set, every
    fix failed (and was refunded) in the model comparison of 2026-12-27."""
    from app.config import settings
    monkeypatch.setattr(settings, "CV_FIX_MODEL", "gpt-6.1-terra")
    mock_openai_client.beta.chat.completions.parse.return_value = _parsed(sample_output())

    ai_cv_fix(TR_CV, [], None)

    assert "temperature" not in mock_openai_client.beta.chat.completions.parse.call_args.kwargs


def test_a_gpt5_model_keeps_its_temperature(mock_openai_client, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "CV_FIX_MODEL", "gpt-5.4-mini")
    mock_openai_client.beta.chat.completions.parse.return_value = _parsed(sample_output())

    ai_cv_fix(TR_CV, [], None)

    assert mock_openai_client.beta.chat.completions.parse.call_args.kwargs["temperature"] == 0.4


def test_the_fix_has_its_own_model_and_leaves_the_analysis_model_alone(mock_openai_client):
    """2026-12-27: gpt-6.1-terra wrote better lines but at ~85 tokens a second
    a real CV took over a minute and timed out in production (the founder's
    own fix). The fix is back on gpt-5.4-mini; the setting stays separate so a
    faster model can be tried without touching the analysis."""
    from app.config import settings
    mock_openai_client.beta.chat.completions.parse.return_value = _parsed(sample_output())

    ai_cv_fix(TR_CV, [], None)

    assert settings.CV_FIX_MODEL == "gpt-5.4-mini"
    assert mock_openai_client.beta.chat.completions.parse.call_args.kwargs["model"] == "gpt-5.4-mini"
    assert settings.OPENAI_MODEL == "gpt-5.4-mini"
