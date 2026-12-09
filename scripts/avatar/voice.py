#!/usr/bin/env python3
"""Narration builder for the Meet Sourav avatar. Run through voice.mjs, not directly.

For each chapter it produces three files under public/avatar:

  audio/<id>.mp3      Kokoro speech (or your own recording), loudness-normalised
  lipsync/<id>.json   mouth cues in Rhubarb Lip Sync's JSON format
  captions/<id>.json  one line per sentence, with measured start and end times

How the mouth cues are made
---------------------------
This is NOT Rhubarb. It writes the same file format, so a file exported by the
real Rhubarb can replace any of these without a code change.

  1. whisper.cpp gives a start and end time for every spoken word.
  2. whisper's word times run into the pauses, so each word is trimmed to the
     part of its span where the recording is actually audible.
  3. espeak (through kokoro-onnx) turns each word into phonemes, and each
     phoneme maps to one of Rhubarb's nine mouth shapes.
  4. A word's phonemes share its time span, vowels getting a longer share than
     consonants.

Word boundaries are therefore measured, and phoneme boundaries inside a word
are estimated. Without whisper-cli the words fall back to an even spread
between the first and last audible moments, which is noticeably looser.
"""
import difflib
import json
import os
import re
import shutil
import subprocess
import sys

import numpy as np
import soundfile as sf

job = json.load(open(sys.argv[1]))
OUT, WORK = job["out"], job["work"]
PRON = job["pronunciations"]

VOWELS = set("aɑæʌəɐeɛiɪoɔuʊɜɝɚAIOWYᵊᵻ")
SHAPES = {}
for chars, shape in [
    ("pbm", "A"),                       # lips together
    ("fv", "G"),                        # teeth on the lower lip
    ("l", "H"),                         # tongue up
    ("wuʊ", "F"),                       # puckered
    ("oɔɜɝɚɹr", "E"),                   # slightly rounded
    ("ɑa", "D"),                        # wide open
    ("ɛæʌəɐeᵊ", "C"),                   # open
    ("iɪjtdkgɡnŋszʃʒθðhɾʔxᵻ", "B"),     # teeth close together
]:
    for ch in chars:
        SHAPES[ch] = shape
# Kokoro's one-letter diphthongs, in case a tokenizer emits them.
DIPHTHONGS = {"A": "CB", "I": "DB", "O": "EF", "W": "DF", "Y": "EB"}


