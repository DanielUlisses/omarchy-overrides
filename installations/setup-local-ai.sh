#!/usr/bin/env bash

# Local AI: Ollama as a user service (the system unit needs root and keeps models in
# /var/lib) with a small model that fits the 4 GB RTX 500, and voxtype's meeting mode
# (mic + PipeWire monitor, no bot on the call) summarizing through that model.
# Configs are voxtype/ and ollama/, linked by bin/run-cmd-stow.sh; run that first.
# And jev, a small model that only scores yes/no questions, on the CPU, to check the
# assistant's answers. "setup-local-ai.sh jev" installs only that.

set -euo pipefail

MODEL="qwen3.5:4b" # used through two copies without its image reader, all on the GPU (bin/ollama-text-only)
WHISPER="small"           # multilingual; language = "en,pt" in voxtype/.config/voxtype/config.toml

# A release pinned by its hashes: read what changed before raising it.
install_jev() {
  local tag=jevos-v5 to="$HOME/.local/share/jev" tmp
  if [[ ! -x $to/$tag/jev ]]; then
    tmp=$(mktemp -d)
    ( cd "$tmp"
      for f in jev-linux-x64.tar.gz $tag-openvino-int8.zip; do curl -fLO --retry 3 "https://github.com/feder-cr/jev/releases/download/$tag/$f"; done
      sha256sum -c - <<SUMS
1ce77566405514ed2f20d64f8222cf9eba9b714d332f05f6296e0cad84dd7b04  jev-linux-x64.tar.gz
0a1159c31b9c2abc484af9c866cdcfe5279fdf592b368636625c5a795f970acc  $tag-openvino-int8.zip
SUMS
      tar -xzf jev-linux-x64.tar.gz
      unzip -q $tag-openvino-int8.zip -d jev )
    mkdir -p "$to"
    rm -rf "${to:?}/$tag"
    mv "$tmp/jev" "$to/$tag"
    rm -rf "$tmp"
  fi
  ln -sfn $tag "$to/current"
  systemctl --user daemon-reload
  systemctl --user enable jev
  systemctl --user restart jev
  for _ in $(seq 60); do curl -sf 127.0.0.1:8017/health >/dev/null && break; sleep 1; done
  curl -sf 127.0.0.1:8017/health >/dev/null || { echo "jev does not answer: journalctl --user -u jev -n 30" >&2; return 1; }
  echo "jev ready: $tag on 127.0.0.1:8017."
}
if [[ ${1-} == jev ]]; then install_jev; exit; fi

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
install_jev
echo "Local AI ready: $MODEL for Ollama, $WHISPER for voxtype."
