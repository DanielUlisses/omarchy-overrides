#!/usr/bin/env bash

# Local AI: Ollama as a user service (the system unit needs root and keeps models in
# /var/lib) with a small model that fits the 4 GB RTX 500, and voxtype's meeting mode
# (mic + PipeWire monitor, no bot on the call) summarizing through that model.
# Configs are voxtype/ and ollama/, linked by bin/run-cmd-stow.sh; run that first.

set -euo pipefail

MODEL="qwen3.5:4b" # used through two copies without its image reader, all on the GPU (bin/ollama-text-only)
WHISPER="small"           # multilingual; language = "en,pt" in voxtype/.config/voxtype/config.toml

yay -S --noconfirm --needed ollama-cuda voxtype-bin arch-wiki-lite # the wiki is for bin/wiki, offline

systemctl --user daemon-reload
systemctl --user enable --now ollama
for _ in $(seq 20); do curl -sf localhost:11434/api/version >/dev/null && break; sleep 1; done
ollama pull "$MODEL"
BIN="$(dirname "${BASH_SOURCE[0]}")/../bin"
"$BIN/ollama-text-only" "$MODEL" qwen3.5-text:4b                 # pi and the island
"$BIN/ollama-text-only" --no-think "$MODEL" qwen3.5-summary:4b   # voxtype's summaries

voxtype setup --download --model "$WHISPER" --no-post-install
systemctl --user restart voxtype
echo "Local AI ready: $MODEL for Ollama, $WHISPER for voxtype."
