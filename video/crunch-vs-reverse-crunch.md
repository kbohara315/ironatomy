# Crunch vs. reverse crunch

[Crunch vs. reverse crunch](crunch-vs-reverse-crunch.mp4) is a 9:16 exercise comparison with open captions. The [subtitle file](crunch-vs-reverse-crunch.srt) is for platforms that accept a separate transcript.

## Original script

Can you spot the difference between these two ab exercises? Watch what moves.

In a crunch, plant your feet. Curl your ribs toward your hips, lifting your shoulder blades. Slowly lower back down.

Now flip it. In a reverse crunch, keep your shoulders down. Curl your hips toward your ribs. Lift your tailbone just a little, then lower without swinging.

Remember, crunch, shoulders up. Reverse crunch, hips up.

## Storyboard of the existing edit

| Seconds | Picture and camera | Words on screen | Audio |
| --- | --- | --- | --- |
| 0–5.10 | Both models move in stacked side views. Match the direction of the head and feet. | Spot the difference? · Crunch · Reverse crunch | Opening question over the beat |
| 5.10–12.65 | Isolate `crunch`. Track the feet, then follow the shoulder blade as the torso curls. | Crunch · Feet · Shoulders | First whoosh, then the feet and rib cues |
| 12.65–21.90 | Isolate `reverse_crunch`. Hold on the planted arms, then track the pelvis through a small lift and controlled return. | Reverse crunch · Shoulders · Hips | Second whoosh under “Now flip it.” |
| 21.90–26.67 | Bring back both models. Emphasize one caption at a time. | Remember what lifts · Shoulders up · Hips up | Shimmer, recap, beat fades |

The [editable scene](crunch-vs-reverse-crunch.html) has 800 frames and 20 subtitle cues. This earlier sample uses a question. Future projects follow the creator's preferences in the [guide](README.md). For a tighter, non-interactive opening, show the two moving landmarks with “Shoulders up. Hips up. Two different crunches.”

The [ACE demonstration](https://www.acefitness.org/resources/everyone/exercise-library/76/reverse-crunch/) shows palms down. [PureGym](https://www.youtube.com/watch?v=XY8KzdDcMFg) shows the arms alongside the body. In the corrected model, check that both palms stay still through the pelvic curl.

## Reusing the original mix

For a visual revision with unchanged timing, the MP4 already contains the finished stereo track. After approval, use the existing video as the second FFmpeg input and `-map 1:a:0 -c:a copy` in place of the guide’s audio encoding options. Export to a new path. For new narration, generate a fresh voice track from the spoken words alone and retime the mix.

The sample uses a mono voice and three Openverse selections. This example expects the clean voice and the three credited MP3s in a fresh work directory. It loops the beat once, places effects just ahead of the cuts, and limits peaks. Change all timings and gains to fit a new edit.

```bash
ffmpeg -n -v error -i voice.wav -stream_loop 1 -i beat.mp3 -i whoosh.mp3 -i sweep.mp3 -filter_complex "
[0:a]aresample=48000,highpass=f=70,acompressor=threshold=0.112:ratio=2.8:attack=7:release=95:makeup=1.7,pan=stereo|c0=c0|c1=c0[v];
[1:a]aresample=48000,volume=-16dB,atrim=end=26.667,afade=t=out:st=25.73:d=0.92[m];
[2:a]aresample=48000,volume=-6dB,asplit=2[w1][w2];
[w1]adelay=4800:all=1[a];[w2]adelay=12350:all=1[b];
[3:a]aresample=48000,volume=-7dB,adelay=21530:all=1[c];
[v][m][a][b][c]amix=inputs=5:normalize=0,alimiter=limit=0.86:level=false:latency=1[out]" \
  -map '[out]' -ar 48000 -c:a pcm_s24le mix.wav
```

## Credits for the video description

Ironatomy adapted and animated the model for this comparison. [human-muscle-rig](https://github.com/robin38n/human-muscle-rig/releases/tag/v1.0.0) © 2026 Robin Neubauer, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted from [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/), © The Database Center for Life Science, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

AI narration uses the Puck voice from Gemini via `ai tts`. Music and effects came from Freesound through the Openverse API. All three are listed under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

- [Very dark hip hop beat 90 bpm](https://freesound.org/people/exotonestudio/sounds/416988/) by exotonestudio · [Openverse](https://api.openverse.org/v1/audio/40ea76dd-ad43-4361-ab08-8b961786076a/)
- [Whoosh #1](https://freesound.org/people/Kinoton/sounds/427823/) by Kinoton · [Openverse](https://api.openverse.org/v1/audio/34ba7605-bc18-4609-909c-87e4dc25bba9/)
- [Soft shimmer transition](https://freesound.org/people/CJDeets/sounds/449645/) by CJDeets · [Openverse](https://api.openverse.org/v1/audio/5ffa4388-db6c-4258-b63e-632a31f509fc/)
