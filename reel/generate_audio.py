"""Generate synced neural voiceover, ambient music bed, word timings, and timeline.json for Folio Reel."""

from __future__ import annotations

import asyncio
import json
import math
import subprocess
import wave
from pathlib import Path

import edge_tts
import numpy as np

BASE_DIR = Path(__file__).resolve().parent
AUDIO_DIR = BASE_DIR / "audio"
AUDIO_DIR.mkdir(parents=True, exist_ok=True)

VOICE = "en-US-AndrewNeural"
RATE = "+6%"
SAMPLE_RATE = 44100

SCENES = [
    {
        "id": "hook",
        "badge": "INTRO",
        "title": "Meet Folio",
        "text": (
            "Meet Folio — your offline-first Markdown workspace, "
            "built in pure vanilla web tech for both desktop and mobile."
        ),
        "pad_before": 0.25,
        "pad_after": 0.40,
    },
    {
        "id": "editor",
        "badge": "01 • EDITOR",
        "title": "Edit, Split & Preview",
        "text": (
            "Write effortlessly with Edit, Split, and Preview modes, "
            "live word counts, callouts, tables, and code blocks with one-click copy."
        ),
        "pad_before": 0.22,
        "pad_after": 0.40,
    },
    {
        "id": "knowledge",
        "badge": "02 • KNOWLEDGE GRAPH",
        "title": "Wiki Links & Outline",
        "text": (
            "Connect your notes with Wiki Links, automatic backlinks, "
            "inline hashtags, and a live document outline."
        ),
        "pad_before": 0.22,
        "pad_after": 0.40,
    },
    {
        "id": "productivity",
        "badge": "03 • WORKFLOW",
        "title": "Checklists & Quick Jump",
        "text": (
            "Toggle task checklists directly in Preview mode, "
            "pin priority pages, and jump anywhere instantly with Control K."
        ),
        "pad_before": 0.22,
        "pad_after": 0.40,
    },
    {
        "id": "adaptive",
        "badge": "04 • ADAPTIVE PWA",
        "title": "Light, Dark & Mobile",
        "text": (
            "Switch between Warm Cream and Obsidian Dark themes, "
            "or install Folio as a standalone app with full offline caching."
        ),
        "pad_before": 0.22,
        "pad_after": 0.40,
    },
    {
        "id": "export",
        "badge": "05 • ZERO LOCK-IN",
        "title": "Portable Everywhere",
        "text": (
            "Import and export anytime in Markdown, HTML, PDF, or JSON backups. "
            "Your notes stay yours—start writing in Folio."
        ),
        "pad_before": 0.22,
        "pad_after": 1.00,
    },
]


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    )
    return float(out.strip())


async def synthesize_scene(scene: dict) -> dict:
    mp3_path = AUDIO_DIR / f"{scene['id']}.mp3"
    wav_path = AUDIO_DIR / f"{scene['id']}.wav"
    communicate = edge_tts.Communicate(scene["text"], VOICE, rate=RATE, boundary="WordBoundary")

    word_events = []
    with open(mp3_path, "wb") as f:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                word_events.append(
                    {
                        "word": chunk["text"],
                        "offset": chunk["offset"] / 10_000_000.0,
                        "duration": chunk["duration"] / 10_000_000.0,
                    }
                )

    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(mp3_path),
            "-ar",
            str(SAMPLE_RATE),
            "-ac",
            "1",
            str(wav_path),
        ],
        check=True,
    )

    speech_dur = probe_duration(wav_path)
    total_dur = scene["pad_before"] + speech_dur + scene["pad_after"]

    return {
        "id": scene["id"],
        "badge": scene["badge"],
        "title": scene["title"],
        "text": scene["text"],
        "wav": str(wav_path.relative_to(BASE_DIR)),
        "pad_before": scene["pad_before"],
        "speech_duration": round(speech_dur, 4),
        "duration": round(total_dur, 4),
        "words": word_events,
    }


