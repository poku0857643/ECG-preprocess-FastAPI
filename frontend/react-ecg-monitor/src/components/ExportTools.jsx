// Export tools for ECG data: JSON, CSV, and Screenshot
import { useCallback } from 'react'

export function ExportTools({ signalData, metrics, fs, canvasRef }) {
  // Export full data as JSON
  const exportJSON = useCallback(() => {
    if (!signalData || signalData.length === 0) {
      alert('No signal data to export')
      return
    }

    const exportData = {
      metadata: {
        exportDate: new Date().toISOString(),
        samplingRate: fs,
        duration: signalData.length / fs,
        sampleCount: signalData.length
      },
      signal: signalData,
      metrics: metrics ? {
        peaks: metrics.peaks,
        beatClassifications: metrics.beat_classifications,
        beatCounts: metrics.beat_counts,
        heartRateBpm: metrics.heart_rate_bpm,
        rrIntervals: metrics.rr_intervals_ms,
        hrvSdnn: metrics.hrv_sdnn,
        hrvRmssd: metrics.hrv_rmssd,
        signalQuality: metrics.signal_quality,
        timestamp: metrics.timestamp
      } : null
    }

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ecg_export_${new Date().toISOString().slice(0, 19).replace(/[:-]/g, '')}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, [signalData, metrics, fs])

  // Export as CSV
  const exportCSV = useCallback(() => {
    if (!signalData || signalData.length === 0) {
      alert('No signal data to export')
      return
    }

    // Create classification lookup
    const classificationMap = new Map()
    if (metrics?.beat_classifications) {
      metrics.beat_classifications.forEach(c => {
        classificationMap.set(c.index, c)
      })
    }

    // Create peak set for quick lookup
    const peakSet = new Set(metrics?.peaks || [])

    // Build CSV header
    const headers = ['sample_index', 'time_s', 'amplitude', 'is_peak', 'beat_type', 'confidence', 'rr_ms']
    let csv = headers.join(',') + '\n'

    // Build CSV rows
    for (let i = 0; i < signalData.length; i++) {
      const time = (i / fs).toFixed(4)
      const amplitude = signalData[i].toFixed(6)
      const isPeak = peakSet.has(i) ? 1 : 0
      const classification = classificationMap.get(i)
      const beatType = classification?.type || ''
      const confidence = classification?.confidence?.toFixed(2) || ''
      const rrMs = classification?.rr_ms?.toFixed(1) || ''

      csv += `${i},${time},${amplitude},${isPeak},${beatType},${confidence},${rrMs}\n`
    }

    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ecg_export_${new Date().toISOString().slice(0, 19).replace(/[:-]/g, '')}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, [signalData, metrics, fs])

  // Capture canvas screenshot
  const captureScreenshot = useCallback(() => {
    const canvas = canvasRef?.current?.getCanvas?.()
    if (!canvas) {
      alert('Canvas not available for screenshot')
      return
    }

    try {
      const dataUrl = canvas.toDataURL('image/png')
      const a = document.createElement('a')
      a.href = dataUrl
      a.download = `ecg_screenshot_${new Date().toISOString().slice(0, 19).replace(/[:-]/g, '')}.png`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    } catch (error) {
      console.error('Screenshot failed:', error)
      alert('Failed to capture screenshot')
    }
  }, [canvasRef])

  const hasData = signalData && signalData.length > 0

  return (
    <div className="export-tools">
      <div className="export-header">Export Data</div>
      <div className="export-buttons">
        <button
          className="export-btn json"
          onClick={exportJSON}
          disabled={!hasData}
          title="Export full signal and metrics as JSON"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="12" y1="18" x2="12" y2="12" />
            <line x1="9" y1="15" x2="15" y2="15" />
          </svg>
          JSON
        </button>
        <button
          className="export-btn csv"
          onClick={exportCSV}
          disabled={!hasData}
          title="Export signal data as CSV"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="8" y1="13" x2="16" y2="13" />
            <line x1="8" y1="17" x2="16" y2="17" />
          </svg>
          CSV
        </button>
        <button
          className="export-btn screenshot"
          onClick={captureScreenshot}
          disabled={!hasData}
          title="Capture waveform as PNG image"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <polyline points="21 15 16 10 5 21" />
          </svg>
          PNG
        </button>
      </div>
      {hasData && (
        <div className="export-info">
          {signalData.length.toLocaleString()} samples ({(signalData.length / fs).toFixed(1)}s)
        </div>
      )}
    </div>
  )
}
