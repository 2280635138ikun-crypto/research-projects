import { useEffect, useMemo, useState } from 'react'
import {
  Activity, Bot, Braces, Check, ChevronDown, CircleDot, Clock3, Database,
  Gauge, Layers3, MessageSquareText, Pause, Play, RotateCcw, Search, Server,
  Sparkles, TerminalSquare, Wrench, Zap,
} from 'lucide-react'
import { getRunSnapshots } from './api/client'
import { evaluation, snapshots as fallbackSnapshots, strategyMeta, type Strategy, type TraceMessage } from './data/demo'

type Panel = 'context' | 'state' | 'tools' | 'environment'

const roleLabels = { user: '用户', assistant: 'Agent', tool: '工具' }

function MessageItem({ message }: { message: TraceMessage }) {
  return (
    <article className={`message message--${message.role}`}>
      <div className="message__rail">
        <span className="message__avatar">
          {message.role === 'assistant' ? <Bot size={15} /> : message.role === 'tool' ? <TerminalSquare size={15} /> : <span>用</span>}
        </span>
        <span className="message__line" />
      </div>
      <div className="message__body">
        <div className="message__meta">
          <strong>{roleLabels[message.role]}</strong>
          <span>STEP {String(message.step).padStart(2, '0')}</span>
        </div>
        <p>{message.content}</p>
        {message.toolName && message.toolArgs && (
          <div className="tool-call-mini">
            <Wrench size={13} />
            <code>{message.toolName}</code>
            <span>{JSON.stringify(message.toolArgs)}</span>
          </div>
        )}
      </div>
    </article>
  )
}

function FieldList({ title, items, kind = 'neutral' }: { title: string; items: string[]; kind?: 'neutral' | 'verified' | 'warning' }) {
  return (
    <div className="field-list">
      <div className="field-list__title">{title}<span>{items.length}</span></div>
      {items.length ? items.map((item) => (
        <div className={`fact fact--${kind}`} key={item}>
          {kind === 'verified' ? <Check size={12} /> : <CircleDot size={10} />}
          <span>{item}</span>
        </div>
      )) : <div className="empty-inline">无</div>}
    </div>
  )
}

function Metric({ label, value, suffix, accent }: { label: string; value: string | number; suffix?: string; accent?: boolean }) {
  return (
    <div className={`metric ${accent ? 'metric--accent' : ''}`}>
      <span>{label}</span>
      <strong>{value}<small>{suffix}</small></strong>
    </div>
  )
}

