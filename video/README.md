# Ironatomy video production guide

Give the agent a topic. It should return a **complete spoken script and a timed storyboard**. Review both before it produces audio or renders anything. Once you approve, the agent finishes the local video and checks it.

> Make an Ironatomy video about how to train glutes at home without weights.

A topic is enough. You can also specify a language, audience, length, reference, style, narrator, equipment, interaction or ending. Use those instructions in place of the defaults below. If the request is for ideas or a plan, stay at that stage.

[Existing video](crunch-vs-reverse-crunch.mp4) · [Storyboard and credits](crunch-vs-reverse-crunch.md) · [Editable scene](crunch-vs-reverse-crunch.html) · [Subtitles](crunch-vs-reverse-crunch.srt) · [Copyable brief](brief.md)

## The two stages

| When | What the agent does | Where to stop |
| --- | --- | --- |
| You give a topic | Check the facts and available movements. Choose one angle, write the script, plan each shot and save the brief. Show both the script and storyboard in chat. | Ask for approval or changes. No TTS, audio downloads, frames or render yet. |
| You give feedback | Revise the affected copy, timings and shots together. Show the revised plan. | Feedback alone does not approve the new version. |
| You approve the script and storyboard | Make the narration, time the shots, source and mix sound, animate, render, inspect and correct the result. | Deliver the files locally. Publishing is a separate request. |

Use the latest approved version. Retiming a transition to match speech is fine. Bring back a changed claim, exercise, script or creative direction for review before using it. Keep the approved copy in the brief so a later session can resume.

**Interaction is off by default.** Make the movement and explanation engaging on their own. No forced quiz, pause, challenge, countdown, comment prompt, poll or call to action. If the creator requests interaction, design it around their instructions. A prediction can work inside an MP4. Give the viewer a moment to decide before revealing the answer. A clickable choice or camera control needs a working interactive surface such as the Three.js viewer. Put the behavior and delivery format in the storyboard first.

## Stage one · Plan one useful idea

