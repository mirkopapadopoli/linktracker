import { useState } from 'react'
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, Cell,
} from 'recharts'
import { useAnalytics } from '../api/client'

const EMERALD = '#34d399'
const RED     = '#f87171'
const ZINC    = '#52525b'

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-4">{children}</h2>
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
      {children}
    </div>
  )
}

// ── Daily clicks chart ──────────────────────────────────────────────────────

function DailyChart({ data }: { data: { date: string; success: number; failed: number }[] }) {
  const formatted = data.map((d) => ({
    ...d,
    label: new Date(d.date).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }),
  }))

  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={formatted} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
        <XAxis
          dataKey="label"
          tick={{ fill: '#71717a', fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
        />
        <YAxis tick={{ fill: '#71717a', fontSize: 11 }} tickLine={false} axisLine={false} width={36} />
        <Tooltip
          contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 8 }}
          labelStyle={{ color: '#a1a1aa', fontSize: 12 }}
          itemStyle={{ fontSize: 12 }}
        />
        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
        <Line type="monotone" dataKey="success" name="Successo" stroke={EMERALD} strokeWidth={2} dot={false} />
        <Line type="monotone" dataKey="failed"  name="Falliti"  stroke={RED}     strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  )
}

// ── Hourly distribution chart ───────────────────────────────────────────────

function HourlyChart({ data }: { data: { hour: number; count: number }[] }) {
  const max = Math.max(...data.map((d) => d.count), 1)
  const formatted = data.map((d) => ({ ...d, label: `${String(d.hour).padStart(2, '0')}:00` }))

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={formatted} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fill: '#71717a', fontSize: 10 }}
          tickLine={false}
          axisLine={false}
          interval={2}
        />
        <YAxis tick={{ fill: '#71717a', fontSize: 11 }} tickLine={false} axisLine={false} width={32} />
        <Tooltip
          contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 8 }}
          labelStyle={{ color: '#a1a1aa', fontSize: 12 }}
          itemStyle={{ fontSize: 12 }}
          formatter={(v: number) => [v, 'Click']}
        />
        <Bar dataKey="count" name="Click" radius={[3, 3, 0, 0]}>
          {formatted.map((entry) => (
            <Cell
              key={entry.hour}
              fill={entry.count >= max * 0.7 ? EMERALD : entry.count >= max * 0.3 ? '#059669' : ZINC}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

// ── Link progress chart ─────────────────────────────────────────────────────

function LinkProgressChart({ data }: { data: { id: string; url: string; totalTarget: number; totalSent: number }[] }) {
  const withTarget = data.filter((l) => l.totalTarget > 0)
  const unlimited  = data.filter((l) => l.totalTarget === 0)

  const chartData = [
    ...withTarget.map((l) => ({
      name: new URL(l.url).hostname.replace('www.', '').slice(0, 30),
      sent: l.totalSent,
      remaining: Math.max(0, l.totalTarget - l.totalSent),
      pct: Math.min(100, Math.round((l.totalSent / l.totalTarget) * 100)),
    })),
  ]

  return (
    <div className="space-y-4">
      {chartData.length > 0 && (
        <ResponsiveContainer width="100%" height={Math.max(120, chartData.length * 36)}>
          <BarChart
            layout="vertical"
            data={chartData}
            margin={{ top: 0, right: 48, left: 0, bottom: 0 }}
          >
            <XAxis type="number" hide domain={[0, 'dataMax']} />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ fill: '#a1a1aa', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={140}
            />
            <Tooltip
              contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 8 }}
              labelStyle={{ color: '#a1a1aa', fontSize: 12 }}
              itemStyle={{ fontSize: 12 }}
              formatter={(v: number, name: string) => [v.toLocaleString(), name === 'sent' ? 'Inviati' : 'Rimanenti']}
            />
            <Bar dataKey="sent"      name="sent"      stackId="a" fill={EMERALD} radius={[0, 0, 0, 0]} />
            <Bar dataKey="remaining" name="remaining" stackId="a" fill="#27272a" radius={[3, 3, 3, 3]} />
          </BarChart>
        </ResponsiveContainer>
      )}

      {unlimited.length > 0 && (
        <div className="mt-3">
          <p className="text-xs text-zinc-500 mb-2">Link senza target totale</p>
          <div className="flex flex-wrap gap-2">
            {unlimited.map((l) => (
              <span key={l.id} className="text-xs bg-zinc-800 text-zinc-400 px-2 py-1 rounded-md">
                {new URL(l.url).hostname.replace('www.', '')} — {l.totalSent.toLocaleString()} click
              </span>
            ))}
          </div>
        </div>
      )}

      {data.length === 0 && (
        <p className="text-sm text-zinc-500 text-center py-8">Nessun link.</p>
      )}
    </div>
  )
}

// ── Page ────────────────────────────────────────────────────────────────────

export default function Analytics() {
  const [days, setDays] = useState<7 | 30>(30)
  const { data, isLoading } = useAnalytics(days)

  const analytics = data?.data

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-zinc-100">Analytics</h1>
        <div className="flex gap-1 bg-zinc-800 rounded-lg p-1">
          {([7, 30] as const).map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-3 py-1 text-sm rounded-md font-medium transition-colors ${
                days === d ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {d}g
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="py-24 text-center text-zinc-500 text-sm">Caricamento...</div>
      ) : (
        <div className="space-y-6">
          {/* Daily clicks */}
          <Card>
            <SectionTitle>Click giornalieri — ultimi {days} giorni</SectionTitle>
            <DailyChart data={analytics?.daily ?? []} />
          </Card>

          {/* Hourly + Link progress side by side on large screens */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card>
              <SectionTitle>Distribuzione oraria — ultimi 7 giorni</SectionTitle>
              <HourlyChart data={analytics?.hourly ?? []} />
            </Card>

            <Card>
              <SectionTitle>Progress per link</SectionTitle>
              <LinkProgressChart data={analytics?.links ?? []} />
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
