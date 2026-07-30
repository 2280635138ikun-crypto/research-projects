# Agent Context Lab 实施指南

> 文档状态：实施基线（v1）  
> 适用仓库：当前 `agentflow` 项目（增量改造，不另起一个平行项目）  
> 第一阶段范围：τ²-bench Airline Domain、单机单进程、研究与演示用途

## 0. 实施结论与优先级

本项目应在现有 AgentFlow 上增量实现，而不是新建一套互不相干的 Agent。
现有 `agentflow/tau2_adapter.py`、Planner、Tool Registry、Airline Skill 和
`examples/run_tau2_*.py` 继续作为接入基础；新的 Context Manager 位于 Planner
调用之前，负责把完整运行记录投影为本轮实际发送给 LLM 的有限上下文。

第一版按以下优先级交付：

1. **P0 正确性**：官方单 Task 可运行、完整 Trajectory、无隐藏信息泄漏；
2. **P0 可观测性**：每一步 Context Snapshot、Agent State 和 Tool Evidence 可回放；
3. **P1 可比较性**：四种策略遵循同一输入、模型参数、预算和评估协议；
4. **P1 可视化**：浏览器完成运行、逐步回放与策略对比；
5. **P2 扩展性**：更多 Domain、并发运行、外部数据库和用户鉴权。

第一版不做：重写 τ²-bench Orchestrator、让 Agent 直接访问数据库、训练模型、
跨机器调度，以及把前端调试数据作为 Agent 输入。


## 1. 项目目的

在已经部署 τ²-bench（或其后续兼容版本）的电脑上，开发一个可视化、可运行、可比较上下文管理策略的开源 Agent Demo。

项目重点不是重新实现完整 benchmark，而是：

1. 复用 benchmark 的 Task、User Simulator、Environment、Tools 和 Evaluator；
2. 只替换 Assistant-side Agent；
3. 展示一个 Task 从初始化到评分的完整执行过程；
4. 可视化每轮 Agent State、LLM Context、Tool Call、Tool Result 和 Environment 变化；
5. 比较不同上下文管理策略的成功率、Token、消息轮数和工具调用次数。

第一版优先支持 Airline Domain。

---

## 2. 核心边界

### Benchmark负责

- 加载 Domain 和 Task；
- 初始化 User Simulator；
- 初始化 Environment/Database；
- 提供 Domain Policy；
- 提供 Tool Schemas；
- 执行 Tool Call；
- 返回 Tool Result；
- 保存完整 Trajectory；
- 使用隐藏 Ground Truth 进行评分。

### 自定义Agent负责

- 接收当前用户消息或 Tool Result；
- 保存Agent自己的内部状态；
- 管理对话历史；
- 提取用户目标、限制条件和已知事实；
- 从 Tool Result 提取关键字段；
- 压缩较早的对话；
- 维护当前任务阶段；
- 构造本轮LLM Context；
- 输出用户回复或 Tool Call。

### 严格禁止的信息泄漏

以下内容不得进入Agent Context：

- Evaluator Ground Truth；
- Expected Actions；
- Expected Final State；
- Reward；
- User Simulator尚未向Agent说出的隐藏信息；
- Environment完整数据库；
- 其他任务或其他用户的私有数据。

---

## 3. 总体架构

```text
React Frontend
      |
      v
FastAPI Backend
      |
      v
Benchmark Adapter
      |
      +--------------------+
      |                    |
      v                    v
Agent Runtime       τ²-bench Orchestrator
      |                    |
      v                    +--> User Simulator
Context Manager            +--> Environment
      |                    +--> Tools
      v                    +--> Evaluator
LLM
      |
      v
Assistant Message / Tool Call
```

Agent只通过Benchmark Adapter与外部环境交互，不直接访问数据库。

---

## 4. 基于现有仓库的目标目录结构

