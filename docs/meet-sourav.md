# Meet Sourav

An overlay on the home page: an animated character on one side, five short narrated chapters on the other. It opens from the "Meet Sourav" button in the hero.

**The character is `public/avatar/sourav.glb`: a MetaPerson Creator export made from one photograph of Sourav, then groomed and dressed by `scripts/avatar/enhance-model.py`.** The export supplies the face, body, a 73-bone skeleton with fingers and ARKit facial blendshapes, but only a painted-on buzz cut, a faint beard and a stock T-shirt. The enhance step keeps all of that and adds a swept-back quiff with short sides (a mesh grown from the hairline in the face texture, with a tiling strand texture), a dense beard and brows (the texture's own beard and brow shapes, darkened, plus a little volume on the jaw), a dark emerald hoodie fitted over the T-shirt and arms it replaces, charcoal trousers and white sneakers (the export's texture recoloured), a slightly enlarged head, and a pair of glasses in a mesh named `Glasses`. The site hides that mesh by default and shows a glasses button in the controls whenever the model contains one.

To install a new export: `npm run avatar:import -- ~/Downloads/model.glb`. That fixes the eyes (the export's irises render pale grey in a browser), runs the enhance step, compresses the file (about 17 MB to 2.4 MB, about 145,000 triangles) and writes the seven body animations for its skeleton to `public/avatar/animations/clips.glb` (`scripts/avatar/build-clips.py`, any T-posed rig with Mixamo bone names). Lip-sync on this kind of model uses ARKit blendshapes: each mouth shape is a recipe in `ARKIT_MOUTH` in `animation-controller.ts`. The enhance step measures the export (eye bones, ear position, T-shirt, wrists) instead of assuming fixed coordinates, but it has only been run on this one export; check renders after importing another.

An earlier character sculpted entirely in code is still available: `npm run avatar:model` regenerates it (it overwrites `sourav.glb`; delete `animations/clips.glb` when using it, since it carries its own clips).

### How the code-sculpted model is made

Every part is a signed distance field: shapes blended into one surface, then meshed with marching cubes. Beard, moustache, brows and the short sides of the hair are shells grown from the face surface, so they follow the jaw. The mouth is sculpted open and then closed, which gives the mesh a real cavity for the visemes. Skin weights come from comparing each bone's own part of the field. Colour is per vertex; there are no textures. Output: about 232,000 triangles, 1.3 MB after meshopt.

To change the look, edit the fields or colours in the script and run `npm run avatar:model`. To replace it with an artist's or a generator's model, overwrite `sourav.glb`; nothing else changes.

## How it fits together

| File | Job |
|---|---|
| `src/data/avatarScripts.ts` | Every word the avatar says, the chapter order, each chapter's gesture and its "explore" link, and which projects it links to. Edit copy here. |
| `src/lib/avatar.ts` | Runs at build time. Checks which files exist in `public/avatar/` and passes the list to the page. |
| `src/components/meet-sourav/meet-sourav-launcher.tsx` | The hero button. Loads the overlay on demand. |
| `meet-sourav.tsx` | The overlay, a native `<dialog>`. |
| `use-narration.ts` | Playback: chapters, audio, captions, progress, and which state the avatar is in. |
| `voice-player.ts` | `VoiceProvider` interface and the prerecorded-audio implementation. |
| `lip-sync.ts` | Mouth cues to mouth shapes. Knows nothing about three.js or any model. |
| `animation-controller.ts` | The seven avatar states: clip names and fallbacks for a GLB, poses for the placeholder. |
| `avatar-stage.tsx` | Picks the 3D scene or the static portrait; stops rendering when hidden. |
| `avatar-scene.tsx`, `avatar-model.tsx`, `placeholder-avatar.tsx` | The three.js side, in its own chunk. |
| `conversation.ts` | Types for a future question-and-answer mode. Not implemented. |
| `scripts/avatar/` | Generates audio, mouth cues and captions. |

What loads when (production build, uncompressed sizes):

- Page load: nothing from this feature beyond the button.
- Opening the overlay: the overlay code (24 KB) and the 3D chunk (956 KB, 262 KB gzipped).
- Starting a chapter: that chapter's MP3 (65 to 102 KB), cue file and captions. Other chapters load when reached.

Asset files are detected when the server starts or the site builds. After adding or removing anything in `public/avatar/`, restart `npm run dev`.

## Adding the real character

1. Get a rigged GLB that meets the requirements below.
2. Save it as `public/avatar/sourav.glb`.
3. Restart the dev server and open Meet Sourav. The placeholder is gone and the model is in its place.
4. Look at the browser console. In development it prints what the model supports, for example:

   ```
   [meet-sourav] model capabilities {"clips":{"idle":"Idle","greeting":"Wave",...},
     "ownClips":["idle","greeting","talking"],"mouth":"visemes","blink":true,"headBone":true}
   ```

   `window.__meetSouravRig` holds the controller for inspection. Neither exists in a production build.

If the file fails to load or parse, the placeholder is shown and the error is logged.

### Where to get one

The model has to look like Sourav, so it starts from his photographs: a sharp front view, a three-quarter view and a true side profile, neutral expression, even light, no glasses. Keep those photographs out of `public/`.

Options, as found on the vendors' own sites in December 2026. Prices, beard handling and exact morph-target names could not be confirmed inside the apps; check the export with the console line above before relying on it.

| Route | Input | What you get | Cost and terms |
|---|---|---|---|
| **MetaPerson Creator** (Avatar SDK) | One front photo, uploaded to their servers | GLB with a Mixamo-compatible skeleton and a 15-viseme set documented as identical to the Oculus visemes, which this loader maps without changes. Realistic or lightly stylised. Hair is generated from the photo; beards exist but from-photo beard quality is unconfirmed. | First avatar free at reduced detail; later exports cost credits. Their privacy policy lets them use uploaded images to improve their products and gives no retention period; deletion is by email request. |
| **Avaturn** | Three photos (front and both sides), uploaded | GLB with ARKit blendshapes and visemes, Mixamo-compatible. Realistic only. Only the "T2" body type animates the face, and they describe it as less recognisable. Hair and clothes come from presets. | Free. Terms ask for credit with a link and notice before commercial use, and the licence is revocable. No fixed retention period. |
| **Commission a character artist** | The photographs and the requirements below | Exactly the stylised look wanted, with the rig built to this spec. | Paid, slowest, best result. |
| **Image-to-3D generators** (Meshy and similar) | One photo, uploaded | A textured body with an automatic body rig and **no face rig**. Visemes and blink would have to be sculpted by hand in Blender. | Not recommended here. |

Ready Player Me, the usual answer to this question, shut down in January 2026.

**Body animations** can come from a mocap library (Mixamo, for example) retargeted onto the same skeleton, then exported either inside `sourav.glb` or as separate files.

An image generator's picture of a character is not a model. It has no skeleton and no blendshapes and cannot be used here.

### GLB requirements

| | Requirement |
|---|---|
| Format | glTF 2.0 binary (`.glb`), one file, textures embedded. |
| Orientation | Y up, facing +Z (the glTF default). Any size or origin: the loader scales the model to 1.72 units tall and stands it on the ground. |
| Skeleton | One armature. A bone with `head` in its name is needed for the head movements the code adds. A bone with `jaw` in its name is used for the mouth only if there are no facial morph targets. |
| Animation clips | Named so they can be matched to states (below). Clips should loop cleanly. Only an idle clip is essential. |
| Mouth | Morph targets (blendshapes) on the face mesh. Preferred: the Oculus viseme set (`viseme_PP`, `viseme_FF`, `viseme_kk`, `viseme_nn`, `viseme_aa`, `viseme_E`, `viseme_O`, `viseme_U`, optional `viseme_sil`). Alternative: nine targets named `mouth_A` to `mouth_H` and `mouth_X`, one per Rhubarb shape. Fallback: ARKit `jawOpen`, `mouthPucker` or `mouthFunnel`, `mouthSmileLeft`, `mouthSmileRight`. |
| Blink | `eyeBlinkLeft` and `eyeBlinkRight`, or a single `eyesClosed` or `blink`. |
| Size | Aim for under 3 MB: at most about 30k triangles, textures 1024 px or smaller. |
| Compression | Meshopt, not Draco. The Draco decoder would have to be fetched from a third-party CDN, so it is switched off. Example: `npx @gltf-transform/cli optimize in.glb sourav.glb --compress meshopt --texture-compress webp --texture-size 1024` |

Morph-target and clip names are matched without regard to case.

### Clip names and fallbacks

A clip matches a state when its name equals one of these words or contains it as a whole word (`Armature|Wave` and `wave_01` both match `wave`).

| State | Names looked for | If none is found |
|---|---|---|
| idle | idle, breathing, stand, standing | the model's first clip, or a still pose |
| greeting | greeting, wave, waving, hello | idle |
| talking | talking, talk, speaking | idle, plus a small head nod |
| listening | listening, listen | idle, plus a head tilt |
| thinking | thinking, think | listening |
| explaining | explaining, explain, presenting, gesture | talking |
| celebrating | celebrating, celebrate, cheer, victory, clap | greeting |

Extra clips can live in `public/avatar/animations/*.glb`. They must use the same bone names as `sourav.glb`. Every `.glb` in that folder is loaded with the model.

The lists are `CLIP_NAMES` and `STATE_FALLBACK` in `animation-controller.ts`.

## Narration audio

Files, per chapter id (`intro`, `journey`, `skills`, `projects`, `future`):

```
public/avatar/audio/<id>.mp3       the voice
public/avatar/lipsync/<id>.json    mouth cues (Rhubarb JSON)
public/avatar/captions/<id>.json   caption lines with start and end times
```

A chapter with no MP3 still plays, as timed captions with a note that it has no voice yet.

### Option A: record it yourself (best)

It is your avatar; your own voice is the right one. Record one take per chapter, reading the text in `avatarScripts.ts` exactly, in a quiet room. Save them as `intro.wav`, `journey.wav`, `skills.wav`, `projects.wav` and `future.wav` (MP3, M4A and FLAC also work) in one folder, then:

```bash
scripts/avatar/setup.sh                          # once; see below
npm run avatar:voice -- --recordings ~/path/to/takes
```

This trims silence, evens out the loudness, encodes each take as a 64 kbps mono MP3, and writes matching cue and caption files. Two optional flags shape a recording: `--tempo 0.92` slows it without changing its pitch, and `--body 4` adds low-end weight (a shelf of that many dB under 180 Hz with gentle compression).

A folder of takes named by chapter id is the whole interface. Whatever produces them (a microphone, the local clone below, a hosted service later) plugs in the same way, and nothing in the site knows which it was.

### Option B: clone your own voice, on this machine (what is shipped)

The shipped narration is a clone of Sourav's voice, made from a 13 second clip of an existing recording of him. It is synthetic speech in his voice, not a recording of him saying these sentences.

```bash
scripts/avatar/setup-clone.sh                    # once: Chatterbox env, about 1.5 GB, plus about 3 GB of model weights on first run
npm run avatar:clone -- --reference ~/voice/me.wav --out ~/voice/takes
npm run avatar:voice -- --recordings ~/voice/takes
```

- **Model**: Chatterbox by Resemble AI, MIT licence. It runs on this machine (Apple GPU or CPU). The only network use is the one-time model download; the reference clip and the takes are never uploaded. Its output carries Resemble's inaudible Perth watermark, which marks it as generated.
- **Reference**: 10 to 20 seconds of you speaking clearly, one voice, no music, no clipping. Cut it from a recording you already have, without changing the original: `ffmpeg -ss 5.36 -to 18.3 -i voice_raw.wav -ac 1 -ar 24000 me.wav`.
- **Takes**: each chapter is generated `--takes` times (default 3). Every take is transcribed back with whisper and compared with the script (`match`), and compared with the reference by the model's speaker encoder (`voice`). The best is saved as `<id>.wav`; the others stay beside it as `<id>.take0.wav` and so on, so you can listen and swap one in by copying it over `<id>.wav`.
- **Options**: `--only intro,skills`, `--takes 5`, `--seed 11` (different takes), `--exaggeration 0.5` (higher is more animated), `--cfg 0.5` (lower is slower and looser), `--compare other.wav` (score likeness against a second recording).
- **Listen before publishing.** The two scores catch dropped words and a wrong voice. They do not hear a mispronounced name or an odd stress.
- Keep the reference and the takes outside the repository. Everything under `public/` is published.
- Only clone a voice that is yours.

Roughly 1 to 2 minutes per take on an Apple Silicon laptop, and it wants about 6 GB of free memory.

### Option C: a stock synthetic voice

```bash
scripts/avatar/setup.sh                          # once: Python env + Kokoro model, about 340 MB, in ~/.cache/kokoro
npm run avatar:voice                             # all chapters
npm run avatar:voice -- --only skills            # one chapter
npm run avatar:voice -- --voice am_puck --speed 0.95
```

Kokoro runs on your machine, offline, with no account and no fee (model Apache-2.0, runtime MIT). It is a generic American English voice (`am_michael` by default) and was the first version's narration; it is kept as a fallback only.

`avatarScripts.ts` holds respellings for words a synthetic voice gets wrong: `clonePronunciations` for Option B (Sourav is written "Saurav" and Kashyap "Kash-yap" for the model) and `pronunciations` for Option C. To try another spelling for one run, use `--say "Kashyap=Kash-yap"`. Captions always show the text as written.

Requirements for every option: Node 23.6 or newer, `ffmpeg`, and `whisper-cli` from whisper.cpp with a model at `~/.cache/whisper/ggml-base.en.bin` (or set `WHISPER_MODEL`). On macOS: `brew install ffmpeg whisper-cpp`. Without whisper the script still runs but spreads words evenly, and the lip-sync is visibly looser.

Whenever a chapter's text changes, regenerate that chapter, or the voice and the captions will disagree.

## Mouth cues

The lip-sync engine reads Rhubarb Lip Sync's JSON export: a list of `{ "start", "end", "value" }` cues, where `value` is a mouth shape from `A` to `H`, or `X` for rest.

### What is shipped

The cue files in the repo were **not** made by Rhubarb. Rhubarb's macOS download is Intel-only and the machine this was built on has no Rosetta, so `scripts/avatar/voice.py` writes the same format a different way:

1. whisper.cpp times each word.
2. Each word is trimmed to where the recording is audible, so pauses close the mouth.
3. espeak turns the word into phonemes and each phoneme maps to a Rhubarb shape.
4. The phonemes share the word's time span.

Word timing is measured. Timing inside a word is estimated.

### Using Rhubarb itself

On a machine that can run it (Linux, Windows, an Intel Mac, or Apple silicon with Rosetta), download it from <https://github.com/DanielSWolf/rhubarb-lip-sync/releases>, then for each chapter:

```bash
ffmpeg -i public/avatar/audio/intro.mp3 intro.wav
printf '%s' "Hey! I'm Sourav Kashyap. ..." > intro.txt      # the chapter text; improves recognition
rhubarb -f json --extendedShapes GHX -d intro.txt -o public/avatar/lipsync/intro.json intro.wav
```

Rhubarb reads WAV or Ogg, not MP3. Its output replaces the generated file as is.

### When a model or a cue file is missing

| Situation | What happens |
|---|---|
| Audio and cues, model has visemes | Each Rhubarb shape drives its morph target. |
| Model has only ARKit shapes or a jaw bone | Shapes are reduced to jaw opening, lip rounding and width. Coarser: lips do not close on P, B, M with a jaw bone alone. |
| Model has neither | The mouth does not move. Body animation and captions are unaffected. |
| Audio but no cue file | The mouth opens with the loudness of the voice. It follows syllables, not phonemes. |
| No audio | The mouth stays closed. |

The mouth is never animated at random.

## Editing the script

Everything is in `src/data/avatarScripts.ts`: the welcome text, chapter text, navigation labels, gestures, "explore" links and the project list. Project names and URLs come from `projects` in `src/content/site.ts` by slug, and the build fails if a slug does not exist there. The same rule as the rest of the site applies: nothing invented.

## Developing and testing

```bash
npm install
npm run dev          # http://localhost:3000, then "Meet Sourav" in the hero
npm run typecheck
npm run lint
npm run build && npm start
```

Things to try by hand:

- Start, pause, resume, replay, mute, captions.
- Pick a chapter while playing (it starts by itself) and while paused (it waits for play).
- Let a chapter finish: the next follows. Let the last one finish: the avatar celebrates and stops.
- Close with the button and with Escape while audio is playing. It must go silent at once.
- A phone, in both orientations.
- Reduced motion (macOS: System Settings, Accessibility, Display, Reduce motion): poses still change, but swaying, bouncing and waving stop.
- No WebGL: in Chrome, launch with `--disable-gpu --disable-software-rasterizer`, or disable hardware acceleration and block WebGL. The stage shows the portrait and everything else works.
- Rename an MP3 and restart: that chapter runs as captions only.

## Future: asking questions

Not built. `conversation.ts` defines the contract so that it can be added without touching the 3D code: a `ConversationProvider` returns text, optionally with a `VoiceClip` and mouth cues, and the reply plays through the same pipeline as a chapter. The provider must call a server route on this site that holds the model API key and answers only from `src/content/site.ts`. A key must never be shipped to the browser.

## Known limits

- The character's face comes from a photo-to-avatar service and its hair, beard, hoodie and glasses from a script. It is recognisable as Sourav (face shape, beard line, brows and hairline come from his photograph) but it is not a portrait: the eyes are the generator's, the quiff is one sculpted mass with a strand texture (no loose strands), the beard is painted with a few millimetres of volume, and the hood on the back is a simple draped shape. A character artist's sculpt is still the route to a truly premium likeness.
- The glasses are a plain wire frame without lenses.
- About 145,000 triangles and a 2.4 MB download. Fine on laptops and recent phones (60 fps in headless Chrome on an M-series Mac) but not measured on an older phone.
- The voice is a clone, generated from 13 seconds of Sourav's speech. It has not been listened to by the person who generated it. It was checked two ways: transcribed back with whisper (every chapter matches the script, including "Sourav Kashyap" and "Dabba Dash"), and compared with the reference by a speaker encoder (0.91 to 0.94 similarity). Neither check hears accent, stress or naturalness. Listen to all five chapters before publishing.
- Whisper sometimes squeezes the first words of a clip into a few milliseconds. `voice.py` detects that and shares the time out by word length, so those words' mouth shapes are estimated, not measured.
- Tested in headless Chrome on macOS, at desktop, tablet and phone viewport sizes. Not tested on a real phone, or in Safari or Firefox. Audio starts inside the click handler specifically for iOS Safari, but that has not been confirmed on a device.
- After the last chapter ends, picking a chapter selects it and waits for Play.
- three.js is pinned to 0.182. From 0.183 it logs a deprecation warning for `THREE.Clock`, which React Three Fiber 9 still uses. Unpin once Fiber has moved to `THREE.Timer`.
- The parsed model stays in memory after the overlay closes so that reopening is instant. GPU memory, audio and the WebGL context are released.