1. **Define the takeaway.** Finish the sentence “After watching, the viewer can …” Narrow a broad goal to one useful result. For “six-pack abs,” a short could teach what moves in a crunch. Avoid implying the clip predicts changes to a particular body.
2. **Check the library.** Find exercise IDs, equipment, instructions and muscle targets in [exercises.js](../src/exercises.js). Confirm each ID in [the clip library](../src/clips/index.js) and read its actual keyframes. Identify which joint moves, what stays planted and which angle shows both. Flag missing motion or equipment in the plan. Never pass off a similar movement as the requested one.
3. **Verify the claims.** Compare setup, movement and end position against a reliable exercise demonstration such as [ACE's exercise library](https://www.acefitness.org/resources/everyone/exercise-library/). Record the exact pages and what they support. For nutrition, pain, injury or medical claims, consult relevant primary guidance and keep the limits clear. Do not invent calorie counts, spot-fat-loss promises, guaranteed timelines or muscle activation percentages. Red and amber in the viewer identify the listed primary and supporting muscles. They are not force measurements.
4. **Choose a story that suits the topic.** Begin with the useful image already moving. Show one observable difference at a time. Put the camera where the viewer can verify every cue. Finish once the opening promise is fulfilled.

| Topic | First picture and opening line | What earns the rest of the watch |
| --- | --- | --- |
| Crunch vs. reverse crunch | Matching side views. “One lifts your shoulders. The other lifts your hips.” | Hold the same angle and track the moving landmark in each rep. |
| A glute bridge at home | A bridge in profile. “Here’s the top of a glute bridge.” | Freeze at the top, trace the shoulder-to-knee line, then show one controlled rep. |
| A push-up form cue | Tight shot of the shoulder and hip. “Your chest and hips travel together.” | Widen to show the whole line through the heels. Replay at normal speed. |
| A broader fitness or food question | Start with one concrete, sourced answer. | Use a relevant visual comparison or diagram. Avoid using a muscle highlight as evidence for a nutrition claim. |

### Write for the edit

Default to English, a conversational coaching voice and about 20–30 seconds. Start around 45–65 spoken words. These are editing targets. Give a movement more time if it needs it. Avoid greetings, logo intros, filler and long lists. Prefer a short verb and a visible landmark over an abstract instruction. Read each sentence aloud and remove anything the picture already makes obvious.

| Approximate time | Picture | Purpose |
| --- | --- | --- |
| 0–2 s | Action on frame one with a short, specific headline | Make the subject clear even with sound off. |
| 2–6 s | Whole setup, including the support surface | Establish orientation and the contact points. |
| 6–15 s | One clear rep, then a hold or close-up on the key landmark | Show the cue exactly when the narrator says it. |
| 15–22 s | Matched comparison or full-speed replay | Let the viewer see the idea in context. |
| Final 2–4 s | Return to the clearest pose or first composition | Leave one memorable sentence. Loop only if it feels natural. |

Change framing when it adds information. Keep a full rep visible before cutting it into details. A stable camera makes small changes easier to see. Use a tracking dot, a short line, a freeze or a second angle for a specific reason. Keep the same left/right orientation when comparing two exercises.

### Submit the review

Create a unique folder such as `video/glute-bridge-at-home/` and copy [brief.md](brief.md) into it. Start a new version if a prior approved cut exists. Show the actual words and the timed table in chat, including camera, movement, on-screen copy and sound. State any assumptions that materially affect the video. End with **“Do you approve this script and storyboard, or what should change?”** Stop there.

## Stage two · Produce the approved cut

Run commands from the repo root. Keep the source, audio decisions, final MP4, SRT and credits together for each topic. Use a disposable work directory for frames and intermediate mixes. The original comparison stays at the root of this folder so its existing filenames remain usable.

### 1. Voice and timing

Use the local `ai` CLI. `ai guide` lists the commands. `ai tts` creates narration. Puck is the sample voice and a starting point when no preference is given. Check available voices before using a different one. A dry run reports availability without consuming generation quota.

```bash
project=video/glute-bridge-at-home
work=$(mktemp -d)
ai guide
ai capabilities
ai tts --voice Puck -f "$project/script.txt" --out "$project/voice.wav" --dry-run
ai tts --voice Puck -f "$project/script.txt" --out "$project/voice.wav"
ai stt "$project/voice.wav" --language en --words --format json --out "$work/words.json"
```

Copy **only the approved spoken words** into `script.txt`. Keep acting notes, labels and timestamps out of the voice input. The original narrator read directions aloud. Listen for that, mispronounced terms, missing words and clipped endings. If the CLI transcription provider is unavailable, use local Whisper with word timestamps or mark phrase starts from the waveform and playback. Compare every line against the approved text. Adjust the language flag for other languages.

Time the animation to the finished voice. Put the key pose on the spoken action. Use short caption phrases and at most two lines. Keep enough time to read them. The sample scene has a single `cues` array of start times in seconds and text. A pipe marks a visual line break. Each cue lasts until the next cue or the end. Set `frameCount` to the final duration in seconds multiplied by 30, rounded up. The capture tool writes the same words to the SRT.

### 2. Music and sound effects

Use the **Openverse API** for both. Begin with instrumental music that leaves room for speech. Search separately for a short accent or transition. For the original sample the selections were a 90 BPM beat, a whoosh and a shimmer. Vary the selections with the topic.

```bash
curl -fsSG https://api.openverse.org/v1/audio/ --data-urlencode 'q=hip hop beat' \
  --data 'license=cc0&page_size=10' -o "$work/music.json"
curl -fsSG https://api.openverse.org/v1/audio/ --data-urlencode 'q=short whoosh' \
  --data 'license=cc0&page_size=10' -o "$work/sfx.json"
```

Inspect the returned `results`. Listen to candidates, check the original page at `foreign_landing_url` and verify the usage terms. Prefer CC0. If rights are unclear, pick another asset. Record the ID, title, creator, original URL, licence URL, audio URL and edits in the brief. Download only selected audio from a trusted HTTPS source. Never execute downloaded content. Keep credentials and provider logs out of the repo.

Build the voice track first. Add the beat quietly beneath it, lower it further under dense speech, and fade the ending. Place effects at meaningful changes. A transition may start before a cut so its peak lands on it. Compare the mix with speech alone on a phone speaker. Reduce the bed if a consonant disappears. See the [sample mix notes](crunch-vs-reverse-crunch.md) for exact starting values.

### 3. Animate with the existing rig

Copy the [sample scene](crunch-vs-reverse-crunch.html) to the project as `scene.html`. It is an editable comparison, not a topic parser. Replace the hard-coded exercise choices, camera targets, timing curves, text, colours where requested, tracking anchors and comparison layout. Search the copy for leftover exercise names, title, episode number and timing constants. Use [the clip format](../src/clips/README.md) for new movements and [the studio](../src/studio.js) for lighting. Keep changes to a single video's camera and timing in its scene.

- Use `model.paint` for exercise targets and `model.pose` for actual 3D motion. Check the start, peak, return and in-between positions. Verify both hands and feet, wrist angles, equipment contact and floor clearance. A technically reachable pose can still look wrong.
- Use the full 1080 × 1920 canvas at 30 fps. Start with the sample’s dark background, off-white type, orange accent and DM Sans. Give upright poses a taller camera viewport than the sample’s floor exercises. Frame the full working range, then enlarge only the detail being explained.
- Keep essential text and landmarks away from screen edges, especially the lower caption area and right-side controls. Try the central 80% of the width and the middle two-thirds of the height first. These are layout starting points. Check the intended platform at phone size. Keep labels clear of the subject and the subtitles.
- The scene supplies `window.timeline = {frameCount, cues}` and `window.shot(i)`, returning one 1080 × 1920 JPEG as base64 for frame `i`. Drive motion from `i / 30` so playback speed and GPU performance do not change the timing.

### 4. Capture and encode

Use the repo’s Node dependencies, Google Chrome with WebGL 2, FFmpeg and ffprobe. Run `npm ci` if dependencies are absent. Load only trusted, local scene code. Check mode loads the scene and validates its timeline without drawing a frame.

```bash
node video/capture.mjs "$project/scene.html"
node video/capture.mjs "$project/scene.html" --capture "$work/frames"
```

Capture requires a new directory and writes numbered JPEGs and `captions.srt`. Assemble the final stereo mix as `$work/mix.wav` to the length of the timeline. Check voice duration before export. If speech would be cut off, lengthen the scene and repeat capture into a fresh directory.

```bash
ffmpeg -nostdin -n -v error -framerate 30 -i "$work/frames/%04d.jpg" -i "$work/mix.wav" \
  -map 0:v -map 1:a -vf 'scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p' \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:v libx264 -crf 16 \
  -c:a aac -b:a 192k -ar 48000 -ac 2 -movflags +faststart "$work/final.mp4"
ffprobe -v error -show_entries stream=codec_name,width,height,avg_frame_rate,duration,channels \
  -of compact "$work/final.mp4"
ffmpeg -v error -xerror -i "$work/final.mp4" -f null -
```

### 5. Check and deliver

- Watch muted at phone size. Can you identify the subject immediately, see the movement and read the whole explanation without overlap?
- Listen without the picture. Check the first and last words, pacing, music, effects and the approved script. Then check voice, cue, highlight and joint motion together.
- Confirm 9:16, 1080 × 1920, 30 fps, H.264 video, stereo AAC audio, complete decode, matching track lengths and subtitle timing. Check transitions and the final frame. If you change shared exercise motion, run `npm test`, regenerate the relevant thumbnails and run `npm run build`.
- Copy the verified MP4 and SRT into the project under a new version. Keep the approved brief, editable scene, script, narration, audio sources and mix instructions. Include the [model attribution](../public/models/human-muscle-rig.NOTICE.md), adaptations and audio credits in the post copy. Return local links and identify any checks you could not perform. Do not publish automatically.

## What to automate next

The agent can follow this guide from a topic now. The capture command automates frames and captions for an authored scene. The creative decisions and approval stay explicit. After several approved videos, compare which shots, audio steps and layouts genuinely repeat. Automate those first. If the creator shares viewing data, compare the opening, completion and replay points across similar videos. Change one thing at a time and record what helped.