```text
agentflow/                       # 当前仓库根目录
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ChatPanel.tsx
│   │   │   ├── ContextInspector.tsx
│   │   │   ├── AgentStatePanel.tsx
│   │   │   ├── ToolTracePanel.tsx
│   │   │   ├── EnvironmentDiffPanel.tsx
│   │   │   └── EvaluationPanel.tsx
│   │   ├── api/
│   │   └── types/
│   └── package.json
│
├── backend/                     # 新增：API 与运行管理
│   ├── app/
│   │   ├── api/
│   │   ├── runtime/
│   │   │   ├── run_manager.py
│   │   │   └── events.py
│   │   ├── trajectory/
│   │   └── main.py
│   └── tests/
│
├── agentflow/                   # 保留并扩展现有Python包
│   ├── tau2_adapter.py          # 现有τ²接入点，避免复制第二份Adapter
│   ├── planner.py
│   ├── tool_registry.py
│   ├── context/                 # 新增：四种上下文策略
│   ├── context_state.py         # 新增：持久化上下文状态模型
│   └── tool_evidence.py         # 新增：确定性结果提取
│
├── data/
│   ├── runs/
│   └── context_snapshots/
├── docs/
├── .env.example
├── README.md
└── pyproject.toml
```

不要立即搬迁现有模块。先通过兼容层让现有 Planner 接收 `build_context()` 的结果，
等行为测试通过后再决定是否拆分 Runtime。前后端依赖应使用可复现的锁文件；
FastAPI、前端构建和测试依赖加入项目配置，而不是依赖开发机的全局环境。

---

## 5. Agent State数据结构

建议使用Pydantic定义。所有容器字段必须使用 `default_factory`，避免不同 Run
共享同一个可变默认对象：

```python
from pydantic import BaseModel, Field


class ToolEvidence(BaseModel):
    step: int
    tool_name: str
    tool_call_id: str | None = None
    arguments: dict = Field(default_factory=dict)
    success: bool
    is_mutation: bool = False
    extracted_facts: dict = Field(default_factory=dict)
    error: str | None = None


class TaskWorkingState(BaseModel):
    goal: str | None = None
    known_facts: dict = Field(default_factory=dict)
    verified_facts: dict = Field(default_factory=dict)
    constraints: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    confirmations: dict = Field(default_factory=dict)
    completed_actions: list[ToolEvidence] = Field(default_factory=list)
    current_stage: str = "understand_request"
    next_subgoal: str | None = None


class AgentState(BaseModel):
    run_id: str
    full_messages: list[dict] = Field(default_factory=list)
    history_summary: str = ""
    working_state: TaskWorkingState = Field(default_factory=TaskWorkingState)
    recent_messages: list[dict] = Field(default_factory=list)
    latest_tool_result: dict | None = None
    step_count: int = 0
    estimated_context_tokens: int = 0
    state_version: int = 1
```

注意：

- `full_messages`用于内部追踪，不代表全部发送给LLM；
- `history_summary`用于压缩较早对话；
- `working_state`保存结构化任务进度；
- `recent_messages`保持最近消息原文；
- `latest_tool_result`保留最近关键工具证据；
- Agent State不等于Environment；
- `full_messages` 和原始 Tool Result 是追加式事实记录；摘要不能覆盖它们；
- 每个 Run 必须创建独立 State，禁止使用模块级全局可变状态；
- Snapshot 应带 `run_id`、`step`、`strategy`、`created_at` 和模型配置指纹。

---

## 6. 必须实现的四种上下文策略

所有策略使用统一接口：

```python
class ContextStrategy(Protocol):
    name: str

    def update(
        self,
        state: AgentState,
        incoming_message: dict,
    ) -> AgentState:
        ...

    def build_context(
        self,
        state: AgentState,
        domain_policy: str,
        tool_schemas: list[dict],
    ) -> list[dict]:
        ...
```

### 6.1 Full History

输入LLM：

```text
System Prompt
+ Domain Policy
+ 全部Tool Schemas
+ 完整Messages
```

用途：建立最简单Baseline。

### 6.2 Sliding Window

输入LLM：

```text
System Prompt
+ Domain Policy
+ 全部Tool Schemas
+ 最近N条Messages
```

默认 `N=12`。

