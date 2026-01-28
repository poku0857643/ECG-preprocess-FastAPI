import { useState, useCallback, useRef, useEffect } from 'react'

export function useWebSocket(url) {
  const [isConnected, setIsConnected] = useState(false)
  const [metrics, setMetrics] = useState(null)
  const [error, setError] = useState(null)
  const wsRef = useRef(null)
  const signalBufferRef = useRef([])

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    try {
      wsRef.current = new WebSocket(url)

      wsRef.current.onopen = () => {
        setIsConnected(true)
        setError(null)
        console.log('WebSocket connected')
      }

      wsRef.current.onclose = () => {
        setIsConnected(false)
        console.log('WebSocket disconnected')
      }

      wsRef.current.onerror = (e) => {
        setError('WebSocket error')
        console.error('WebSocket error:', e)
      }

      wsRef.current.onmessage = (event) => {
        const data = JSON.parse(event.data)
        if (data.status === 'buffering') {
          // Still buffering, update progress
          setMetrics(prev => ({ ...prev, buffering: data }))
        } else if (data.heart_rate_bpm !== undefined) {
          setMetrics(data)
        }
      }
    } catch (err) {
      setError(err.message)
    }
  }, [url])

  const disconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
  }, [])

  const sendChunk = useCallback((chunk, fs = 500) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      // Store signal for display
      signalBufferRef.current = [...signalBufferRef.current, ...chunk].slice(-fs * 5)

      wsRef.current.send(JSON.stringify({ chunk, fs }))
    }
  }, [])

  const sendCommand = useCallback((command) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ command }))
    }
  }, [])

  const getSignalBuffer = useCallback(() => {
    return signalBufferRef.current
  }, [])

  const clearSignalBuffer = useCallback(() => {
    signalBufferRef.current = []
  }, [])

  useEffect(() => {
    return () => {
      disconnect()
    }
  }, [disconnect])

  return {
    isConnected,
    metrics,
    error,
    connect,
    disconnect,
    sendChunk,
    sendCommand,
    getSignalBuffer,
    clearSignalBuffer
  }
}