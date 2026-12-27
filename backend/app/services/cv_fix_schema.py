"""
Schemas for "fix my CV and download it".

The same models describe what the AI must return (OpenAI Structured Outputs)
and what the editor stores and sends back, so the browser, the database and the
model agree on one shape. Structured Outputs needs every field required, so an
absent value is "" or [] rather than None.

target_path addresses a place in ResumeDocument and is shared with the frontend
(frontend/src/utils/cvFixDoc.ts). List items are addressed by their id, never by
position, so a path stays valid when the person reorders entries:
    summary
    contact.headline
    experience[exp_2].bullets[1]
    experience[exp_2].start
    skills
"""

from typing import Literal

from pydantic import BaseModel, field_validator


class Link(BaseModel):
    label: str
    url: str


class Contact(BaseModel):
    full_name: str
    headline: str
    email: str
    phone: str
    location: str
    links: list[Link]


class ExperienceItem(BaseModel):
    id: str
    title: str
    company: str
    location: str
    start: str
    end: str
    current: bool
    bullets: list[str]


class EducationItem(BaseModel):
    id: str
    degree: str
    school: str
    location: str
    start: str
    end: str
    details: str


class SkillGroup(BaseModel):
    group: str
    items: list[str]


class ProjectItem(BaseModel):
    id: str
    name: str
    link: str
    tech: str
    bullets: list[str]


class LanguageItem(BaseModel):
    name: str
    level: str


class CertificateItem(BaseModel):
    name: str
    issuer: str
    date: str


class OtherSection(BaseModel):
    heading: str
    items: list[str]


class ResumeDocument(BaseModel):
    contact: Contact
    summary: str
    experience: list[ExperienceItem]
    education: list[EducationItem]
    skills: list[SkillGroup]
    projects: list[ProjectItem]
    languages: list[LanguageItem]
    certificates: list[CertificateItem]
    other: list[OtherSection]


# The sections a person may reorder; contact always stays at the top.
SectionKey = Literal[
    "summary", "experience", "education", "skills",
    "projects", "languages", "certificates", "other",
]


class EditableResumeDocument(ResumeDocument):
    """What the editor stores: the AI's document plus the person's own
    section order (None = the templates' default). Kept out of ResumeDocument
    so the AI is never asked for it."""
    section_order: list[SectionKey] | None = None

    @field_validator("section_order")
    @classmethod
    def no_repeats(cls, v):
        if v is not None and len(set(v)) != len(v):
            raise ValueError("a section appears twice")
        return v


Section = Literal[
    "contact", "summary", "experience", "education", "skills",
    "projects", "languages", "certificates", "other",
]


class CardField(BaseModel):
    key: str
    label: str
    kind: Literal["text", "date_range", "select"]
    options: list[str]


class FixCard(BaseModel):
    id: str
    section: Section
    target_path: str
    kind: Literal["rewrite", "fill_structured", "fill_free"]
    title: str
    reason: str
    before: str
    after: str
    question: str
    fields: list[CardField]


class CvFixOutput(BaseModel):
    document: ResumeDocument
    cards: list[FixCard]