用途：测试简单截断带来的信息丢失。

### 6.3 Rolling Summary

输入LLM：

```text
System Prompt
+ Domain Policy
+ 全部Tool Schemas
+ History Summary
+ 最近N条原始Messages
+ 最近重要Tool Result
```

当满足任意条件时更新Summary：

- 上下文超过配置Token阈值；
- 消息数量超过配置阈值；
- 一个业务阶段已经完成。

完整原始Trajectory仍然保存，不能因为压缩而删除。

### 6.4 Structured Hybrid

输入LLM：

```text
System Prompt
+ Domain Policy
+ 当前相关Tool Schemas
+ History Summary
+ Structured Working State
+ 最近N条原始Messages
+ 最近关键Tool Evidence
```

这是主要实验策略。

### 6.5 统一预算与策略公平性

四种策略必须接收同一份可见输入，并使用相同模型、温度、最大输出 Token、
Tool Schema 来源和最大步数。策略可以决定如何压缩历史，但不能获得其他策略看不到的
任务信息。若 Structured Hybrid 选择部分 Tool Schema，选择器只能使用 Agent 已可见信息，
并且必须保留回退机制：模型需要某工具或选择置信度不足时，下一轮恢复完整 Schema。

每次调用前按下式计算输入预算：

```text
input_budget = model_context_window
             - max_output_tokens
             - safety_margin
```

建议 `safety_margin` 至少取上下文窗口的 5%，并使用目标模型对应的 tokenizer；
没有对应 tokenizer 时必须记录估算方法。超出预算时按以下固定顺序处理：

1. 过滤长 Tool Result 的非关键字段；
2. 将更早消息纳入摘要；
3. 减少 recent window，但不得删除当前用户消息和未配对的 Tool Call/Result；
4. 回退为最小安全上下文并记录 `context_overflow`，不得静默截断。

`update()` 只更新状态，`build_context()` 必须对相同输入产生相同输出且不得修改状态。
LLM 摘要调用的 Token 和延迟单独计入策略成本。

---

## 7. 压缩原则

### 原样保留

- System Prompt；
- 关键Policy规则；
- 被选中的Tool Schema；
- 最近用户消息；
- 最近Agent消息；
- 用户明确确认、拒绝或更正；
- 最近一次关键Tool Result；
- 关键错误信息。

### 处理后保留

- 较早对话：压缩为History Summary；
- 长Tool Result：过滤无关字段；
- 分散的参数：提取到Working State；
- 已执行步骤：整理为Completed Actions；
- 当前阶段：推导为Current Stage和Next Subgoal。

### 不能丢失

- ID；
- 日期和时间；
- 金额；
- 当前有效需求；
- 用户明确确认或拒绝；
- Tool执行成功或失败；
- 已完成操作与计划操作的区别；
- 用户陈述与工具验证事实的区别。

### 不得做的错误压缩

- 把“用户认为”改写成“工具已经确认”；
- 把“准备执行”改写成“已经执行”；
- 把旧需求与新需求混在一起；
- 把Tool Error总结成成功；
- 把模糊确认错误解释为明确确认；
- 在摘要中加入原始记录里没有的事实。

---

## 8. Rolling Summary更新方式

不要每轮重新总结完整历史。

推荐方式：

```text
old_summary
+ 本次进入压缩区间的较早Messages
+ 相关Tool Evidence
        |
        v
updated_summary
```

摘要提示词必须要求：

```text
更新已有任务摘要，只保留会影响未来决策的信息。

必须保留：
1. 当前有效用户目标；
2. 已验证身份与对象ID；
3. 用户限制、偏好和需求变更；
4. 工具验证的事实；
5. 已完成操作及执行结果；
6. 尚缺少的信息；
7. 用户明确确认或拒绝；
8. 当前任务阶段。

必须区分：
- 用户陈述与工具验证；
- 计划操作与已完成操作；
- 旧需求与当前有效需求；
- 成功结果与错误结果。

禁止添加输入中不存在的信息。
```

Summary通常保存在运行时Agent State或Checkpoint中，不需要每轮写成文件。