export default function App() {
  const [strategy, setStrategy] = useState<Strategy>('structured_hybrid')
  const [step, setStep] = useState(14)
  const [activePanel, setActivePanel] = useState<Panel>('context')
  const [playing, setPlaying] = useState(false)
  const [source, setSource] = useState<'api' | 'demo'>('demo')
  const [snapshots, setSnapshots] = useState(fallbackSnapshots)

  useEffect(() => {
    getRunSnapshots().then((result) => {
      setSnapshots(result.data)
      setSource(result.source)
      setStep(result.data.length - 1)
    })
  }, [])

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      setStep((current) => {
        if (current >= snapshots.length - 1) {
          setPlaying(false)
          return current
        }
        return current + 1
      })
    }, 950)
    return () => window.clearInterval(timer)
  }, [playing, snapshots.length])

  const snapshot = snapshots[Math.min(step, snapshots.length - 1)]
  const progress = snapshots.length > 1 ? (step / (snapshots.length - 1)) * 100 : 0
  const visibleMessages = useMemo(() => snapshot.messages.slice(-8), [snapshot])
  const strategyInfo = strategyMeta[strategy]

  const resetPlayback = () => {
    setPlaying(false)
    setStep(0)
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand__mark"><Layers3 size={20} /></div>
          <div><strong>AGENT CONTEXT LAB</strong><span>上下文工程实验台</span></div>
        </div>
        <div className="topbar__center">
          <span className="status-dot" />
          <span>RUN / AIRLINE-000</span>
          <span className="divider" />
          <span className="muted">DeepSeek V4 Pro</span>
        </div>
        <div className="topbar__right">
          <span className={`source-badge source-badge--${source}`}><Server size={12} />{source === 'api' ? '实时 API' : '演示数据'}</span>
          <button className="icon-button" aria-label="搜索"><Search size={17} /></button>
        </div>
      </header>

      <section className="control-strip">
        <div className="run-identity">
          <span className="eyebrow">当前实验</span>
          <h1>取消预订资格核验</h1>
          <p>Task 0 · Airline · Seed 42</p>
        </div>
        <div className="strategy-control">
          <label>上下文策略</label>
          <div className="select-wrap">
            <span className="strategy-swatch" style={{ background: strategyInfo.color }} />
            <select value={strategy} onChange={(event) => setStrategy(event.target.value as Strategy)}>
              {Object.entries(strategyMeta).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
            </select>
            <ChevronDown size={15} />
          </div>
          <small>{strategyInfo.detail}</small>
        </div>
        <div className="run-actions">
          <button className="button button--ghost" onClick={resetPlayback}><RotateCcw size={15} />重置</button>
          <button className="button button--primary" onClick={() => { if (step === snapshots.length - 1) setStep(0); setPlaying(!playing) }}>
            {playing ? <Pause size={15} /> : <Play size={15} fill="currentColor" />}
            {playing ? '暂停回放' : '自动回放'}
          </button>
        </div>
      </section>

      <main className="workspace">
        <section className="panel chat-panel">
          <div className="panel__header">
            <div><MessageSquareText size={16} /><strong>对话轨迹</strong></div>
            <span>{snapshot.messages.length} 条消息</span>
          </div>
          <div className="chat-scroll">
            {visibleMessages.map((message) => <MessageItem key={message.id} message={message} />)}
          </div>
          <div className="chat-footer">
            <span><Sparkles size={13} />完整原始 Trajectory 已保留</span>
            <code>run_20260729_174347</code>
          </div>
        </section>

        <section className="panel inspector-panel">
          <div className="tabs" role="tablist">
            {([
              ['context', '上下文', Braces], ['state', 'Agent State', Activity],
              ['tools', '工具轨迹', Wrench], ['environment', '环境差异', Database],
            ] as const).map(([key, label, Icon]) => (
              <button key={key} className={activePanel === key ? 'active' : ''} onClick={() => setActivePanel(key)}>
                <Icon size={14} />{label}
              </button>
            ))}
          </div>

          <div className="inspector-content">
            {activePanel === 'context' && (
              <div className="context-view">
                <div className="context-head">
                  <div><span className="eyebrow">LLM INPUT / STEP {step}</span><h2>本轮上下文快照</h2></div>
                  <div className="token-ring" style={{ '--progress': `${Math.min(snapshot.contextTokens / 40, 100)}%` } as React.CSSProperties}>
                    <strong>{snapshot.contextTokens.toLocaleString()}</strong><span>tokens</span>
                  </div>
                </div>
                <div className="context-stack">
                  <div className="context-block context-block--system"><span>01</span><div><strong>System Role</strong><p>客服 Agent 行为规范与结构化输出协议</p></div><code>固定</code></div>
                  <div className="context-block context-block--policy"><span>02</span><div><strong>Domain Policy</strong><p>Airline 取消、退款、身份核验与工具使用规则</p></div><code>4.2k</code></div>
                  <div className="context-block"><span>03</span><div><strong>History Summary</strong><p>{snapshot.summary}</p></div><code>{step < 6 ? '0' : '148'}</code></div>
                  <div className="context-block context-block--active"><span>04</span><div><strong>Structured Working State</strong><p>{snapshot.workingState.goal}</p></div><code>312</code></div>
                  <div className="context-block"><span>05</span><div><strong>Recent Original Messages</strong><p>最近 {Math.min(snapshot.messages.length, 8)} 条消息按原文保留</p></div><code>{Math.min(snapshot.messages.length, 8) * 76}</code></div>
                  <div className="context-block"><span>06</span><div><strong>Latest Tool Evidence</strong><p>{snapshot.toolEvidence ? `${snapshot.toolEvidence.name} · ${snapshot.toolEvidence.success ? '成功' : '失败'}` : '当前暂无工具证据'}</p></div><code>{snapshot.toolEvidence ? '96' : '0'}</code></div>
                </div>
              </div>
            )}

            {activePanel === 'state' && (
              <div className="state-view">
                <div className="state-hero"><span>当前目标</span><h2>{snapshot.workingState.goal}</h2><div><span>{snapshot.workingState.currentStage}</span><i>→</i><strong>{snapshot.workingState.nextSubgoal}</strong></div></div>
                <div className="state-grid">
                  <FieldList title="已验证事实" items={snapshot.workingState.verifiedFacts} kind="verified" />
                  <FieldList title="用户陈述" items={snapshot.workingState.knownFacts} />
                  <FieldList title="约束条件" items={snapshot.workingState.constraints} kind="warning" />
                  <FieldList title="缺失信息" items={snapshot.workingState.missingInformation} />
                </div>
                <FieldList title="明确确认" items={snapshot.workingState.confirmations} kind="verified" />
              </div>
            )}

            {activePanel === 'tools' && (
              <div className="tool-view">
                {snapshot.toolEvidence ? <>
                  <div className="tool-title"><div className="tool-icon"><Wrench size={19} /></div><div><span>最近关键证据</span><h2>{snapshot.toolEvidence.name}</h2></div><span className="success-pill"><Check size={12} />执行成功</span></div>
                  <div className="code-card"><header>ARGUMENTS <code>{snapshot.toolEvidence.callId}</code></header><pre>{JSON.stringify(snapshot.toolEvidence.arguments, null, 2)}</pre></div>
                  <div className="code-card"><header>RAW RESULT</header><pre>{snapshot.toolEvidence.result}</pre></div>
                  <div className="extracted"><span>确定性字段提取</span>{Object.entries(snapshot.toolEvidence.extractedFacts).map(([key, value]) => <div key={key}><code>{key}</code><strong>{String(value)}</strong></div>)}</div>
                  <div className="mutation-row"><Database size={14} /><span>状态修改工具</span><strong>{snapshot.toolEvidence.mutation ? '是' : '否'}</strong></div>
                </> : <div className="empty-state"><Wrench size={34} /><h3>尚无工具调用</h3><p>播放到 Step 4 后查看工具请求与证据提取。</p></div>}
              </div>
            )}

            {activePanel === 'environment' && (
              <div className="environment-view">
                <div className="environment-head"><Database size={20} /><div><span>Environment Diff</span><h2>数据库状态保持不变</h2></div><span className="clean-pill">NO MUTATION</span></div>
                <div className="diff-canvas">
                  <div><span>INITIAL</span><code>reservation.EHGLP3.status</code><strong>null</strong></div>
                  <div className="diff-arrow">→</div>
                  <div><span>FINAL</span><code>reservation.EHGLP3.status</code><strong>null</strong></div>
                </div>
                <p className="privacy-note">此面板仅用于调试和评分展示。Environment 数据不会回传到 Agent Context。</p>
              </div>
            )}
          </div>
        </section>

        <aside className="right-rail">
          <section className="panel evaluation-card">
            <div className="panel__header"><div><Gauge size={16} /><strong>评估结果</strong></div><span className="completed"><Check size={11} />完成</span></div>
            <div className="reward-orbit"><div><strong>{evaluation.finalReward.toFixed(1)}</strong><span>FINAL REWARD</span></div></div>
            <div className="reward-split"><div><span>Action</span><strong>{evaluation.actionReward.toFixed(1)}</strong></div><div><span>Communicate</span><strong>{evaluation.communicateReward.toFixed(1)}</strong></div></div>
            <div className="metric-grid">
              <Metric label="消息" value={evaluation.messages} />
              <Metric label="工具调用" value={evaluation.toolCalls} />
              <Metric label="输入 Token" value="12.4" suffix="K" />
              <Metric label="输出 Token" value="1.2" suffix="K" />
            </div>
            <div className="latency"><Clock3 size={14} /><span>总运行时长</span><strong>{evaluation.latency}</strong></div>
          </section>

          <section className="panel stage-card">
            <div className="panel__header"><div><Zap size={16} /><strong>执行阶段</strong></div><span>{step + 1}/{snapshots.length}</span></div>
            <div className="stage-list">
              {['理解请求', '识别预订', '核验资格', '传达结果'].map((label, index) => {
                const activeIndex = step < 3 ? 0 : step < 5 ? 1 : step < 12 ? 2 : 3
                return <div className={index < activeIndex ? 'done' : index === activeIndex ? 'current' : ''} key={label}><span>{index < activeIndex ? <Check size={11} /> : index + 1}</span><strong>{label}</strong></div>
              })}
            </div>
          </section>
        </aside>
      </main>

      <footer className="timeline">
        <button className="timeline__play" onClick={() => setPlaying(!playing)}>{playing ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}</button>
        <div className="timeline__track">
          <div className="timeline__labels"><span>STEP 00</span><strong>STEP {String(step).padStart(2, '0')} · {snapshot.phase}</strong><span>STEP {String(snapshots.length - 1).padStart(2, '0')}</span></div>
          <div className="range-wrap"><div className="range-progress" style={{ width: `${progress}%` }} />
            <input type="range" min="0" max={snapshots.length - 1} value={step} onChange={(event) => { setPlaying(false); setStep(Number(event.target.value)) }} />
          </div>
        </div>
        <div className="timeline__status"><span className="status-dot" />Trajectory 完整</div>
      </footer>
    </div>
  )
}
