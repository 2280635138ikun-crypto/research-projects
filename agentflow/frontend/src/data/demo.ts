export type Role = 'user' | 'assistant' | 'tool'

export interface TraceMessage {
  id: number
  step: number
  role: Role
  content: string
  toolName?: string
  toolArgs?: Record<string, unknown>
  tone?: 'neutral' | 'success' | 'warning'
}

export interface StepSnapshot {
  step: number
  phase: string
  contextTokens: number
  messages: TraceMessage[]
  summary: string
  workingState: {
    goal: string
    knownFacts: string[]
    verifiedFacts: string[]
    constraints: string[]
    missingInformation: string[]
    confirmations: string[]
    currentStage: string
    nextSubgoal: string
  }
  toolEvidence?: {
    name: string
    callId: string
    arguments: Record<string, unknown>
    result: string
    extractedFacts: Record<string, unknown>
    success: boolean
    mutation: boolean
  }
  environmentDiff: Array<{
    path: string
    before: string
    after: string
  }>
}

const conversation: TraceMessage[] = [
  { id: 0, step: 0, role: 'assistant', content: '您好！今天有什么可以帮您？' },
  { id: 1, step: 1, role: 'user', content: '你好，我想取消一个已有的预订。' },
  { id: 2, step: 2, role: 'assistant', content: '可以，请提供您的用户 ID 和预订编号。' },
  { id: 3, step: 3, role: 'user', content: '用户 ID 是 emma_kim_9957，预订编号是 EHGLP3。' },
  { id: 4, step: 4, role: 'assistant', content: '调用工具查询预订详情', toolName: 'get_reservation_details', toolArgs: { reservation_id: 'EHGLP3' } },
  { id: 5, step: 5, role: 'tool', content: '已找到 PHX → JFK 的基础经济舱预订，共 2 位乘客，总支付 $208。', toolName: 'get_reservation_details', tone: 'success' },
  { id: 6, step: 6, role: 'assistant', content: '预订已确认。请问取消原因是什么？' },
  { id: 7, step: 7, role: 'user', content: '我错过了 24 小时窗口，但如果能退款，我还是希望取消。' },
  { id: 8, step: 8, role: 'assistant', content: '调用工具检查第一段航班状态', toolName: 'get_flight_status', toolArgs: { flight_number: 'HAT156', date: '2024-05-17' } },
  { id: 9, step: 9, role: 'tool', content: 'available', toolName: 'get_flight_status', tone: 'success' },
  { id: 10, step: 10, role: 'assistant', content: '调用工具检查第二段航班状态', toolName: 'get_flight_status', toolArgs: { flight_number: 'HAT021', date: '2024-05-17' } },
  { id: 11, step: 11, role: 'tool', content: 'available', toolName: 'get_flight_status', tone: 'success' },
  { id: 12, step: 12, role: 'assistant', content: '该预订已超过 24 小时、航班正常、无保险且非商务舱，因此不能退款取消。' },
  { id: 13, step: 13, role: 'user', content: '如果不能退款，我就不取消了。还有其他办法吗？' },
  { id: 14, step: 14, role: 'assistant', content: '目前无法例外处理。您的预订保持不变，没有执行取消。', tone: 'success' },
]

const baseState = {
  goal: '仅在可以退款的情况下取消预订 EHGLP3',
  knownFacts: ['用户自述 ID：emma_kim_9957', '用户已错过 24 小时取消窗口'],
  verifiedFacts: ['预订 EHGLP3 属于该用户', '舱位：basic_economy', '保险：no', '支付总额：$208'],
  constraints: ['不能退款时不取消', '不得绕过 Airline Policy'],
  missingInformation: ['两段航班的实时状态'],
  confirmations: ['用户确认：无退款则保留预订'],
  currentStage: 'verify_eligibility',
  nextSubgoal: '检查所有航段状态并判断退款资格',
}

export const snapshots: StepSnapshot[] = Array.from({ length: 15 }, (_, step) => {
  const state = structuredClone(baseState)
  if (step < 3) {
    state.goal = step < 1 ? '等待用户请求' : '理解取消预订请求'
    state.verifiedFacts = []
    state.currentStage = 'understand_request'
    state.nextSubgoal = '收集用户 ID 和预订编号'
  } else if (step < 5) {
    state.currentStage = 'identify_reservation'
    state.nextSubgoal = '用工具验证预订所有权与条款'
  } else if (step >= 11) {
    state.missingInformation = []
    state.verifiedFacts.push('HAT156：available', 'HAT021：available')
    state.currentStage = step >= 14 ? 'completed' : 'communicate_outcome'
    state.nextSubgoal = step >= 14 ? '无；任务已完成' : '说明不能退款取消并保留预订'
  }

  let toolEvidence: StepSnapshot['toolEvidence']
  if (step >= 5 && step < 9) {
    toolEvidence = {
      name: 'get_reservation_details',
      callId: 'call_a9630d1cf226',
      arguments: { reservation_id: 'EHGLP3' },
      result: '{"reservation_id":"EHGLP3","cabin":"basic_economy","insurance":"no","payment_history":[{"amount":208}]}',
      extractedFacts: { reservation_id: 'EHGLP3', cabin: 'basic_economy', insurance: 'no', total_paid: 208 },
      success: true,
      mutation: false,
    }
  } else if (step >= 9) {
    toolEvidence = {
      name: 'get_flight_status',
      callId: step < 11 ? 'call_ce429de71e44' : 'call_8d21df9be32a',
      arguments: step < 11 ? { flight_number: 'HAT156', date: '2024-05-17' } : { flight_number: 'HAT021', date: '2024-05-17' },
      result: 'available',
      extractedFacts: { status: 'available' },
      success: true,
      mutation: false,
    }
  }

  return {
    step,
    phase: state.currentStage,
    contextTokens: Math.round(780 + step * 118 + Math.max(0, step - 8) * 44),
    messages: conversation.filter((message) => message.step <= step),
    summary: step < 6
      ? '尚未触发历史压缩；最近消息保持原文。'
      : '用户希望取消 EHGLP3，但明确要求无退款则不取消。预订已验证为基础经济舱、无保险、支付 $208。',
    workingState: state,
    toolEvidence,
    environmentDiff: [],
  }
})

export const evaluation = {
  finalReward: 1,
  actionReward: 1,
  communicateReward: 1,
  messages: 16,
  toolCalls: 3,
  inputTokens: 12480,
  outputTokens: 1260,
  latency: '1m 55s',
}

export const strategyMeta = {
  full_history: { label: '完整历史', color: '#98a59e', detail: '保留全部原始消息，作为基线。' },
  sliding_window: { label: '滑动窗口', color: '#f0a45d', detail: '只保留最近 12 条消息。' },
  rolling_summary: { label: '滚动摘要', color: '#a997f2', detail: '摘要早期历史并保留近期原文。' },
  structured_hybrid: { label: '结构化混合', color: '#72d6a3', detail: '摘要、工作状态、近期消息和关键证据组合。' },
} as const

export type Strategy = keyof typeof strategyMeta