为了调试，允许把每轮Snapshot另存为JSON：

```text
data/context_snapshots/{run_id}/step_{step}.json
```

---

## 9. Tool Result处理

工具结果处理优先使用确定性代码，不要全部依赖LLM总结。

例如：

```python
TOOL_FACT_EXTRACTORS = {
    "get_reservation": extract_reservation_facts,
    "search_flights": extract_matching_flights,
    "cancel_reservation": extract_cancellation_result,
}
```

修改类工具至少提取：

```json
{
  "tool_name": "cancel_reservation",
  "arguments": {
    "reservation_id": "ABC123"
  },
  "success": true,
  "verified_facts": {
    "reservation_id": "ABC123",
    "status": "cancelled"
  }
}
```

原始Tool Result继续保存在Trajectory里。

---

## 10. 每轮LLM输入格式

建议最终构造成以下顺序：

```text
[System Role]
Agent角色、行为规范和输出协议

[Domain Policy]
Benchmark提供的原始Policy或经过验证的相关规则

[Available Tools]
当前可用工具的准确Schema

[History Summary]
较早对话的滚动摘要

[Structured Working State]
Goal、Known Facts、Verified Facts、Constraints、Missing Information、
Confirmations、Completed Actions、Current Stage、Next Subgoal

[Recent Original Messages]
最近N条原始消息

[Latest Tool Evidence]
最近一次重要工具结果

[Decision Instruction]
输出一个Assistant Message或一个合法Tool Call
```

保存一份实际发送给LLM的Context Snapshot，用于前端展示和实验分析。

Snapshot 至少包含以下字段，并与原始 Trajectory 分开保存：

```json
{
  "schema_version": 1,
  "run_id": "uuid",
  "step": 3,
  "strategy": "structured_hybrid",
  "model": "configured-model",
  "messages": [],
  "tool_schemas": [],
  "token_usage": {
    "estimated_input": 0,
    "actual_input": null,
    "output": null,
    "summary_input": 0,
    "summary_output": 0
  },
  "working_state_before": {},
  "working_state_after": {},
  "created_at": "RFC3339 timestamp"
}
```

API Key、Authorization Header 和供应商原始响应中的敏感元数据不得落盘。
写文件采用临时文件加原子重命名；若进程中断，已完成步骤仍应可回放。

---

## 11. Benchmark Adapter要求

首先在目标电脑上确认：

```text
1. benchmark仓库位置；
2. 当前git commit或版本号；
3. Python版本；
4. Task加载接口；
5. Agent注册接口；
6. 单Task运行接口；
7. Message类型；
8. Tool Schema类型；
9. Tool Result格式；
10. SimulationRun和Reward格式。
```

不要假设目标电脑上的API与其他版本完全一致。

现有AgentFlow旧版接入使用过类似接口：

```python
from tau2.data_model.simulation import TextRunConfig
from tau2.runner import get_tasks, run_single_task
```

并通过Assistant-side Agent Adapter实现：

```python
generate_next_message(
    incoming_message,
    agent_state,
) -> tuple[assistant_message, updated_agent_state]
```

在目标电脑上应以实际安装版本的源码和官方示例为准。

Adapter只负责：

- τ² Message与自定义Message之间的转换；
- 接收Policy和Tool Schemas；
- 将新消息交给Context Manager；
- 将Planner结果转换为τ² Assistant Message或Tool Call；
- 暴露Context Snapshot供前端读取。

Adapter不得：

- 直接调用Environment数据库；
- 读取Evaluator标注；
- 读取User Simulator隐藏指令；
- 自己伪造Tool Result；
- 改写benchmark评分结果。

---

## 12. 后端API建议

```text
GET  /api/domains
GET  /api/tasks?domain=airline
POST /api/runs
GET  /api/runs/{run_id}
POST /api/runs/{run_id}/step
POST /api/runs/{run_id}/auto-run
GET  /api/runs/{run_id}/trajectory
GET  /api/runs/{run_id}/context/{step}
GET  /api/runs/{run_id}/environment-diff
GET  /api/runs/{run_id}/evaluation
```

