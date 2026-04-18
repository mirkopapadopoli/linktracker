import { MousePointerClick, TrendingUp, LinkIcon, CheckCircle, XCircle } from 'lucide-react'
import { useStats } from '../api/client'
import type { ClickLog } from '../api/client'

function StatCard({
  label,
  value,
  icon,
  color = 'emerald',
}: {
  label: string
  value: number | string
  icon: React.ReactNode
  color?: 'emerald' | 'blue' | 'purple'
}) {
  const colorMap = {
    emerald: 'text-emerald-400 bg-emerald-500/10',
    blue: 'text-blue-400 bg-blue-500/10',
    purple: 'text-purple-400 bg-purple-500/10',
  }
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm text-zinc-400">{label}</span>
        <span className={`p-2 rounded-lg ${colorMap[color]}`}>{icon}</span>
      </div>
      <div className="text-3xl font-bold text-zinc-100">{value.toLocaleString()}</div>
    </div>
  )
}

function ReferrerIcon({ referrer }: { referrer: string | null }) {
  if (!referrer) return <span className="text-zinc-600">—</span>
  if (referrer.includes('instagram')) return <span title={referrer}>📷</span>
  if (referrer.includes('t.me') || referrer.includes('telegram')) return <span title={referrer}>✈️</span>
  return <span className="text-xs text-zinc-500" title={referrer}>🔗</span>
}

function LogRow({ log }: { log: ClickLog }) {
  return (
    <tr className="border-t border-zinc-800 hover:bg-zinc-800/40 transition-colors">
      <td className="py-2.5 px-4">
        <span className="text-xs text-zinc-400 font-mono">
          {new Date(log.timestamp).toLocaleTimeString()}
        </span>
      </td>
      <td className="py-2.5 px-4 max-w-[180px] truncate">
        <span className="text-xs text-zinc-300 font-mono">{log.link?.url ?? log.linkId}</span>
      </td>
      <td className="py-2.5 px-4">
        <span className="text-xs text-zinc-400 font-mono">{log.ipUsed ?? '—'}</span>
      </td>
      <td className="py-2.5 px-4">
        <ReferrerIcon referrer={log.referrer} />
      </td>
      <td className="py-2.5 px-4">
        {log.success ? (
          <CheckCircle size={14} className="text-emerald-400" />
        ) : (
          <XCircle size={14} className="text-red-400" />
        )}
      </td>
      <td className="py-2.5 px-4">
        <span className="text-xs text-zinc-500">{log.durationMs ? `${log.durationMs}ms` : '—'}</span>
      </td>
    </tr>
  )
}

export default function Dashboard() {
  const { data, isLoading, isError, error } = useStats()
  const stats = data?.data

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-zinc-100">Dashboard</h1>

      {/* Stat cards */}
      <div className="grid grid-cols-3 gap-4">
        <StatCard
          label="Total Clicks"
          value={stats?.totalClicks ?? 0}
          icon={<MousePointerClick size={16} />}
          color="emerald"
        />
        <StatCard
          label="Clicks Today"
          value={stats?.clicksToday ?? 0}
          icon={<TrendingUp size={16} />}
          color="blue"
        />
        <StatCard
          label="Active Links"
          value={stats?.activeLinks ?? 0}
          icon={<LinkIcon size={16} />}
          color="purple"
        />
      </div>

      {isError && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-5 py-3 text-sm text-red-400">
          Server error: {error instanceof Error ? error.message : 'Cannot reach server'}
        </div>
      )}

      {/* Live log */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <h2 className="text-sm font-semibold text-zinc-200">Live Activity</h2>
          <span className="ml-auto text-xs text-zinc-500">Last 50 events · auto-refresh 5s</span>
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-zinc-500 text-sm">Loading...</div>
        ) : isError ? (
          <div className="py-12 text-center text-zinc-500 text-sm">Could not load activity.</div>
        ) : !stats?.recentLogs?.length ? (
          <div className="py-12 text-center text-zinc-500 text-sm">No clicks yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-zinc-500 text-left">
                  <th className="py-2 px-4 font-medium">Time</th>
                  <th className="py-2 px-4 font-medium">URL</th>
                  <th className="py-2 px-4 font-medium">IP</th>
                  <th className="py-2 px-4 font-medium">Ref</th>
                  <th className="py-2 px-4 font-medium">Status</th>
                  <th className="py-2 px-4 font-medium">Duration</th>
                </tr>
              </thead>
              <tbody>
                {stats.recentLogs.map((log) => (
                  <LogRow key={log.id} log={log} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
