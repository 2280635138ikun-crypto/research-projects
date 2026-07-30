#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

python examples/run_tau2_batch.py \
  --domain retail \
  --task-ids all \
  --agent-name agentflow_react \
  --run-name "ReAct baseline" \
  --save-root "experiments/retail_react" \
  --resume

python examples/run_tau2_batch.py \
  --domain retail \
  --task-ids all \
  --agent-name agentflow_react_memory_reflection \
  --run-name "ReAct Memory Reflection" \
  --save-root "experiments/retail_react_memory_reflection" \
  --resume
