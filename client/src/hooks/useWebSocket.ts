import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'

export function useWebSocket() {
  const queryClient = useQueryClient()
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isActiveRef = useRef(true)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    isActiveRef.current = true

    function connect() {
      if (!isActiveRef.current) return

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const token = sessionStorage.getItem('lt_secret') ?? ''
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`)
      wsRef.current = ws

      ws.onopen = () => {
        if (isActiveRef.current) setConnected(true)
      }

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          if (data.type === 'click') {
            queryClient.invalidateQueries({ queryKey: ['stats'] })
            queryClient.invalidateQueries({ queryKey: ['links'] })
            queryClient.invalidateQueries({ queryKey: ['logs'] })
          }
        } catch {
          // ignore parse errors
        }
      }

      ws.onclose = () => {
        if (!isActiveRef.current) return
        setConnected(false)
        reconnectRef.current = setTimeout(connect, 3000)
      }

      ws.onerror = () => {
        ws.close()
      }
    }

    connect()

    return () => {
      isActiveRef.current = false
      if (reconnectRef.current) clearTimeout(reconnectRef.current)
      wsRef.current?.close()
    }
  }, [queryClient])

  return { connected }
}
