"""Configuration, 15-voice category casting, tiered style prompts, and sample targets."""

import re
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
MANUSCRIPTS_ROOT = (
    REPO_ROOT
    / "assets"
    / "九大分类内容创作规范"
    / "第一版270篇文章源文件"
)
AB_TEST_DIR = REPO_ROOT / "assets" / "audio" / "tts_ab_test"

DEFAULT_TTS_MODEL = "gemini-3.8-flash-tts"
FALLBACK_TTS_MODEL = "gemini-2.5-flash-preview-tts"
DEFAULT_ALIGN_MODEL = "base.en"

TARGET_LUFS = -16.0
TARGET_TP = -1.5
TARGET_LRA = 11.0
MP3_BITRATE = "96k"
SAMPLE_RATE = 44100


@dataclass(frozen=True)
class VoiceProfile:
    key: str
    voice_name: str
    label_zh: str
    label_en: str
    persona_prompt: str


# Initial 2 voices used in the A/B benchmark.
AB_VOICES: tuple[VoiceProfile, ...] = (
    VoiceProfile(
        key="A",
        voice_name="Charon",
        label_zh="音色 A · 温暖沉稳美音男声 (Charon)",
        label_en="Voice A · Warm Narrative Male (Charon)",
        persona_prompt=(
            "You are a warm, grounded American English podcast host and audiobook narrator. "
            "Breathe naturally between clauses, avoid synthetic trailing pitch drops, and keep "
            "an intimate, unhurried human presence."
        ),
    ),
    VoiceProfile(
        key="B",
        voice_name="Aoede",
        label_zh="音色 B · NPR/BBC 纪录片女声 (Aoede)",
        label_en="Voice B · Documentary Storyteller Female (Aoede)",
        persona_prompt=(
            "You are a seasoned NPR and BBC documentary storyteller. Speak with crisp "
            "articulation, poised semantic stress, natural breath cadence, and subtle "
            "editorial warmth—never flat or mechanical."
        ),
    ),
)

# 15-voice curated cast from Gemini's 30 prebuilt voices (8 male, 7 female).
VOICE_PERSONAS: dict[str, str] = {
    "Charon": (
        "You are a warm, grounded American English podcast host. Speak with natural "
        "breath pauses, conversational intimacy, and steady narrative presence."
    ),
    "Sulafat": (
        "You are a warm, empathetic female biographical storyteller. Deliver stories "
        "with gentle richness, human warmth, and unhurried clarity."
    ),
    "Puck": (
        "You are an engaging, nimble male fiction narrator. Bring subtle energy, "
        "vivid scene transitions, and natural conversational rhythm."
    ),
    "Leda": (
        "You are a bright, poised female short-story narrator. Keep crisp diction, "
        "expressive pacing, and a clean literary tone."
    ),
    "Iapetus": (
        "You are a clear, intellectually curious male science podcast host. Explain ideas "
        "with lucid structure, natural emphasis, and approachable authority."
    ),
    "Kore": (
        "You are a sharp, articulate female host for science and technology commentary. "
        "Use crisp phrasing, confident logical stress, and clean studio cadence."
    ),
    "Schedar": (
        "You are a composed, observant male travel and geography narrator. Speak with "
        "unhurried poise, vivid spatial phrasing, and documentary calm."
    ),
    "Zephyr": (
        "You are a breezy, open-hearted female travel essayist. Deliver scenes with "
        "lightness, natural breath cadence, and quiet wonder."
    ),
    "Enceladus": (
        "You are a soft-spoken, reflective male late-night radio essayist. Keep a "
        "gentle breathy warmth, unhurried pauses, and intimate sincerity."
    ),
    "Aoede": (
        "You are a seasoned NPR and BBC documentary storyteller. Speak with poised "
        "semantic stress, natural cadence, and subtle literary warmth."
    ),
    "Umbriel": (
        "You are a calm, resonant male nature-documentary narrator in the spirit of BBC "
        "wildlife films. Let observations breathe with quiet awe."
    ),
    "Despina": (
        "You are a gentle, perceptive female nature observer. Speak with delicate "
        "clarity, unhurried phrasing, and quiet attentiveness."
    ),
    "Orus": (
        "You are an authoritative, analytical male podcast host similar to The Economist. "
        "Highlight logical contrasts, rhetorical questions, and complex clauses cleanly."
    ),
    "Callirrhoe": (
        "You are a graceful, cultured female arts and design commentator. Deliver visual "
        "descriptions with refined pacing and understated warmth."
    ),
    "Fenrir": (
        "You are a rich, dramatic male audiobook narrator for myth and classic tales. "
        "Use measured dramatic pauses and restrained epic gravity."
    ),
}

# Deterministic (odd_article_voice, even_article_voice) per category = 15 unique voices total.
CATEGORY_CAST: dict[str, tuple[str, str]] = {
    "C01": ("Charon", "Sulafat"),
    "C02": ("Puck", "Leda"),
    "C03": ("Iapetus", "Kore"),
    "C04": ("Schedar", "Zephyr"),
    "C05": ("Enceladus", "Aoede"),
    "C06": ("Umbriel", "Despina"),
    "C07": ("Orus", "Kore"),
    "C08": ("Enceladus", "Callirrhoe"),
    "C09": ("Fenrir", "Aoede"),
}