def run(cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def norm(word):
    return re.sub(r"[^a-z0-9]", "", word.lower())


def spoken(word):
    """The word as the voice should say it: the respelling, with the word's own punctuation kept."""
    for written, said in PRON.items():
        if written in word:
            return word.replace(written, said)
    return word


def phoneme_shapes(tokenizer, word):
    """[(shape, weight)] for one written word."""
    ipa = tokenizer.phonemize(spoken(word), "en-us")
    out = []
    for ch in ipa:
        if ch == "ː" and out:
            out[-1][1] += 0.6
        elif ch in DIPHTHONGS:
            out += [[s, 0.9] for s in DIPHTHONGS[ch]]
        elif ch in SHAPES:
            out.append([SHAPES[ch], 1.5 if ch in VOWELS else 1.0])
    return out


def whisper_words(wav16):
    """[(word, start, end)] from whisper.cpp, or None if it is not installed."""
    exe = shutil.which("whisper-cli")
    if not exe or not os.path.exists(job["whisperModel"]):
        return None
    base = wav16[:-4]
    run([exe, "-m", job["whisperModel"], "-f", wav16, "-ojf", "-of", base, "-ml", "1", "-sow", "-np"])
    segments = json.load(open(base + ".json"))["transcription"]
    words = [(s["text"].strip(), s["offsets"]["from"] / 1000, s["offsets"]["to"] / 1000) for s in segments]
    return [w for w in words if norm(w[0])]


def audible(samples, rate):
    """Per 10 ms frame: is the recording audible there."""
    hop = rate // 100
    n = len(samples) // hop
    rms = np.sqrt(np.mean(samples[: n * hop].reshape(n, hop) ** 2, axis=1))
    return rms > max(rms.max() * 0.045, 1e-4)


def trim(voiced, start, end):
    """Shrinks a span to the audible part inside it. Returns None for a span with no sound."""
    a, b = int(start * 100), min(len(voiced), int(end * 100) + 1)
    idx = np.flatnonzero(voiced[a:b])
    if len(idx) == 0:
        return None
    return (a + idx[0]) / 100, (a + idx[-1] + 1) / 100


def word_spans(words, heard, voiced, duration):
    """A (start, end) for every script word, using whisper's words where they line up."""
    spans = [None] * len(words)
    if heard:
        matcher = difflib.SequenceMatcher(a=[norm(w) for w in words], b=[norm(h[0]) for h in heard], autojunk=False)
        for tag, i1, i2, j1, j2 in matcher.get_opcodes():
            if tag == "equal":
                for k in range(i2 - i1):
                    spans[i1 + k] = (heard[j1 + k][1], heard[j1 + k][2])
            elif tag == "replace" and j2 > j1:
                # Misheard words (a name, a product): share the span whisper gave that stretch, by length.
                t0, t1 = heard[j1][1], heard[j2 - 1][2]
                sizes = [max(1, len(norm(w))) for w in words[i1:i2]]
                t = t0
                for k, size in enumerate(sizes):
                    step = (t1 - t0) * size / sum(sizes)
                    spans[i1 + k] = (t, t + step)
                    t += step
    # Anything still unplaced is spread evenly between its placed neighbours.
    edges = np.flatnonzero(voiced)
    first, last = (edges[0] / 100, (edges[-1] + 1) / 100) if len(edges) else (0.0, duration)
    i = 0
    while i < len(spans):
        if spans[i] is not None:
            i += 1
            continue
        j = i
        while j < len(spans) and spans[j] is None:
            j += 1
        t0 = spans[i - 1][1] if i else first
        t1 = spans[j][0] if j < len(spans) else last
        for k in range(i, j):
            spans[k] = (t0 + (t1 - t0) * (k - i) / (j - i), t0 + (t1 - t0) * (k - i + 1) / (j - i))
        i = j
    spans = respread(words, spans)
    return [trim(voiced, s, e) or (s, e) for s, e in spans]


# Nobody says a word in less than this, or a run of words at less than this each.
MIN_WORD, MIN_RATE = 0.05, 0.12


def respread(words, spans):
    """Repairs words whisper squeezed into an instant, which it tends to do at the very start of a clip.

    A squeezed word is grouped with its neighbours until the group has a believable amount of
    time, and the group's time is then shared out by word length.
    """
    spans = list(spans)
    i = 0
    while i < len(spans):
        if spans[i][1] - spans[i][0] >= MIN_WORD:
            i += 1
            continue
        a, b = i, i + 1
        while spans[b - 1][1] - spans[a][0] < MIN_RATE * (b - a):
            if b < len(spans):
                b += 1
            elif a > 0:
                a -= 1
            else:
                break
        t0, t1 = spans[a][0], spans[b - 1][1]
        sizes = [max(1, len(norm(w))) for w in words[a:b]]
        t = t0
        for k, size in enumerate(sizes):
            step = (t1 - t0) * size / sum(sizes)
            spans[a + k] = (t, t + step)
            t += step
        i = b
    return spans


def mouth_cues(words, spans, tokenizer, duration):
    cues = []

    def add(start, end, shape):
        if end - start < 0.005:
            return
        if cues and cues[-1]["value"] == shape and abs(cues[-1]["end"] - start) < 0.005:
            cues[-1]["end"] = end
        else:
            cues.append({"start": start, "end": end, "value": shape})

    t = 0.0
    for word, (start, end) in zip(words, spans):
        start = max(start, t)
        if end <= start:
            continue
        if start - t >= 0.09:
            add(t, start, "X")          # a real pause: mouth at rest
        elif cues:
            cues[-1]["end"] = start     # too short to close the mouth for
        else:
            add(t, start, "X")
        shapes = phoneme_shapes(tokenizer, word)
        total = sum(w for _, w in shapes)
        at = start
        for shape, weight in shapes:
            step = (end - start) * weight / total
            add(at, at + step, shape)
            at += step
        t = end if shapes else start
    add(t, duration, "X")
    return [{"start": round(c["start"], 2), "end": round(c["end"], 2), "value": c["value"]} for c in cues]


def captions(words, spans, duration):
    """One line per sentence. A sentence ends at a word that ends in . ! or ?, so "Node.js," does not split."""
    lines, first = [], 0
    for i, word in enumerate(words):
        if re.search(r"[.!?][\"')\]]*$", word) or i == len(words) - 1:
            lines.append({"start": round(spans[first][0], 2), "text": " ".join(words[first:i + 1])})
            first = i + 1
    for line, following in zip(lines, lines[1:] + [None]):
        line["end"] = following["start"] if following else round(duration, 2)
    if lines:
        lines[0]["start"] = 0.0
    return [{"start": l["start"], "end": l["end"], "text": l["text"]} for l in lines]


def main():
    from kokoro_onnx.tokenizer import Tokenizer

    tokenizer = Tokenizer()
    kokoro = None
    for sub in ("audio", "lipsync", "captions"):
        os.makedirs(os.path.join(OUT, sub), exist_ok=True)

    for chapter in job["chapters"]:
        cid, text = chapter["id"], chapter["text"]
        words = text.split()
        raw = os.path.join(WORK, f"{cid}-raw.wav")

        if job["recordings"]:
            source = next(
                (p for ext in ("wav", "mp3", "m4a", "flac")
                 if os.path.exists(p := os.path.join(job["recordings"], f"{cid}.{ext}"))),
                None,
            )
            if not source:
                print(f"  {cid}: no recording found in {job['recordings']}, skipped")
                continue
            how = f"recording {os.path.basename(source)}"
        else:
            if kokoro is None:
                from kokoro_onnx import Kokoro

                kokoro = Kokoro(os.path.join(job["models"], "kokoro-v1.0.onnx"),
                                os.path.join(job["models"], "voices-v1.0.bin"))
            said = " ".join(spoken(w) for w in words)
            samples, rate = kokoro.create(said, voice=job["voice"], speed=job["speed"], lang="en-us")
            sf.write(raw, np.asarray(samples, dtype=np.float32), rate)
            source, how = raw, f"Kokoro {job['voice']}"

        # Trim silence at both ends, even out the loudness, and encode small: mono speech at 64 kbps.
        mp3 = os.path.join(OUT, "audio", f"{cid}.mp3")
        edge = "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08"
        # Optional shaping for a recording: --tempo slows it without changing the pitch, and --body
        # adds low-end weight (a shelf under 180 Hz, a little off the nasal band, gentle compression).
        shape = ""
        if job["recordings"]:
            if abs(job.get("tempo", 1) - 1) > 0.005:
                shape += f"atempo={job['tempo']:.3f},"
            if job.get("body", 0) > 0:
                shape += (f"bass=g={job['body']:.1f}:f=180:w=0.7,equalizer=f=900:t=q:w=1.2:g=-1.5,"
                          "acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120:makeup=1.5,")
        run(["ffmpeg", "-y", "-i", source,
             "-af", f"{edge},areverse,{edge},areverse,{shape}loudnorm=I=-16:TP=-1.5:LRA=11",
             "-ac", "1", "-ar", "44100", "-codec:a", "libmp3lame", "-b:a", "64k", mp3])

        # Time everything against the file the browser will actually play.
        wav16 = os.path.join(WORK, f"{cid}.wav")
        run(["ffmpeg", "-y", "-i", mp3, "-ac", "1", "-ar", "16000", wav16])
        samples, rate = sf.read(wav16, dtype="float32")
        duration = len(samples) / rate
        voiced = audible(samples, rate)
        heard = whisper_words(wav16)
        spans = word_spans(words, heard, voiced, duration)

        cues = mouth_cues(words, spans, tokenizer, duration)
        json.dump(
            {
                "metadata": {
                    "soundFile": f"audio/{cid}.mp3",
                    "duration": round(duration, 2),
                    "generator": "scripts/avatar/voice.py"
                    + (" (whisper word timings + espeak phonemes)" if heard else " (even word spread + espeak phonemes)"),
                },
                "mouthCues": cues,
            },
            open(os.path.join(OUT, "lipsync", f"{cid}.json"), "w"),
            indent=1,
        )
        json.dump(captions(words, spans, duration),
                  open(os.path.join(OUT, "captions", f"{cid}.json"), "w"), indent=1, ensure_ascii=False)
        timing = "whisper word timings" if heard else "NO whisper-cli: even word spread"
        print(f"  {cid}: {duration:5.2f}s  {os.path.getsize(mp3) // 1024} KB  {len(cues)} cues  ({how}; {timing})", flush=True)


main()
# onnxruntime can abort while the interpreter shuts down, after every file is written. Leave without teardown.
sys.stdout.flush()
sys.stderr.flush()
os._exit(0)
