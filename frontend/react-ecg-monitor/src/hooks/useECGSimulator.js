import { useState, useRef, useCallback } from 'react'

export function useECGSimulator(fs = 500) {
  const [isRunning, setIsRunning] = useState(false)
  const intervalRef = useRef(null)
  const timeRef = useRef(0)

  const generateECGChunk = useCallback((duration = 0.1) => {
    const samples = Math.floor(fs * duration)
    const chunk = []

    for (let i = 0; i < samples; i++) {
      const t = timeRef.current + i / fs
      let value = 0

      // Baseline with slight respiratory variation
      value += Math.sin(2 * Math.PI * 0.25 * t) * 0.05

      // P wave (atrial depolarization)
      const beatPhase = t % 0.8 // ~75 bpm
      if (beatPhase >= 0.1 && beatPhase < 0.2) {
        const pPhase = (beatPhase - 0.1) / 0.1
        value += 0.15 * Math.sin(Math.PI * pPhase)
      }

      // QRS complex
      if (beatPhase >= 0.2 && beatPhase < 0.28) {
        const qrsPhase = (beatPhase - 0.2) / 0.08
        // Q wave
        if (qrsPhase < 0.2) {
          value -= 0.1 * Math.sin(Math.PI * qrsPhase / 0.2)
        }
        // R wave
        else if (qrsPhase < 0.5) {
          value += 1.5 * Math.sin(Math.PI * (qrsPhase - 0.2) / 0.3)
        }
        // S wave
        else if (qrsPhase < 0.8) {
          value -= 0.3 * Math.sin(Math.PI * (qrsPhase - 0.5) / 0.3)
        }
      }

      // T wave (ventricular repolarization)
      if (beatPhase >= 0.35 && beatPhase < 0.55) {
        const tPhase = (beatPhase - 0.35) / 0.2
        value += 0.3 * Math.sin(Math.PI * tPhase)
      }

      // Add small noise
      value += (Math.random() - 0.5) * 0.02

      chunk.push(value)
    }

    timeRef.current += duration
    return chunk
  }, [fs])

  const start = useCallback((onChunk, intervalMs = 100) => {
    if (isRunning) return

    setIsRunning(true)
    timeRef.current = 0

    intervalRef.current = setInterval(() => {
      const chunk = generateECGChunk(intervalMs / 1000)
      onChunk(chunk)
    }, intervalMs)
  }, [isRunning, generateECGChunk])

  const stop = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    setIsRunning(false)
  }, [])

  const reset = useCallback(() => {
    stop()
    timeRef.current = 0
  }, [stop])

  return {
    isRunning,
    start,
    stop,
    reset,
    generateECGChunk
  }
}