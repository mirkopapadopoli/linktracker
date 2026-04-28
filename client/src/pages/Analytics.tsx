import { useState } from 'react'
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, Cell, TooltipProps,
} from 'recharts'
import { useAnalytics, useLinks } from '../api/client'

const EMERALD = '#34d399'
const RED     = '#f87171'
const ZINC    = '#3f3f46'

// ── Shared tooltip style ────────────────────────────────────────────────────

const TOOLTIP_STYLE = {
  contentStyle: {
    background: '#09090b',
    border: '1px solid #3f3f46',
    borderRadius: 10,
    padding: '10px 14px',
    boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
  },
  labelStyle:   { color: '#e4e4e7', fontSize: 13, fontWeight: 600, marginBottom: 4 },
  itemStyle:    { color: '#a1a1aa', fontSize: 13 },
  cursor:       { fill: 'rgba(255,255,255,0.04)' },
}

// ── UI helpers ──────────────────────────────────────────────────────────────

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-4">
      {children}
    </h2>
  )
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
      {children}
    </div>
  )
}

function PillSelector<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-zinc-500">{label}</span>
      <div className="flex gap-0.5 bg-zinc-800 rounded-lg p-0.5">
        {options.map((o) => (
          <button
            key={String(o.value)}
            onClick={() => onChange(o.value)}
            className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
              value === o.value
                ? 'bg-zinc-700 text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

// ── Custom tooltip per Daily chart ──────────────────────────────────────────

function DailyTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null
  const success = payload.find((p) => p.dataKey === 'success')?.value ?? 0
  const failed  = payload.find((p) => p.dataKey === 'failed')?.value ?? 0
  const total   = Number(success) + Number(failed)
  return (
    <div style={TOOLTIP_STYLE.contentStyle}>
      <p style={TOOLTIP_STYLE.labelStyle}>{label}</p>
      <p className="text-emerald-400 text-sm">{Number(success).toLocaleString()} successi</p>
      <p className="text-red-400 text-sm">{Number(failed).toLocaleString()} falliti</p>
      <p className="text-zinc-500 text-xs mt-1">{total.toLocaleString()} totali</p>
    </div>
  )
}

// ── Custom tooltip per Hourly chart ─────────────────────────────────────────

function HourlyTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null
  const count = payload[0]?.value ?? 0
  const h = Number(label)
  const timeLabel = `${String(h).padStart(2, '0')}:00 – ${String(h + 1).padStart(2, '0')}:00`
  return (
    <div style={TOOLTIP_STYLE.contentStyle}>
      <p style={TOOLTIP_STYLE.labelStyle}>{timeLabel}</p>
      <p className="text-emerald-400 text-sm">{Number(count).toLocaleString()} click</p>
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
      <LineChart data={formatted} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
        <XAxis
          dataKey="label"
          tick={{ fill: '#71717a', fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
        />
        <YAxis
          tick={{ fill: '#71717a', fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          width={40}
        />
        <Tooltip content={<DailyTooltip />} cursor={TOOLTIP_STYLE.cursor} />
        <Legend
          wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
          formatter={(value) => (
            <span style={{ color: value === 'success' ? EMERALD : RED }}>
              {value === 'success' ? 'Successi' : 'Falliti'}
            </span>
          )}
        />
        <Line type="monotone" dataKey="success" stroke={EMERALD} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
        <Line type="monotone" dataKey="failed"  stroke={RED}     strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
      </LineChart>
    </ResponsiveContainer>
  )
}

// ── Hourly distribution chart ───────────────────────────────────────────────

function HourlyChart({ data, periodDays }: {
  data: { hour: number; label: string; count: number }[]
  periodDays: number
}) {
  const max = Math.max(...data.map((d) => d.count), 1)

  return (
    <div>
      <p className="text-xs text-zinc-600 mb-3">
        Click per ora del giorno (ultimi {periodDays} {periodDays === 1 ? 'giorno' : 'giorni'}, solo successi)
      </p>
      <ResponsiveContainer width="100%" height={230}>
        <BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
          <XAxis
            dataKey="hour"
            type="number"
            domain={[0, 23]}
            ticks={[0, 3, 6, 9, 12, 15, 18, 21]}
            tickFormatter={(h: number) => `${String(h).padStart(2, '0')}:00`}
            tick={{ fill: '#71717a', fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            interval={0}
          />
          <YAxis
            tick={{ fill: '#71717a', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={36}
          />
          <Tooltip content={<HourlyTooltip />} cursor={TOOLTIP_STYLE.cursor} />
          <Bar dataKey="count" name="Click" radius={[4, 4, 0, 0]} maxBarSize={28}>
            {data.map((entry) => (
              <Cell
                key={entry.hour}
                fill={
                  entry.count === 0
                    ? '#27272a'
                    : entry.count >= max * 0.7
                    ? EMERALD
                    : entry.count >= max * 0.35
                    ? '#059669'
                    : '#065f46'
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// ── Link progress chart ─────────────────────────────────────────────────────

const FAIL_RED = '#ef4444'

function LinkProgressChart({ data }: {
  data: { id: string; url: string; totalTarget: number; totalSent: number; totalFailed: number }[]
}) {
  const withTarget = data.filter((l) => l.totalTarget > 0)
  const unlimited  = data.filter((l) => l.totalTarget === 0)

  const chartData = withTarget.map((l) => {
    const failed = l.totalFailed ?? 0
    const pct = Math.min(100, Math.round((l.totalSent / l.totalTarget) * 100))
    return {
      name: (() => { try { return new URL(l.url).hostname.replace('www.', '').slice(0, 28) } catch { return l.url.slice(0, 28) } })(),
      success: l.totalSent,
      failed,
      remaining: Math.max(0, l.totalTarget - l.totalSent),
      pct,
    }
  })

  if (data.length === 0) {
    return <p className="text-sm text-zinc-500 text-center py-8">Nessun link.</p>
  }

  return (
    <div className="space-y-4">
      {chartData.length > 0 && (
        <ResponsiveContainer width="100%" height={Math.max(140, chartData.length * 40)}>
          <BarChart
            layout="vertical"
            data={chartData}
            margin={{ top: 0, right: 56, left: 0, bottom: 0 }}
          >
            <XAxis type="number" hide domain={[0, 'dataMax']} />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ fill: '#a1a1aa', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={148}
            />
            <Tooltip
              {...TOOLTIP_STYLE}
              formatter={(v: number, name: string) => [
                v.toLocaleString(),
                name === 'success' ? 'Successi' : name === 'failed' ? 'Falliti' : 'Rimanenti',
              ]}
            />
            <Legend
              wrapperStyle={{ fontSize: 11, paddingTop: 8 }}
              formatter={(value) => (
                <span style={{ color: value === 'success' ? EMERALD : value === 'failed' ? FAIL_RED : '#52525b' }}>
                  {value === 'success' ? 'Successi' : value === 'failed' ? 'Falliti' : 'Rimanenti'}
                </span>
              )}
            />
            <Bar dataKey="success"   name="success"   stackId="a" fill={EMERALD}  radius={[0, 0, 0, 0]} label={{ position: 'right', fill: '#71717a', fontSize: 11, formatter: (_: unknown, entry: { pct?: number }) => entry?.pct !== undefined ? `${entry.pct}%` : '' }} />
            <Bar dataKey="failed"    name="failed"    stackId="a" fill={FAIL_RED}  radius={[0, 0, 0, 0]} />
            <Bar dataKey="remaining" name="remaining" stackId="a" fill={ZINC}      radius={[4, 4, 4, 4]} />
          </BarChart>
        </ResponsiveContainer>
      )}

      {unlimited.length > 0 && (
        <div className="mt-2">
          <p className="text-xs text-zinc-500 mb-2">Senza target totale</p>
          <div className="flex flex-wrap gap-2">
            {unlimited.map((l) => {
              let host = l.url
              try { host = new URL(l.url).hostname.replace('www.', '') } catch { /* */ }
              return (
                <span key={l.id} className="text-xs bg-zinc-800 text-zinc-400 px-2.5 py-1 rounded-md">
                  {host} — {l.totalSent.toLocaleString()} ✓ · {l.totalFailed.toLocaleString()} ✗
                </span>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Page ────────────────────────────────────────────────────────────────────

const DAY_OPTIONS    = [{ value: 7, label: '7g' }, { value: 30, label: '30g' }, { value: 90, label: '90g' }] as const
const HOURLY_OPTIONS = [{ value: 1, label: '1g' }, { value: 7, label: '7g' }, { value: 30, label: '30g' }] as const

export default function Analytics() {
  const [days, setDays]           = useState<7 | 30 | 90>(30)
  const [hourlyDays, setHourlyDays] = useState<1 | 7 | 30>(7)
  const [linkId, setLinkId]       = useState<string>('')

  const { data: linksData } = useLinks()
  const allLinks = linksData?.data ?? []

  const { data, isLoading } = useAnalytics({
    days,
    hourlyDays,
    linkId: linkId || undefined,
  })

  const analytics = data?.data

  return (
    <div className="space-y-6">
      {/* Header + filter bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold text-zinc-100">Analytics</h1>
        <div className="flex flex-wrap items-center gap-3">
          {/* Link filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-zinc-500">Link</span>
            <select
              value={linkId}
              onChange={(e) => setLinkId(e.target.value)}
              className="text-xs bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500 transition-colors"
            >
              <option value="">Tutti</option>
              {allLinks.map((l) => {
                let host = l.url
                try { host = new URL(l.url).hostname.replace('www.', '') } catch { /* */ }
                return (
                  <option key={l.id} value={l.id}>
                    {host.slice(0, 35)}
                  </option>
                )
              })}
            </select>
          </div>

          {/* Daily period */}
          <PillSelector
            label="Periodo"
            options={DAY_OPTIONS as unknown as { value: number; label: string }[]}
            value={days}
            onChange={(v) => setDays(v as 7 | 30 | 90)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="py-24 text-center text-zinc-500 text-sm">Caricamento...</div>
      ) : (
        <div className="space-y-6">
          {/* Daily clicks */}
          <Card>
            <SectionTitle>
              Click giornalieri — ultimi {days} giorni
              {linkId && allLinks.find((l) => l.id === linkId) && (
                <span className="normal-case font-normal text-zinc-600 ml-2">
                  · {(() => { try { return new URL(allLinks.find((l) => l.id === linkId)!.url).hostname.replace('www.', '') } catch { return '' } })()}
                </span>
              )}
            </SectionTitle>
            <DailyChart data={analytics?.daily ?? []} />
          </Card>

          {/* Hourly + Progress */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card>
              <div className="flex items-center justify-between mb-4">
                <SectionTitle>Distribuzione oraria</SectionTitle>
                <PillSelector
                  label=""
                  options={HOURLY_OPTIONS as unknown as { value: number; label: string }[]}
                  value={hourlyDays}
                  onChange={(v) => setHourlyDays(v as 1 | 7 | 30)}
                />
              </div>
              <HourlyChart data={analytics?.hourly ?? []} periodDays={hourlyDays} />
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
