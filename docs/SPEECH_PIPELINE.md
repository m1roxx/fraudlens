# From a recording to the fraud risk

The analyser `text` (`FRAUDLENS_ANALYZER=text`) recognises the speech of an uploaded recording and
estimates the fraud risk after every utterance. How to run it: [backend/README.md](../backend/README.md#analyse-real-recordings).

**Its verdicts are not results of the thesis.** The text model is a demo: it was trained on dialogues
written by language models, and nothing was measured on real calls.

```
recording -> channels     ffmpeg
          -> utterances   the speech detector of GigaAM-Multilingual-v2
          -> words        GigaAM-Multilingual-v2
          -> risk         TF-IDF with logistic regression, after every utterance
```

## How it works

1. **Channels.** In a stereo recording the left channel is the caller and the right one is the subscriber.
   This is a convention of this app, so check how your recorder writes them. The text model does not use
   the speaker: if the sides are swapped, only the names in the transcript are wrong, not the risk.
2. **Utterances.** The detector of speech that comes with the recogniser is run on every channel. It hears
   even a faint echo of the other side, so when both channels have speech at once, the clearly quieter one is
   dropped: by 6 dB, each side measured against its own loudest second. If there are loud voices behind both
   sides, speech is found in both channels all the time, and 1 dB is enough. A pause of more than 0.7 s ends an
   utterance. Speech of more than 15 s is cut at its longest pause, so the risk is also updated during a
   monologue.
3. **Recognition.** GigaAM-Multilingual-v2 recognises every utterance on its own and finds the language
   itself, so Russian, Kazakh and mixed speech need no setting. Everything runs on this computer: the worker
   loads the model from a folder and never sends a recording anywhere.
4. **Risk.** After every utterance the text model scores everything both sides have said so far. The risk is
   0.5 at the alert threshold of the model, which was chosen so that about 5% of the honest synthetic calls
   from organisations raise an alert. It is not a calibrated probability: 0.8 does not mean that eight of ten
   such calls are fraud.
5. **Alert.** The first risk of 0.5 or more raises the alert. Its time is the end of that utterance in the
   call. An alert is not taken back, so the call keeps its highest risk even if the risk falls later.

There is no acoustic model and no detector of synthetic speech yet. Their scores are `null` in the API and
"No model" in the interface, and the final risk equals the risk of the text. The scenario is not determined
and key phrases are not marked.

## Speed and memory

Measured on 23 December 2026 with [`perf/measure_analyzer.py`](../backend/perf/measure_analyzer.py).

| | Apple GPU | Processor only |
|---|---|---|
| Analysis of one minute of a call | 2.9 s | 13 s |
| Recognition of an utterance: median | 0.21 s | 1.1 s |
| Recognition of an utterance: 95% take less than | 0.40 s | 1.5 s |
| Recognition of an utterance: the slowest | 0.73 s | 1.7 s |
| Risk after an utterance | 0.0002 s | 0.0002 s |
| Memory: at most, while the models are being loaded | 3.7 GB | 3.5 GB |

- **The worker** is ready about 10 s after its start and then takes 2.5–2.9 GB of memory, the part of the
  GPU included. A recording of 29 minutes went through the whole app in 86 s.
- **During a call** the risk could follow about 0.9 s after an utterance: 0.7 s of silence show that it is
  over, and its recognition took 0.15 s in the median and 0.43 s at most when one call was fed to the models
  at its own pace (`--live`). The app itself does not do this yet.
- **Computer:** MacBook Air with an Apple M2 (4 performance and 4 efficiency cores, a GPU with 8 cores, no
  fan) and 16 GB of memory, macOS 27.0. It ran on battery with the screen on and the low power mode off.
  Other programs kept two to three of the eight cores busy, so a free computer can be faster.
- **Software:** Python 3.13, torch 2.16.0, transformers 4.57.6 and the revision of the speech model from the
  [README](../backend/README.md#analyse-real-recordings). The encoder runs in half precision on the Apple GPU.
- **Recordings:** 40 stereo calls of 37–156 s, 51.5 minutes and 587 utterances in all, in Russian, Kazakh and
  both; 2 of these calls for the processor and 1 for `--live`. The voices are synthetic, the telephone line
  is simulated.

**Not measured:** real voices, a real live call, an NVIDIA GPU (`cuda` was never run), and hours of work
without a break: a computer without a fan slows down when it gets hot. How well the speech is recognised and
how often the verdict is right on real calls is not known either.

## Limits

- **Two channels are needed to tell the speakers apart.** A mono recording is handled as one stream: the
  transcript has no speakers, and an utterance may contain the words of both sides. The risk is still
  calculated after every utterance. The same happens to a stereo recording when one channel is silent or
  when both contain mostly the same speech, and to a recording with more than two channels.
- **Loud voices in the background** are taken for speech, and the recogniser often returns nothing for a
  voice that is hardly louder than they are. Such parts are missing from the transcript. In a mono recording
  the voices behind both sides add up, so there it is worse.
- **Echo.** A voice that leaks into the channel of the other side more than about 10 dB quieter than it was
  said is recognised as an echo and dropped; a louder echo is partly transcribed as the words of the wrong
  side. A quiet word said while the other side is speaking can be dropped by mistake.
- **Whole recordings only.** The analyser starts when the call is over. The time of the alert is the moment
  in the call at which it would have been possible, without the time the models need.
- **The text model has seen only synthetic dialogues.** How often it is wrong on real calls is not known.
- **At most 30 minutes**, one recording at a time. An analysis that takes more than 15 minutes fails.
- The language is guessed from the letters of the transcript: by the share of words with a letter that
  Russian does not have. Choose it in the upload form if the guess is wrong.