创建Run示例：

```json
{
  "domain": "airline",
  "task_id": "0",
  "context_strategy": "structured_hybrid",
  "agent_model": "configured-model",
  "user_model": "configured-model",
  "seed": 42,
  "max_steps": 30
}
```

Run 状态机固定为：

```text
created -> running -> completed
                   -> failed
                   -> cancelled
```

`POST /runs` 只创建 Run；`step` 对同一 Run 必须串行，并携带期望的
`state_version` 防止重复点击造成双重 Tool Call。`auto-run` 是长任务，应立即返回
任务状态并通过轮询或 Server-Sent Events 推送事件，不能占用一个同步请求直到 benchmark
结束。失败响应保存稳定错误码、可展示信息和最后成功 step，不把堆栈或密钥返回前端。

第一版 Run Manager 可使用进程内锁和文件持久化，但必须明确：单进程启动、重启后恢复为
只读回放，不承诺多 Worker 并发。需要多 Worker 时再引入数据库和任务队列。

---

## 13. 前端面板

### Chat Panel

展示User、Assistant和Tool消息。

### Context Inspector

展示某一步真正发送给LLM的：

- System；
- Policy；
- Tool Schemas；
- Summary；
- Working State；
- Recent Messages；
- Latest Tool Evidence；
- Token估算。

### Agent State Panel

展示：

- Goal；
- Known Facts；
- Verified Facts；
- Constraints；
- Missing Information；
- Confirmations；
- Completed Actions；
- Current Stage；
- Next Subgoal。

### Tool Trace Panel

展示：

- Tool Name；
- Arguments；
- Raw Result；
- Extracted Facts；
- Error；
- 是否为状态修改工具。

### Environment Diff Panel

只通过benchmark允许的Run结果或调试接口展示初始状态与最终状态差异。

不能把此面板的数据回传给Agent Context。

### Evaluation Panel

展示：

- Action Reward；
- Output/Communicate Reward；
- Final Reward；
- 失败原因；
- 消息轮数；
- 工具调用数；
- Token统计。

---

## 14. 开发阶段

### 阶段A：环境审计

- 找到benchmark仓库和版本；
- 跑通官方单Task命令；
- 找到一个成功运行结果；
- 确认Task、Message、Tool、SimulationRun和Reward结构；
- 写入 `docs/tau2-local-api-map.md`。

验收：不修改Agent时能够跑通一个官方Airline Task。

### 阶段B：最小Agent Adapter

- 实现Full History策略；
- 注册自定义Assistant-side Agent；
- 跑通一个Task；
- 保存完整Trajectory和Context Snapshot。

验收：Agent能够回复、调用工具并获得官方Evaluator评分。

### 阶段C：上下文策略

- 实现Sliding Window；
- 实现Rolling Summary；
- 实现Structured Hybrid；
- 为每种策略添加单元测试。

验收：同一个Task可切换四种策略运行。

### 阶段D：可视化前端

- 实现六个面板；
- 支持按Step回放；
- 支持查看原始消息与实际LLM Context的区别；
- 支持Environment Diff与Reward展示。

验收：用户可以从浏览器理解一个Task的完整数据流。

### 阶段E：小规模实验

- 先用5至10个固定Airline Tasks做冒烟实验，再扩展到完整任务集；
- 每个 `task × strategy` 至少运行3个配对Seed；若模型供应商不保证确定性，增加重复次数；
- 每个配对使用相同模型版本、温度、Seed、最大步数、输出Token上限和工具集合；
- 固定策略执行顺序或随机化并记录顺序，避免时间段和限流造成系统偏差；
- 同时报告Agent主调用与摘要调用的Token、延迟、消息数和工具调用数；
- 保存失败类型：策略错误、模型错误、解析错误、工具错误、超限和基础设施错误。

结果至少报告逐Task明细、成功率、均值、中位数、标准差或置信区间；小样本结果只作为
工程验证，不宣称策略优劣。验收：配置、原始JSON、汇总CSV和报告可以从同一命令重建。

