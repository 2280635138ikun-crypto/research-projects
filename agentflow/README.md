# AgentFlow

[English README](README_en.md)

AgentFlow 是一个轻量级、基于 LangGraph 的工具型 Agent 框架，用于接入和评估 τ²-bench。项目只替换 Assistant-side Agent，继续复用 τ²-bench 官方的用户模拟器、环境、工具和评估器。

## 当前状态

当前仓库已经具备：

- AgentFlow 与 τ²-bench Airline Domain 接入；
- ReAct、Memory、Reflection、Step Control 和 Airline Skill 等 Agent 变体；
- 单任务与批量实验脚本；
- 完整 `SimulationRun` JSON 保存；
- Agent Context Lab 前端演示界面。

当前前端使用内置 Task 0 演示数据。当后续 FastAPI 后端实现 `/api/runs` 系列接口后，前端数据层可以直接切换为真实运行数据。

## 项目结构

```text
agentflow/                         Python Agent 核心代码
examples/                          τ²-bench 单任务与批量运行脚本
experiments/                       实验结果和 Trajectory
frontend/                          React 可视化前端
docs/                              技术报告
agent-context-lab-implementation-guide-zh.md
README.md                          中文说明（默认）
README_en.md                       英文说明
```

## 环境要求

- Python 3.12
- Node.js 20 或更高版本
- τ²-bench：`/media/win_data/AI/benchmarks/tau2-bench`
- 可以使用 `deepseek-v4-pro` 的 DeepSeek API Key

## 安装 Python 项目

```bash
cd "/media/win_data/AI/projects（创建agent-framework）/agentflow"
python -m pip install -e .
```

验证 τ²-bench 和 Airline Tasks：

```bash
env -u ALL_PROXY -u all_proxy \
    -u HTTP_PROXY -u HTTPS_PROXY -u http_proxy -u https_proxy \
    PYTHONPATH="/media/win_data/AI/benchmarks/tau2-bench/src" \
    python -c 'from tau2.runner import get_tasks; print(len(get_tasks("airline")))'
```

预期输出为 `50`。

## 配置 DeepSeek Key

不要将真实 Key 写入仓库。当前机器可在终端临时加载：

```bash
export DEEPSEEK_API_KEY="$(awk '/^sk-/{sub(/\r$/, ""); print; exit}' \
  /home/manbo-meoc/桌面/apikey.txt)"
export TAU2_ROOT="/media/win_data/AI/benchmarks/tau2-bench"
export TAU2_DATA_DIR="$TAU2_ROOT/data"
```

项目位于 Windows 挂载盘，Unix 文件权限无法可靠限制，因此不建议在项目目录保存包含真实 Key 的 `.env`。

## 运行单个 Airline Task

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

结果保存在：

```text
experiments/tau2_single/runs/
```

## 运行小批量实验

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

单任务验证成功后，可以将 `--task-ids 0 1 2` 改成 `--task-ids all`。

## 启动前端

```bash
cd frontend
npm install
npm run dev
```

浏览器访问终端显示的地址，通常是：

```text
http://localhost:5173
```

生产构建：

```bash
npm run build
npm run preview
```

## 前端功能

- Chat：回放 User、Assistant、Tool 消息；
- Context Inspector：查看实际送入 LLM 的上下文分层；
- Agent State：查看目标、事实、限制、确认和阶段；
- Tool Trace：查看工具参数、原始结果和提取事实；
- Environment Diff：查看环境修改前后差异；
- Evaluation：查看 Reward、Token、消息数和工具调用数；
- Step 时间线、策略切换和自动播放。

## 可用 Agent

- `agentflow_baseline`
- `agentflow_react`
- `agentflow_react_airline_skill`
- `agentflow_react_step_control`
- `agentflow_react_guarded`
- `agentflow_react_memory`
- `agentflow_react_reflection`
- `agentflow_react_memory_reflection`
- `agentflow_react_light_memory_reflection`

## 常见问题

### 找不到 tau2

确认：

```bash
echo "$TAU2_ROOT"
test -d "$TAU2_ROOT/src/tau2" && echo OK
```

### SOCKS 代理错误

运行脚本会自动移除 `socks://` 代理变量。手动执行 Python 检查时，可以使用上文的 `env -u ...` 命令。

### DeepSeek 返回 401

确认本地密钥文件只有一行有效的 `sk-...` Key，重新导出 `DEEPSEEK_API_KEY`。已经发到聊天或日志中的 Key 应立即撤销并重新创建。

### 前端显示“演示数据”

这是当前预期行为。前端结构已经完成，但 FastAPI Run Manager 尚未实现。实现指南见 `agent-context-lab-implementation-guide-zh.md`。
