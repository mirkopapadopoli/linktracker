import { useState, useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { useErrorLogs, useLinks, type ClickLog } from '../api/client'

const PAGE_SIZE = 50

type LogWithLink = ClickLog & { link: { url: string } | null }

function ErrorModal({ log, onClose }: { log: LogWithLink; onClose: () => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="bg-zinc-900 border border-zinc-700 rounded-xl w-full max-w-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <span className="text-sm font-medium text-zinc-100">Dettaglio errore</span>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-200 transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-zinc-500 block mb-1">Timestamp</span>
              <span className="text-zinc-200">{new Date(log.timestamp).toLocaleString('it-IT')}</span>
            </div>
            <div>
              <span className="text-zinc-500 block mb-1">IP</span>
              <span className="text-zinc-200 font-mono">{log.ipUsed ?? '—'}</span>
            </div>
            <div>
              <span className="text-zinc-500 block mb-1">Durata</span>
              <span className="text-zinc-200">{log.durationMs != null ? `${log.durationMs}ms` : '—'}</span>
            </div>
          </div>

          <div>
            <span className="text-zinc-500 block mb-1 text-xs">URL</span>
            <span className="text-zinc-200 text-xs font-mono break-all">{log.link?.url ?? log.linkId}</span>
          </div>

          <div>
            <span className="text-zinc-500 block mb-1 text-xs">Errore completo</span>
            <pre className="bg-zinc-950 border border-zinc-800 rounded-lg p-3 text-xs text-red-400 font-mono whitespace-pre-wrap break-all max-h-64 overflow-y-auto">
              {log.errorMessage ?? '(nessun messaggio di errore)'}
            </pre>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function ErrorLogs() {
  const [linkId, setLinkId] = useState('')
  const [date, setDate] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const [selectedLog, setSelectedLog] = useState<LogWithLink | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const { data: linksData } = useLinks()
  const links = linksData?.data ?? []

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => setDebouncedSearch(search), 500)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [search])

  useEffect(() => { setOffset(0) }, [linkId, date, debouncedSearch])

  const { data, isLoading } = useErrorLogs({
    linkId: linkId || undefined,
    date: date || undefined,
    search: debouncedSearch || undefined,
    limit: PAGE_SIZE,
    offset,
  })

  const logs = data?.data ?? []
  const total = data?.total ?? 0
  const from = total === 0 ? 0 : offset + 1
  const to = Math.min(offset + PAGE_SIZE, total)

  const clearFilters = () => {
    setLinkId('')
    setDate('')
    setSearch('')
    setDebouncedSearch('')
    setOffset(0)
  }

  return (
    <div className="space-y-6">
      {selectedLog && (
        <ErrorModal log={selectedLog} onClose={() => setSelectedLog(null)} />
      )}

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-zinc-100">Error Logs</h1>
        <span className="text-sm text-zinc-500">{total} errori trovati</span>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={linkId}
          onChange={(e) => setLinkId(e.target.value)}
          className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-emerald-500 transition-colors"
        >
          <option value="">Tutti i link</option>
          {links.map((l) => (
            <option key={l.id} value={l.id}>
              {l.url.length > 60 ? l.url.slice(0, 60) + '…' : l.url}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-emerald-500 transition-colors"
        />

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cerca errore…"
          className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500 transition-colors w-64"
        />

        {(linkId || date || search) && (
          <button
            onClick={clearFilters}
            className="text-sm text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            Pulisci filtri
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="py-12 text-center text-zinc-500 text-sm">Loading…</div>
        ) : logs.length === 0 ? (
          <div className="py-16 text-center text-zinc-500 text-sm">Nessun errore trovato.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-zinc-500 border-b border-zinc-800">
                <th className="py-3 px-4 text-left font-medium">Timestamp</th>
                <th className="py-3 px-4 text-left font-medium">URL</th>
                <th className="py-3 px-4 text-left font-medium">IP</th>
                <th className="py-3 px-4 text-left font-medium">Errore</th>
                <th className="py-3 px-4 text-right font-medium">Durata</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr
                  key={log.id}
                  onClick={() => setSelectedLog(log as LogWithLink)}
                  className="border-t border-zinc-800 hover:bg-zinc-800/40 transition-colors cursor-pointer"
                >
                  <td className="py-3 px-4 text-zinc-400 whitespace-nowrap text-xs">
                    {new Date(log.timestamp).toLocaleString('it-IT')}
                  </td>
                  <td className="py-3 px-4 max-w-[200px]">
                    <span
                      className="text-zinc-300 text-xs font-mono truncate block"
                      title={log.link?.url ?? log.linkId}
                    >
                      {log.link?.url ?? log.linkId}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-zinc-400 text-xs font-mono whitespace-nowrap">
                    {log.ipUsed ?? '—'}
                  </td>
                  <td className="py-3 px-4 max-w-[320px]">
                    <span className="text-red-400 text-xs truncate block">
                      {log.errorMessage ?? '—'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right text-zinc-500 text-xs whitespace-nowrap">
                    {log.durationMs != null ? `${log.durationMs}ms` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {total > 0 && (
        <div className="flex items-center justify-between text-sm text-zinc-500">
          <span>{from}–{to} di {total}</span>
          <div className="flex gap-2">
            <button
              onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
              disabled={offset === 0}
              className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors text-zinc-300 text-xs"
            >
              ← Precedente
            </button>
            <button
              onClick={() => setOffset(offset + PAGE_SIZE)}
              disabled={to >= total}
              className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors text-zinc-300 text-xs"
            >
              Successivo →
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
