about: microphone, speakers, headset, volume
check: audio-check
when: \b(audio|sound|speakers?|headset|headphones?|mic|microphone)\b
---
- Sound is PipeWire (not PulseAudio, not ALSA). To restart it: `omarchy restart audio`. Nothing else, no `kill`, no sudo.
- Which speakers there are: `audio-check speakers`. Next speaker: `omarchy audio output switch`. Other microphone: `omarchy audio source switch`.