CATEGORY_STYLE_PROMPTS: dict[str, str] = {
    "C01": "Warm, human-centered biographical storytelling with authentic conversational warmth.",
    "C02": "Engaging narrative fiction tone with natural scene transitions and rhythmic flow.",
    "C03": "Lucid popular-science podcast narration with clear emphasis on cause and effect.",
    "C04": "Observational geography and travel documentary style with vivid, unhurried phrasing.",
    "C05": "Reflective humanities and psychology essayist with intimate, thoughtful pauses.",
    "C06": "Calm nature documentary narration with quiet wonder and generous breathing room.",
    "C07": "Analytical technology and society podcast with crisp logical stress on contrasts.",
    "C08": "Refined arts and creativity commentary highlighting sensory and visual details.",
    "C09": "Literary audiobook storytelling for myth and classic tales with subtle emotional arc.",
}


def difficulty_style_prompt(difficulty: int) -> str:
    """Return pacing and prosody direction matched to D1-D10 difficulty."""
    if difficulty <= 3:
        return (
            "Keep a slightly relaxed, learner-friendly pace with clear articulation and "
            "gentle pauses between sentences—warm and natural, never robotic."
        )
    if difficulty <= 7:
        return (
            "Speak at a natural, engaging English podcast pace with clear semantic grouping "
            "and comfortable breath pauses."
        )
    return (
        "Speak at a natural native-speaker analytical pace, guiding the listener smoothly "
        "through multi-clause sentences with crisp logical stress."
    )


def read_article_difficulty(article_dir: Path, default: int = 5) -> int:
    """Parse D1-D10 difficulty from 制作说明.md when available."""
    guide = article_dir / "制作说明.md"
    if guide.exists():
        m = re.search(r"难度\s*(\d+)", guide.read_text(encoding="utf-8"))
        if m:
            return max(1, min(10, int(m.group(1))))
    return default


def resolve_article_casting(
    article_id: str,
    article_dir: Path,
    override_voice: str | None = None,
) -> dict:
    """Deterministically resolve voice, difficulty, and 3-layer style prompt."""
    aid = article_id.upper()
    cat = aid[:3]
    try:
        num = int(aid.split("-")[1])
    except (IndexError, ValueError):
        num = 1

    if override_voice and override_voice.lower() != "auto":
        voice_name = override_voice
    else:
        pair = CATEGORY_CAST.get(cat, ("Charon", "Aoede"))
        voice_name = pair[0] if num % 2 == 1 else pair[1]

    difficulty = read_article_difficulty(article_dir)
    persona = VOICE_PERSONAS.get(voice_name, "")
    cat_style = CATEGORY_STYLE_PROMPTS.get(cat, "")
    diff_style = difficulty_style_prompt(difficulty)
    combined = " ".join(p for p in (persona, cat_style, diff_style) if p)

    return {
        "article_id": aid,
        "category": cat,
        "difficulty": difficulty,
        "voice_name": voice_name,
        "style_prompt": combined,
    }


@dataclass(frozen=True)
class SampleArticle:
    article_id: str
    tier_label: str
    title_zh: str
    rel_path: str
    style_prompt: str


AB_SAMPLES: tuple[SampleArticle, ...] = (
    SampleArticle(
        article_id="C01-01",
        tier_label="简单档 (D1-D3 · 日常叙事)",
        title_zh="姚明的篮球日常",
        rel_path="C01-人物与真实故事/C01-01-姚明的篮球日常/en-narration.txt",
        style_prompt=(
            "Deliver this as a relaxed, friendly English podcast story for intermediate "
            "learners. Keep a slightly unhurried pace with clear articulation and gentle "
            "comprehension pauses between sentences, while preserving genuine conversational "
            "warmth and natural rhythm—never sounding artificially slowed down."
        ),
    ),
    SampleArticle(
        article_id="C09-01",
        tier_label="经典叙事档 (神话与情绪张力)",
        title_zh="精卫填海",
        rel_path="C09-神话、寓言与经典/C09-01-精卫填海/en-narration.txt",
        style_prompt=(
            "Deliver this classical myth with vivid literary imagery and restrained emotional "
            "depth. Let the pacing rise and fall naturally—quiet wonder in the opening, "
            "solemn stillness when the sea takes her, and steady, evocative resolve as she "
            "carries stones across the waves."
        ),
    ),
    SampleArticle(
        article_id="C07-30",
        tier_label="极难压轴档 (D10 · 长难句思辨)",
        title_zh="让AI作决定责任留给谁",
        rel_path="C07-科技与未来/C07-30-让AI作决定责任留给谁/en-narration.txt",
        style_prompt=(
            "Deliver this at a natural native-speaker analytical podcast pace, similar to "
            "The Economist or NPR Ideas. Use crisp logical stress on contrasts, rhetorical "
            "questions, and multi-clause transitions so dense arguments sound effortless and "
            "intellectually engaging."
        ),
    ),
)

# Representative new-voice audition targets from the 15-voice roster.
AUDITION_IDS: tuple[str, ...] = ("C01-02", "C05-01", "C06-01", "C07-01")