def read_wav_mono(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as wf:
        frames = wf.readframes(wf.getnframes())
        data = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    return data


def write_wav_stereo(path: Path, left: np.ndarray, right: np.ndarray) -> None:
    stereo = np.stack([left, right], axis=1)
    stereo = np.clip(stereo, -0.98, 0.98)
    pcm = (stereo * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm.tobytes())


def generate_ambient_bed(total_seconds: float) -> tuple[np.ndarray, np.ndarray]:
    """Warm, minimal editorial chord pad (Fmaj7 -> Dm9 -> Bbmaj7 -> C6)."""
    n = int(math.ceil(total_seconds * SAMPLE_RATE))
    t = np.linspace(0.0, total_seconds, n, endpoint=False, dtype=np.float64)

    chords = [
        [174.61, 220.00, 261.63, 329.63],  # Fmaj7
        [146.83, 220.00, 261.63, 329.63],  # Dm9
        [116.54, 174.61, 220.00, 293.66],  # Bbmaj7
        [130.81, 196.00, 220.00, 261.63],  # C6
    ]
    chord_len = 4.0
    left = np.zeros(n, dtype=np.float64)
    right = np.zeros(n, dtype=np.float64)

    for idx in range(int(math.ceil(total_seconds / chord_len))):
        t0 = idx * chord_len
        t1 = min((idx + 1) * chord_len, total_seconds)
        i0 = int(t0 * SAMPLE_RATE)
        i1 = int(t1 * SAMPLE_RATE)
        if i1 <= i0:
            continue
        seg_t = t[i0:i1] - t0
        env = np.sin(np.pi * np.clip(seg_t / chord_len, 0.0, 1.0)) ** 0.7
        notes = chords[idx % len(chords)]
        seg_l = np.zeros_like(seg_t)
        seg_r = np.zeros_like(seg_t)
        for j, freq in enumerate(notes):
            pan = 0.5 + (j - 1.5) * 0.14
            tone = (
                0.65 * np.sin(2.0 * np.pi * freq * seg_t)
                + 0.25 * np.sin(2.0 * np.pi * (freq * 2.0) * seg_t)
                + 0.10 * np.sin(2.0 * np.pi * (freq * 0.5) * seg_t)
            )
            seg_l += tone * (1.0 - pan)
            seg_r += tone * pan
        left[i0:i1] += seg_l * env * 0.045
        right[i0:i1] += seg_r * env * 0.045

    # Soft global fade-in/out
    fade_in = min(int(0.8 * SAMPLE_RATE), n)
    fade_out = min(int(1.4 * SAMPLE_RATE), n)
    left[:fade_in] *= np.linspace(0.0, 1.0, fade_in)
    right[:fade_in] *= np.linspace(0.0, 1.0, fade_in)
    left[-fade_out:] *= np.linspace(1.0, 0.0, fade_out)
    right[-fade_out:] *= np.linspace(1.0, 0.0, fade_out)
    return left.astype(np.float32), right.astype(np.float32)


async def main() -> None:
    scene_results = []
    for sc in SCENES:
        res = await synthesize_scene(sc)
        scene_results.append(res)

    cursor = 0.0
    for sc in scene_results:
        sc["start"] = round(cursor, 4)
        sc["end"] = round(cursor + sc["duration"], 4)
        cursor += sc["duration"]

    total_duration = round(cursor, 4)
    total_samples = int(math.ceil(total_duration * SAMPLE_RATE))

    voice_track = np.zeros(total_samples, dtype=np.float32)
    duck_mask = np.ones(total_samples, dtype=np.float32)

    for sc in scene_results:
        wav_data = read_wav_mono(BASE_DIR / sc["wav"])
        start_idx = int((sc["start"] + sc["pad_before"]) * SAMPLE_RATE)
        end_idx = min(total_samples, start_idx + len(wav_data))
        count = max(0, end_idx - start_idx)
        if count > 0:
            voice_track[start_idx:end_idx] += wav_data[:count]
            pad = int(0.15 * SAMPLE_RATE)
            d0 = max(0, start_idx - pad)
            d1 = min(total_samples, end_idx + pad)
            duck_mask[d0:d1] = 0.42

    # Smooth ducking envelope
    kernel = np.ones(int(0.12 * SAMPLE_RATE), dtype=np.float32)
    kernel /= kernel.sum()
    smooth_duck = np.convolve(duck_mask, kernel, mode="same")

    bed_l, bed_r = generate_ambient_bed(total_duration)
    mix_l = bed_l[:total_samples] * smooth_duck + voice_track * 0.92
    mix_r = bed_r[:total_samples] * smooth_duck + voice_track * 0.92

    mix_path = AUDIO_DIR / "master_mix.wav"
    write_wav_stereo(mix_path, mix_l, mix_r)

    timeline = {
        "fps": 60,
        "width": 1080,
        "height": 1920,
        "total_duration": total_duration,
        "master_audio": str(mix_path.relative_to(BASE_DIR)),
        "scenes": scene_results,
    }

    (BASE_DIR / "timeline.json").write_text(json.dumps(timeline, indent=2), encoding="utf-8")
    print(f"Generated audio & timeline: {total_duration:.2f}s across {len(scene_results)} scenes")


if __name__ == "__main__":
    asyncio.run(main())
