import { snapshots, type StepSnapshot } from '../data/demo'

const API_BASE = '/api'

export async function getRunSnapshots(runId = 'demo-task-0'): Promise<{ data: StepSnapshot[]; source: 'api' | 'demo' }> {
  try {
    const response = await fetch(`${API_BASE}/runs/${runId}/snapshots`, { signal: AbortSignal.timeout(1200) })
    if (!response.ok) throw new Error(`API ${response.status}`)
    return { data: await response.json() as StepSnapshot[], source: 'api' }
  } catch {
    return { data: snapshots, source: 'demo' }
  }
}
