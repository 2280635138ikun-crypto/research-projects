# AgentFlow

[中文说明](README_zh.md)

AgentFlow is a lightweight, LangGraph-based framework for building and evaluating tool-using AI agents.

The project focuses on framework structure, benchmark integration, and ablation experiments rather than proposing a new agent algorithm. It is designed to keep the core framework domain independent while allowing domain-specific benchmarks and tools to be connected through adapters.

## Highlights

- Modular agent framework with clear boundaries between state, planner, tool registry, graph, and external adapters.
- tau2-bench integration that replaces only the assistant-side agent while keeping official user simulator, environment, tools, and evaluator.
- ReAct planner baseline plus Memory and Reflection ablation variants.
- Full Airline-domain benchmark run with reproducible JSON trajectories and summaries.

## Architecture

```text
User Input / tau2 User Simulator
        ↓
AgentFlow Agent / tau2 Adapter
        ↓
Planner Strategy
        ↓
Tool Call or Final Answer
        ↓
Tool Registry / tau2 Environment Tools
        ↓
Evaluation
```

Core modules:

```text
agentflow/
├── agent.py
├── graph.py
├── planner.py
├── react_planner.py
├── memory.py
├── reflection.py
├── react_memory_reflection_planner.py
├── state.py
├── tau2_adapter.py
└── tool_registry.py
```

## Airline Benchmark Results

The current full Airline benchmark uses tau2-bench's official Airline domain with 50 tasks.

| Method | Success / Total | Reward | Avg. Messages | Failed Tasks |
|---|---:|---:|---:|---:|
| ReAct | 37 / 50 | 0.74 | 24.12 | 13 |
| ReAct + Memory + Reflection | 35 / 50 | 0.70 | 23.40 | 15 |
| ReAct + Airline Skill | 39 / 50 | 0.78 | 23.48 | 11 |

The generic Memory + Reflection variant did not improve final reward, while the optional Airline Skill Layer improved success by decomposing long-horizon airline workflows into shorter phases and guiding the ReAct planner with the current subgoal.

Detailed report:

```text
docs/AgentFlow_airline_experiment_showcase.md
```

## Quick Start

The current repository provides the command-line AgentFlow + tau2-bench
integration. The FastAPI and React interface described in
`agent-context-lab-implementation-guide-zh.md` is the next implementation phase
and is not available yet.

### 1. Prerequisites

- Python 3.12
- tau2-bench at `/media/win_data/AI/benchmarks/tau2-bench`
- A DeepSeek API key with access to `deepseek-v4-pro`

Install AgentFlow dependencies from the repository root:

```bash
cd "/media/win_data/AI/projects（创建agent-framework）/agentflow"
python -m pip install -e .
```

Verify that tau2-bench and the Airline tasks can be loaded:

```bash
env -u ALL_PROXY -u all_proxy \
    -u HTTP_PROXY -u HTTPS_PROXY -u http_proxy -u https_proxy \
    PYTHONPATH="/media/win_data/AI/benchmarks/tau2-bench/src" \
    python -c 'from tau2.runner import get_tasks; print(len(get_tasks("airline")))'
```

The expected output is `50`. Warnings about optional voice dependencies can be
ignored for text-based Airline runs.

### 2. Configure the local environment

Do not put a real API key in the repository. On this machine, load the key from
the private desktop file for the current terminal session:

```bash
export DEEPSEEK_API_KEY="1000 4 24 27 30 46 100 114 1000awk '/^sk-/{sub(/\r, ""); print; exit}' \
  /home/manbo-meoc/桌面/apikey.txt)"
export TAU2_ROOT="/media/win_data/AI/benchmarks/tau2-bench"
export TAU2_DATA_DIR="/data"
```

The repository includes `.env.example` as a variable-name reference only.
Because this project is on a Windows-mounted filesystem where Unix file
permissions are not enforced, storing the real key in a project `.env` is not
recommended.

### 3. Run one Airline task

```bash
python examples/run_tau2_single.py \
  --domain airline \
  --task-id 0 \
  --agent-name agentflow_react_airline_skill \
  --llm-agent deepseek-v4-pro \
  --llm-user deepseek/deepseek-v4-pro \
  --seed 42 \
  --max-steps 30
```

The complete `SimulationRun` JSON is written to
`experiments/tau2_single/runs/`. The command prints the reward, message count,
and exact result path when it finishes.

### 4. Run a small batch

```bash
python examples/run_tau2_batch.py \
  --domain airline \
  --task-ids 0 1 2 \
  --agent-name agentflow_react_airline_skill \
  --llm-agent deepseek-v4-pro \
  --llm-user deepseek/deepseek-v4-pro \
  --run-name airline_smoke_test \
  --resume
```

Use `--task-ids all` only after the single-task smoke test succeeds. Batch
results and `summary.json` are written below `experiments/tau2_batch/runs/`.

### Available AgentFlow agents

- `agentflow_baseline`
- `agentflow_react`
- `agentflow_react_airline_skill`
- `agentflow_react_step_control`
- `agentflow_react_guarded`
- `agentflow_react_memory`
- `agentflow_react_reflection`
- `agentflow_react_memory_reflection`
- `agentflow_react_light_memory_reflection`

### Troubleshooting

- `ModuleNotFoundError: tau2`: check `TAU2_ROOT` and confirm that
  `/src/tau2` exists.
- `Unknown scheme for proxy URL socks://...`: the runner removes SOCKS proxy
  variables automatically; use the verification command above for manual tests.
- `401 Authentication Fails`: update the local key file and ensure it contains
  one `sk-...` line.
- Model errors: use `deepseek-v4-pro`, which is available to the configured
  account; the user simulator uses LiteLLM name `deepseek/deepseek-v4-pro`.

## Project Structure

```text
agentflow/      Core framework modules
examples/       Experiment and runner entrypoints
docs/           Technical reports and benchmark summaries
experiments/    Benchmark outputs and JSON trajectories
tests/          Unit tests, planned
```

## Notes

This repository is intended as a learning and research engineering project for agent framework design and benchmark-driven experimentation. The reported Airline results are not claimed as state of the art.
