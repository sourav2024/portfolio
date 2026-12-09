#!/usr/bin/env python3
"""Speaks the avatar's chapters in a cloned voice, entirely on this machine.

Run through clone-voice.mjs. It writes one WAV per chapter into a folder of
"takes", which `npm run avatar:voice -- --recordings <folder>` then turns into
the MP3, mouth cues and captions exactly as it would for a human recording.
Nothing here uploads anything: the model (Chatterbox, MIT licence) is
downloaded once and then runs offline, and the reference recording never
leaves the disk.

Only clone a voice you have the right to use: your own.

Each chapter is generated several times and the take whose transcription
(whisper.cpp) is closest to the script is kept, because a cloning model
sometimes drops or mangles a word. Each take is also compared with the
reference by the model's own speaker encoder ("voice" below, 1.0 = identical
timbre); that number breaks ties and tells you which reference clip clones
best. Neither number replaces listening to the result.
"""
import difflib
import json
import os
import re
import shutil
import subprocess
import sys

import librosa
import torch
import torchaudio

job = json.load(open(sys.argv[1]))
os.makedirs(job["out"], exist_ok=True)


def norm(text):
    return re.sub(r"[^a-z0-9 ]", "", text.lower()).split()


def heard(wav):
    """What whisper hears in a take, or None when whisper-cli is not installed."""
    exe = shutil.which("whisper-cli")
    if not exe or not os.path.exists(job["whisperModel"]):
        return None
    wav16 = wav[:-4] + ".16k.wav"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", wav, "-ac", "1", "-ar", "16000", wav16], check=True)
    out = subprocess.run([exe, "-m", job["whisperModel"], "-f", wav16, "-np", "-nt"],
                         capture_output=True, text=True).stdout
    os.remove(wav16)
    return out.strip()


def spoken(text):
    for written, said in job["pronunciations"].items():
        text = text.replace(written, said)
    return text


from chatterbox.tts import ChatterboxTTS

device = "mps" if torch.backends.mps.is_available() else "cpu"
model = ChatterboxTTS.from_pretrained(device=device)



def voiceprint(path):
    wav, _ = librosa.load(path, sr=16000)
    return model.ve.embeds_from_wavs([wav], sample_rate=16000, as_spk=True)


target = voiceprint(job.get("compare") or job["reference"])

for chapter in job["chapters"]:
    cid, text = chapter["id"], chapter["text"]
    best = None
    for attempt in range(job["takes"]):
        torch.manual_seed(job["seed"] + attempt)
        wav = model.generate(
            spoken(text),
            audio_prompt_path=job["reference"],
            exaggeration=job["exaggeration"],
            cfg_weight=job["cfgWeight"],
        )
        path = os.path.join(job["out"], f"{cid}.take{attempt}.wav")
        torchaudio.save(path, wav.cpu(), model.sr)
        seconds = wav.shape[-1] / model.sr
        said = heard(path)
        score = 1.0 if said is None else difflib.SequenceMatcher(a=norm(text), b=norm(said)).ratio()
        voice = float(model.ve.voice_similarity(voiceprint(path), target))
        print(f"  {cid} take {attempt}: {seconds:5.1f}s  match {score:.2f}  voice {voice:.2f}  {'' if said is None else said[:90]}", flush=True)
        if best is None or (round(score, 2), voice) > (round(best[0], 2), best[2]):
            best = (score, path, voice)
    final = os.path.join(job["out"], f"{cid}.wav")
    shutil.copyfile(best[1], final)
    print(f"  {cid}: kept {os.path.basename(best[1])} (match {best[0]:.2f}, voice {best[2]:.2f})", flush=True)

sys.stdout.flush()
os._exit(0)
