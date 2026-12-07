#!/bin/bash
# Train in legs and pick up from the last saved checkpoint if a leg dies.
#
#   ./train.sh adapters/v1 2400            # 2,400 steps in total
#   ./train.sh adapters/v1 2400 300        # in legs of 300 steps
#
# On a 24 GB Mac a long run can be killed by a GPU out-of-memory error when
# anything else (another local model, a browser) grabs memory mid-run. Each leg
# saves every 100 steps, so a crash costs at most 100 steps.
set -u
cd "$(dirname "$0")"

ADAPTER="${1:?adapter folder, e.g. adapters/v1}"
TOTAL="${2:-2400}"
LEG="${3:-300}"
MODEL="${MODEL:-mlx-community/Qwen2.5-Coder-7B-Instruct-4bit}"
mkdir -p "$ADAPTER" logs
PROGRESS="$ADAPTER/steps_done"
LOG="logs/$(basename "$ADAPTER").log"
done_steps=$(cat "$PROGRESS" 2>/dev/null || echo 0)
failures=0

while [ "$done_steps" -lt "$TOTAL" ]; do
  leg=$(( TOTAL - done_steps < LEG ? TOTAL - done_steps : LEG ))
  resume=()
  [ -f "$ADAPTER/adapters.safetensors" ] && resume=(--resume-adapter-file "$ADAPTER/adapters.safetensors")
  echo "== leg from step $done_steps, $leg steps ($(date +%H:%M))" >> "$LOG"
  rm -f "$ADAPTER"/0*_adapters.safetensors
  .venv/bin/python -m mlx_lm lora -c train.yaml --model "$MODEL" --train --data data/train \
      --iters "$leg" --save-every 100 --steps-per-eval "$leg" --grad-checkpoint \
      --adapter-path "$ADAPTER" "${resume[@]}" 2>&1 \
    | sed -u 's/\x1b\[[0-9;]*m//g' | grep --line-buffered -E "^\s+[0-9]+\s+[0-9a-z]|rror" >> "$LOG"
  status=${PIPESTATUS[0]}
  # Steps that made it to disk in this leg: the newest numbered checkpoint, or the whole leg.
  saved=$(ls "$ADAPTER"/0*_adapters.safetensors 2>/dev/null | sed -E 's/.*\/0*([0-9]+)_adapters.*/\1/' | sort -n | tail -1)
  if [ "$status" -eq 0 ]; then
    done_steps=$(( done_steps + leg ))
    failures=0
  else
    done_steps=$(( done_steps + ${saved:-0} ))
    failures=$(( failures + 1 ))
    echo "== leg crashed, kept ${saved:-0} steps" >> "$LOG"
    [ "$failures" -ge 6 ] && { echo "== giving up after 6 crashes in a row" >> "$LOG"; break; }
    sleep 20
  fi
  echo "$done_steps" > "$PROGRESS"
done
echo "== finished at step $done_steps ($(date +%H:%M))" >> "$LOG"
