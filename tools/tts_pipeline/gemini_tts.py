"""Google Gemini-TTS client wrapper with retry, PCM/WAV normalization, and fallback."""

import base64
import io
import os
import random
import signal
import threading
import time
import wave
from pathlib import Path

from .config import DEFAULT_TTS_MODEL, FALLBACK_TTS_MODEL


def ensure_wav_bytes(raw_audio: bytes, sample_rate: int = 24000, channels: int = 1) -> bytes:
    """Wrap raw 16-bit PCM bytes in a WAV container if no RIFF header is present."""
    if raw_audio[:4] == b"RIFF":
        return raw_audio
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(2)  # 16-bit signed little-endian PCM
        wf.setframerate(sample_rate)
        wf.writeframes(raw_audio)
    return buf.getvalue()


def _extract_audio_from_interaction(interaction) -> bytes:
    output_audio = getattr(interaction, "output_audio", None)
    if output_audio is not None and getattr(output_audio, "data", None):
        data = output_audio.data
        if isinstance(data, str):
            return base64.b64decode(data)
        return bytes(data)

    for output in getattr(interaction, "outputs", None) or []:
        if getattr(output, "type", None) == "audio" and getattr(output, "data", None):
            data = output.data
            return base64.b64decode(data) if isinstance(data, str) else bytes(data)
    raise RuntimeError("Gemini Interactions API returned no audio payload.")


def _extract_audio_from_generate_content(response) -> bytes:
    for candidate in getattr(response, "candidates", None) or []:
        content = getattr(candidate, "content", None)
        for part in getattr(content, "parts", None) or []:
            inline = getattr(part, "inline_data", None)
            if inline is not None and getattr(inline, "data", None):
                data = inline.data
                return base64.b64decode(data) if isinstance(data, str) else bytes(data)
    raise RuntimeError("Gemini generate_content returned no inline audio data.")


def synthesize_gemini_tts(
    text: str,
    voice_name: str,
    style_prompt: str,
    output_wav: Path,
    model: str = DEFAULT_TTS_MODEL,
    max_retries: int = 2,
) -> dict:
    """Synthesize speech via google-genai SDK and write a valid WAV file."""
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY is not set. Export GEMINI_API_KEY in your shell before running."
        )

    try:
        from google import genai
        from google.genai import types
    except ImportError as exc:
        raise RuntimeError(
            "Missing google-genai SDK. Install with: uv pip install google-genai"
        ) from exc

    output_wav.parent.mkdir(parents=True, exist_ok=True)
    last_error: Exception | None = None

    for attempt in range(1, max_retries + 1):
        use_alarm = threading.current_thread() is threading.main_thread()
        old_handler = None
        if use_alarm:
            def _on_alarm(signum, frame):  # noqa: ARG001
                raise TimeoutError("Gemini TTS request timed out after 150s")

            old_handler = signal.signal(signal.SIGALRM, _on_alarm)
            signal.alarm(150)

        try:
            if "3.8" in model or "interactions" in model:
                client = genai.Client(
                    api_key=api_key,
                    http_options={"api_version": "v1beta", "timeout": 120_000},
                )
                interaction = client.interactions.create(
                    model=model,
                    input=[
                        {
                            "type": "user_input",
                            "content": [
                                {
                                    "type": "text",
                                    "text": text,
                                    "annotations": [
                                        {
                                            "type": "speech_metadata",
                                            "style": style_prompt,
                                        }
                                    ],
                                }
                            ],
                        }
                    ],
                    response_format={"type": "audio"},
                    generation_config={"speech_config": [{"voice": voice_name}]},
                    timeout=90.0,
                )
                raw = _extract_audio_from_interaction(interaction)
                used_model = model
            else:
                client = genai.Client(
                    api_key=api_key,
                    http_options={"timeout": 120_000},
                )
                prompt = f"Style direction: {style_prompt}\n\nRead aloud:\n{text}"
                response = client.models.generate_content(
                    model=model,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        response_modalities=["AUDIO"],
                        speech_config=types.SpeechConfig(
                            voice_config=types.VoiceConfig(
                                prebuilt_voice_config=types.PrebuiltVoiceConfig(
                                    voice_name=voice_name
                                )
                            )
                        ),
                    ),
                )
                raw = _extract_audio_from_generate_content(response)
                used_model = model

            wav_bytes = ensure_wav_bytes(raw)
            output_wav.write_bytes(wav_bytes)
            return {"model": used_model, "voice": voice_name, "bytes": len(wav_bytes)}

        except Exception as exc:  # noqa: BLE001
            last_error = exc
            # If 3.8 Interactions endpoint fails with model-not-found / unsupported, fallback once.
            err_msg = str(exc).lower()
            if (
                model == DEFAULT_TTS_MODEL
                and ("not found" in err_msg or "unsupported" in err_msg or "404" in err_msg)
            ):
                model = FALLBACK_TTS_MODEL
                continue
            if attempt == max_retries:
                break
            delay = min(30.0, (2 ** attempt) + random.uniform(0.2, 1.0))
            time.sleep(delay)
        finally:
            if use_alarm:
                signal.alarm(0)
                if old_handler is not None:
                    signal.signal(signal.SIGALRM, old_handler)

    raise RuntimeError(f"Gemini TTS failed after {max_retries} attempts: {last_error}")