---

## 15. 测试要求

至少包含：

```text
test_hidden_ground_truth_not_in_context
test_full_trajectory_is_preserved
test_recent_messages_are_verbatim
test_old_messages_are_summarized
test_user_correction_overrides_old_requirement
test_tool_error_is_not_marked_success
test_planned_action_is_not_marked_completed
test_write_success_is_preserved
test_critical_ids_and_amounts_are_preserved
test_context_respects_token_budget
test_build_context_is_pure_and_deterministic
test_tool_call_and_result_are_never_split
test_snapshot_redacts_secrets
test_duplicate_step_does_not_repeat_mutation
test_summary_tokens_are_counted
test_same_task_can_switch_context_strategy
```

必须能够自动检查最终Prompt中不存在：

```text
expected_actions
expected_final_state
reward
hidden_user_instruction
```

---

## 16. 第一版验收标准

第一版完成需同时满足：

1. 能列出并运行至少一个Airline Task；
2. 能使用自定义Agent完成多轮对话和多次Tool Call；
3. Tool由benchmark执行，而不是Agent伪造；
4. Environment的最终状态由官方Evaluator评分；
5. 前端可以查看每一步消息；
6. 前端可以查看每一步真实LLM Context；
7. 前端可以查看Agent Working State；
8. 前端可以查看Tool Call与Tool Result；
9. 可以切换至少Full History和Structured Hybrid两种策略；
10. 保存完整运行记录；
11. 不向Agent泄露Ground Truth；
12. README包含安装、运行、架构和示例截图。

---

## 17. 可以直接交给目标电脑Codex的提示词

将下面内容连同本说明文件交给目标电脑上的Codex：

```text
请根据《Agent Context Lab 实施说明》在当前电脑上实现项目。

当前电脑已经部署了benchmark数据集和运行环境。先不要直接写大量代码，
请先完成只读环境审计：

1. 找到benchmark仓库根目录、版本号和AGENTS.md；
2. 找到Airline Task数据；
3. 找到官方单Task运行入口；
4. 找到Assistant-side Agent接口；
5. 找到Message、Tool、Environment、SimulationRun和Reward的数据模型；
6. 跑通一个最小官方Task；
7. 生成docs/tau2-local-api-map.md，记录实际文件路径、类、函数和字段；
8. 检查工作区已有修改，不覆盖无关代码。

环境审计完成后，再按以下顺序实现：

A. Full History自定义Agent Adapter；
B. Context Snapshot和完整Trajectory保存；
C. Sliding Window；
D. Rolling Summary；
E. Structured Hybrid；
F. FastAPI后端；
G. React可视化前端；
H. 单元测试与5至10个Task的小规模对比实验。

必须遵守：

- 只替换Assistant-side Agent；
- 复用官方User Simulator、Environment、Tools和Evaluator；
- Agent不能读取Ground Truth、Expected Actions、Expected Final State、
  Reward或隐藏User Instruction；
- 完整原始Trajectory永久保存；
- 压缩只影响发给LLM的Context；
- Tool Result中的确定字段优先用代码提取；
- 最近消息、用户确认、错误信息和状态修改结果保留原文；
- 每次修改后运行相关测试；
- 每完成一个阶段，报告代码位置、实际输入输出和验证结果。

先从环境审计开始，不要假设本机benchmark API与其他版本相同。
```

---

## 18. 与现有AgentFlow的关系

可以复用现有AgentFlow中的：

- Planner输出协议；
- Tool Registry Schema转换；
- τ² Message Adapter思路；
- ReAct Prompt；
- Airline Workflow Skill；
- Memory和Reflection实验结构。

但建议重新设计：

- 持久化Agent State；
- Context Manager统一接口；
- History Summary；
- Schema-aware Tool Result提取；
- Token预算；
- Context Snapshot；
- 隐藏信息泄漏测试；
- 前端运行回放。

现有AgentFlow可以作为Baseline和参考实现，不要在没有测试的情况下直接大规模重写。

