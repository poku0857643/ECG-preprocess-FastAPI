import { useRef, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react'

// Medical color scheme
const COLORS = {
  background: '#0a0a14',
  gridSmall: '#1a2a3a',
  gridLarge: '#2a3a4a',
  waveform: '#1565C0',      // Medical blue
  peakNormal: '#4CAF50',    // Green
  peakVEB: '#f44336',       // Red
  peakPAC: '#FF9800',       // Orange
  peakPVC: '#f44336',       // Red
  peakLBBB: '#9C27B0',      // Purple
  peakRBBB: '#E91E63',      // Pink
  peakSVPB: '#FF9800',      // Orange
  peakRonT: '#ff0000',      // Bright red (dangerous)
  peakUnknown: '#888888',   // Gray
  timeMarker: '#4a5a6a',
  amplitudeScale: '#5a6a7a',
  text: '#8a9aaa'
}

// Map beat type to color
const getBeatColor = (beatType) => {
  switch (beatType) {
    case 'N': return COLORS.peakNormal
    case 'VEB': return COLORS.peakVEB
    case 'PAC': return COLORS.peakPAC
    case 'PVC': return COLORS.peakPVC
    case 'LBBB': return COLORS.peakLBBB
    case 'RBBB': return COLORS.peakRBBB
    case 'SVPB': return COLORS.peakSVPB
    case 'R_ON_T': return COLORS.peakRonT
    default: return COLORS.peakUnknown
  }
}

export const ECGCanvas = forwardRef(function ECGCanvas({
  signalData,
  peaks,
  beatClassifications = [],
  selectedFeatures = new Set(['QRS', 'N', 'VEB', 'PAC', 'PVC']),
  fs = 500,
  speed = 25
}, ref) {
  const canvasRef = useRef(null)
  const animationRef = useRef(null)

  // Expose canvas ref for screenshot functionality
  useImperativeHandle(ref, () => ({
    getCanvas: () => canvasRef.current
  }))

  const drawGrid = useCallback((ctx, width, height) => {
    // Background
    ctx.fillStyle = COLORS.background
    ctx.fillRect(0, 0, width, height)

    // Calculate grid size based on speed (25mm/s standard)
    const smallGrid = 4 // pixels per mm at standard speed
    const largeGrid = smallGrid * 5 // 5mm = 200ms at 25mm/s

    // Small grid (1mm = 40ms at 25mm/s)
    ctx.strokeStyle = COLORS.gridSmall
    ctx.lineWidth = 0.5

    for (let x = 0; x < width; x += smallGrid) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }
    for (let y = 0; y < height; y += smallGrid) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }

    // Large grid (5mm = 200ms at 25mm/s)
    ctx.strokeStyle = COLORS.gridLarge
    ctx.lineWidth = 1

    for (let x = 0; x < width; x += largeGrid) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }
    for (let y = 0; y < height; y += largeGrid) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }
  }, [])

  const drawTimeMarkers = useCallback((ctx, width, height, startIdx, pixelsPerSample) => {
    // Draw time markers at 1 second intervals
    ctx.fillStyle = COLORS.text
    ctx.font = '10px monospace'
    ctx.textAlign = 'center'

    const samplesPerSecond = fs
    const pixelsPerSecond = samplesPerSecond * pixelsPerSample

    // Find the first second boundary in our visible range
    const startTime = startIdx / fs
    const firstSecond = Math.ceil(startTime)

    for (let sec = firstSecond; sec < (startIdx + width / pixelsPerSample) / fs; sec++) {
      const sampleIdx = sec * fs
      const x = (sampleIdx - startIdx) * pixelsPerSample

      if (x >= 0 && x <= width) {
        // Draw tick mark
        ctx.strokeStyle = COLORS.timeMarker
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x, height - 20)
        ctx.lineTo(x, height - 10)
        ctx.stroke()

        // Draw time label
        ctx.fillText(`${sec}s`, x, height - 3)
      }
    }
  }, [fs])

  const drawAmplitudeScale = useCallback((ctx, width, height, amplitudeScale) => {
    // Draw mV scale on the left side
    ctx.fillStyle = COLORS.text
    ctx.font = '10px monospace'
    ctx.textAlign = 'right'

    const centerY = height / 2
    const mVperPixel = 1 / amplitudeScale // Convert pixel scale to mV

    // Draw scale markers at 0.5mV intervals
    const mVIntervals = [-1.5, -1.0, -0.5, 0, 0.5, 1.0, 1.5]

    ctx.strokeStyle = COLORS.amplitudeScale
    ctx.lineWidth = 1

    mVIntervals.forEach(mV => {
      const y = centerY - (mV * amplitudeScale)
      if (y >= 10 && y <= height - 10) {
        // Draw tick
        ctx.beginPath()
        ctx.moveTo(5, y)
        ctx.lineTo(15, y)
        ctx.stroke()

        // Draw label
        ctx.fillText(`${mV.toFixed(1)}`, 38, y + 3)
      }
    })

    // Draw "mV" label
    ctx.save()
    ctx.translate(12, centerY)
    ctx.rotate(-Math.PI / 2)
    ctx.textAlign = 'center'
    ctx.fillText('mV', 0, 0)
    ctx.restore()
  }, [])

  const drawWaveform = useCallback((ctx, width, height, signal, peakIndices, classifications) => {
    if (!signal || signal.length === 0) return { startIdx: 0 }

    const centerY = height / 2
    const amplitudeScale = height / 4 // Scale factor for amplitude
    const pixelsPerSample = (speed * 4) / fs // Convert mm/s to pixels/sample

    // Medical blue waveform
    ctx.strokeStyle = COLORS.waveform
    ctx.lineWidth = 2
    ctx.beginPath()

    const startIdx = Math.max(0, signal.length - Math.floor(width / pixelsPerSample))

    for (let i = startIdx; i < signal.length; i++) {
      const x = (i - startIdx) * pixelsPerSample
      const y = centerY - signal[i] * amplitudeScale

      if (i === startIdx) {
        ctx.moveTo(x, y)
      } else {
        ctx.lineTo(x, y)
      }
    }
    ctx.stroke()

    // Create a map of peak index to classification
    const classificationMap = new Map()
    if (classifications && classifications.length > 0) {
      classifications.forEach(c => {
        classificationMap.set(c.index, c)
      })
    }

    // Draw beat markers based on classification
    if (peakIndices && peakIndices.length > 0) {
      peakIndices.forEach(peakIdx => {
        const adjustedIdx = peakIdx - startIdx
        if (adjustedIdx >= 0 && peakIdx < signal.length) {
          const x = adjustedIdx * pixelsPerSample
          const y = centerY - signal[peakIdx] * amplitudeScale

          // Get classification for this peak
          const classification = classificationMap.get(peakIdx)
          const beatType = classification?.type || 'N'

          // Check if this beat type is in selected features
          const showQRS = selectedFeatures.has('QRS')
          const showThisBeat = selectedFeatures.has(beatType)

          if (showQRS || showThisBeat) {
            const color = getBeatColor(beatType)

            // Draw marker circle
            ctx.fillStyle = color
            ctx.beginPath()
            ctx.arc(x, y, 6, 0, Math.PI * 2)
            ctx.fill()

            // Draw beat type label for non-normal beats
            if (beatType !== 'N' && showThisBeat) {
              ctx.fillStyle = color
              ctx.font = 'bold 10px monospace'
              ctx.textAlign = 'center'
              ctx.fillText(beatType, x, y - 12)

              // Draw R-on-T warning indicator
              if (beatType === 'R_ON_T') {
                ctx.strokeStyle = '#ff0000'
                ctx.lineWidth = 2
                ctx.beginPath()
                ctx.arc(x, y, 10, 0, Math.PI * 2)
                ctx.stroke()
              }
            }
          }
        }
      })
    }

    return { startIdx, pixelsPerSample, amplitudeScale }
  }, [fs, speed, selectedFeatures])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    const { width, height } = canvas.getBoundingClientRect()

    canvas.width = width
    canvas.height = height

    const render = () => {
      // Draw grid
      drawGrid(ctx, width, height)

      // Draw waveform and get rendering info
      const { startIdx, pixelsPerSample, amplitudeScale } = drawWaveform(
        ctx, width, height, signalData, peaks, beatClassifications
      )

      // Draw time markers
      if (signalData && signalData.length > 0 && pixelsPerSample) {
        drawTimeMarkers(ctx, width, height, startIdx, pixelsPerSample)
      }

      // Draw amplitude scale
      if (amplitudeScale) {
        drawAmplitudeScale(ctx, width, height, amplitudeScale)
      }

      animationRef.current = requestAnimationFrame(render)
    }

    render()

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [signalData, peaks, beatClassifications, drawGrid, drawWaveform, drawTimeMarkers, drawAmplitudeScale])

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: '100%',
        height: '300px',
        borderRadius: '8px'
      }}
    />
  )
})
