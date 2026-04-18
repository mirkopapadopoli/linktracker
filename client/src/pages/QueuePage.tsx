import { useState } from 'react'
import { useQueueStatus, useQueueAction } from '../api/client'
import { Pause, Play, Trash2, RefreshCw, AlertCircle, CheckCircle2, XCircle } from 'lucide-react'

function MetricCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 text-center">
      <div className={`text-3xl font-bold mb-1 ${color}`}>{value.toLocaleString()}</div>
      <div className="text-xs text-zinc-500 uppercase tracking-wider">{label}</div>
    </div>
  )
}

type Feedback = { type: 'success' | 'error'; message: string }

const ACTION_LABELS: Record<string, string> = {
  pause: 'Queue in pausa',
  resume: 'Queue ripresa',
  clean: 'Completed/Failed rimossi',
  'schedule-all': 'Tutti i link attivi schedulati',
  drain: 'Queue svuotata — tutti i job delayed rimossi',
}

export default function QueuePage() {
  const { data, isLoading, isError, error, refetch } = useQueueStatus()
  const queueAction = useQueueAction()
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  const status = data?.data

  const handleAction = async (action: 'pause' | 'resume' | 'clean' | 'schedule-all' | 'drain') => {
    setFeedback(null)
    try {
      await queueAction.mutateAsync(action)
      setFeedback({ type: 'success', message: ACTION_LABELS[action] })
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Unknown error' })
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-zinc-100">Queue Monitor</h1>
        <div className="flex items-center gap-3">
          <span className="text-xs text-zinc-500">Auto-refresh 5s</span>
          <button
            onClick={() => refetch()}
            disabled={isLoading}
            className="flex items-center gap-2 px-3 py-2 text-sm text-zinc-400 hover:text-zinc-100 bg-zinc-800 hover:bg-zinc-700 rounded-lg transition-colors disabled:opacity-50"
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {isError && (
        <div className="flex items-center gap-3 bg-red-500/10 border border-red-500/20 rounded-xl px-5 py-3 text-sm text-red-400">
          <AlertCircle size={16} className="shrink-0" />
          <span>
            Cannot reach queue: {error instanceof Error ? error.message : 'Server error'}.
            Check that Redis is running and the server is up.
          </span>
        </div>
      )}

      {feedback && (
        <div className={`flex items-center gap-3 rounded-xl px-5 py-3 text-sm border ${
          feedback.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
            : 'bg-red-500/10 border-red-500/20 text-red-400'
        }`}>
          {feedback.type === 'success'
            ? <CheckCircle2 size={16} className="shrink-0" />
            : <XCircle size={16} className="shrink-0" />}
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)} className="ml-auto text-zinc-500 hover:text-zinc-300">✕</button>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-5 gap-3">
        <MetricCard label="Delayed" value={status?.delayed ?? 0} color="text-blue-400" />
        <MetricCard label="Waiting" value={status?.waiting ?? 0} color="text-yellow-400" />
        <MetricCard label="Active" value={status?.active ?? 0} color="text-orange-400" />
        <MetricCard label="Completed" value={status?.completed ?? 0} color="text-emerald-400" />
        <MetricCard label="Failed" value={status?.failed ?? 0} color="text-red-400" />
      </div>

      {/* Controls */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-zinc-300 mb-4">Queue Controls</h2>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => handleAction('pause')}
            disabled={queueAction.isPending}
            className="flex items-center gap-2 px-4 py-2 bg-yellow-600/20 hover:bg-yellow-600/30 text-yellow-400 text-sm font-medium rounded-lg transition-colors border border-yellow-600/30 disabled:opacity-50"
          >
            <Pause size={14} />
            Pause Queue
          </button>
          <button
            onClick={() => handleAction('resume')}
            disabled={queueAction.isPending}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 text-sm font-medium rounded-lg transition-colors border border-emerald-600/30 disabled:opacity-50"
          >
            <Play size={14} />
            Resume Queue
          </button>
          <button
            onClick={() => handleAction('schedule-all')}
            disabled={queueAction.isPending}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 text-sm font-medium rounded-lg transition-colors border border-blue-600/30 disabled:opacity-50"
          >
            <RefreshCw size={14} className={queueAction.isPending ? 'animate-spin' : ''} />
            Schedule All Active Links
          </button>
          <button
            onClick={() => {
              if (!confirm('Rimuovi tutti i job Completed e Failed?')) return
              handleAction('clean')
            }}
            disabled={queueAction.isPending}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-700/40 hover:bg-zinc-700/60 text-zinc-400 text-sm font-medium rounded-lg transition-colors border border-zinc-700 disabled:opacity-50"
          >
            <Trash2 size={14} />
            Clean Completed/Failed
          </button>
          <button
            onClick={() => {
              if (!confirm('Svuotare la coda? Tutti i click schedulati verranno annullati.')) return
              handleAction('drain')
            }}
            disabled={queueAction.isPending}
            className="flex items-center gap-2 px-4 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-400 text-sm font-medium rounded-lg transition-colors border border-red-600/30 disabled:opacity-50"
          >
            <Trash2 size={14} />
            Svuota Coda (Drain)
          </button>
        </div>
      </div>
    </div>
  )
}
