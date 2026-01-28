import { useMemo } from 'react'

// Beat type color mapping
const BEAT_COLORS = {
  N: '#4CAF50',
  VEB: '#f44336',
  PAC: '#FF9800',
  PVC: '#f44336',
  LBBB: '#9C27B0',
  RBBB: '#E91E63',
  SVPB: '#FF9800',
  R_ON_T: '#ff0000',
  '?': '#888888'
}

// Beat type full labels
const BEAT_LABELS = {
  N: 'Normal Sinus',
  VEB: 'Ventricular Ectopic Beat',
  PAC: 'Premature Atrial Contraction',
  PVC: 'Premature Ventricular Contraction',
  LBBB: 'Left Bundle Branch Block',
  RBBB: 'Right Bundle Branch Block',
  SVPB: 'Supraventricular Premature Beat',
  R_ON_T: 'R-on-T Phenomenon',
  '?': 'Unknown'
}

export function SignalViewer({ signalData, fs, metrics }) {
  const stats = useMemo(() => {
    if (!signalData || signalData.length === 0) {
      return null
    }

    const min = Math.min(...signalData)
    const max = Math.max(...signalData)
    const mean = signalData.reduce((a, b) => a + b, 0) / signalData.length
    const variance = signalData.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / signalData.length
    const std = Math.sqrt(variance)
    const duration = signalData.length / fs

    return { min, max, mean, std, duration, samples: signalData.length }
  }, [signalData, fs])

  const beatStats = useMemo(() => {
    if (!metrics?.beat_counts) return null

    const counts = metrics.beat_counts
    const total = Object.values(counts).reduce((sum, c) => sum + c, 0)
    const normal = counts['N'] || 0
    const abnormal = total - normal

    // Calculate percentages and prepare data for chart
    const breakdown = Object.entries(counts)
      .filter(([_, count]) => count > 0)
      .map(([type, count]) => ({
        type,
        count,
        percentage: total > 0 ? (count / total) * 100 : 0,
        color: BEAT_COLORS[type],
        label: BEAT_LABELS[type]
      }))
      .sort((a, b) => b.count - a.count)

    return {
      total,
      normal,
      abnormal,
      abnormalPercentage: total > 0 ? (abnormal / total) * 100 : 0,
      breakdown
    }
  }, [metrics])

  if (!stats) {
    return (
      <div className="signal-viewer empty">
        <div className="empty-state">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
          </svg>
          <p>No signal data</p>
          <span>Connect and start streaming to view signal</span>
        </div>
      </div>
    )
  }

  return (
    <div className="signal-viewer">
      <h3>Signal Information</h3>

      <div className="signal-stats-grid">
        <div className="stat-item">
          <span className="stat-label">Duration</span>
          <span className="stat-value">{stats.duration.toFixed(2)}s</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Samples</span>
          <span className="stat-value">{stats.samples.toLocaleString()}</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Sample Rate</span>
          <span className="stat-value">{fs} Hz</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Min</span>
          <span className="stat-value">{stats.min.toFixed(3)}</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Max</span>
          <span className="stat-value">{stats.max.toFixed(3)}</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Mean</span>
          <span className="stat-value">{stats.mean.toFixed(3)}</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Std Dev</span>
          <span className="stat-value">{stats.std.toFixed(3)}</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Range</span>
          <span className="stat-value">{(stats.max - stats.min).toFixed(3)}</span>
        </div>
      </div>

      {metrics && (
        <div className="processing-stats">
          <h4>Processing Results</h4>
          <div className="signal-stats-grid">
            <div className="stat-item highlight">
              <span className="stat-label">R-Peaks</span>
              <span className="stat-value">{metrics.peaks?.length || 0}</span>
            </div>
            <div className="stat-item highlight">
              <span className="stat-label">Avg RR</span>
              <span className="stat-value">
                {metrics.rr_intervals_ms?.length > 0
                  ? (metrics.rr_intervals_ms.reduce((a, b) => a + b, 0) / metrics.rr_intervals_ms.length).toFixed(0)
                  : '--'} ms
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Beat Classification Summary */}
      {beatStats && beatStats.total > 0 && (
        <div className="beat-classification-section">
          <h4>Beat Classification Analysis</h4>

          {/* Summary Cards */}
          <div className="beat-summary-cards">
            <div className="beat-summary-card">
              <span className="beat-count">{beatStats.total}</span>
              <span className="beat-label">Total Beats</span>
            </div>
            <div className="beat-summary-card normal">
              <span className="beat-count">{beatStats.normal}</span>
              <span className="beat-label">Normal ({(100 - beatStats.abnormalPercentage).toFixed(1)}%)</span>
            </div>
            <div className={`beat-summary-card ${beatStats.abnormal > 0 ? 'abnormal' : ''}`}>
              <span className="beat-count">{beatStats.abnormal}</span>
              <span className="beat-label">Abnormal ({beatStats.abnormalPercentage.toFixed(1)}%)</span>
            </div>
          </div>

          {/* Beat Type Breakdown */}
          <div className="beat-breakdown">
            <div className="breakdown-header">Beat Type Breakdown</div>
            <div className="beat-bars">
              {beatStats.breakdown.map(({ type, count, percentage, color, label }) => (
                <div key={type} className="beat-bar-row">
                  <div className="beat-type-info">
                    <span
                      className="beat-type-dot"
                      style={{ backgroundColor: color }}
                    />
                    <span className="beat-type-name" title={label}>{type}</span>
                    <span className="beat-type-count">{count}</span>
                  </div>
                  <div className="beat-bar-container">
                    <div
                      className="beat-bar-fill"
                      style={{
                        width: `${percentage}%`,
                        backgroundColor: color
                      }}
                    />
                    <span className="beat-bar-percentage">{percentage.toFixed(1)}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Classification Details Table */}
          {metrics.beat_classifications?.length > 0 && (
            <div className="classification-details">
              <div className="breakdown-header">Recent Classifications</div>
              <div className="classification-table">
                <div className="table-header">
                  <span>Index</span>
                  <span>Type</span>
                  <span>Confidence</span>
                  <span>RR (ms)</span>
                  <span>QRS (ms)</span>
                </div>
                <div className="table-body">
                  {metrics.beat_classifications.slice(-10).map((beat, idx) => (
                    <div key={idx} className="table-row">
                      <span>{beat.index}</span>
                      <span style={{ color: BEAT_COLORS[beat.type] }}>{beat.type}</span>
                      <span>{(beat.confidence * 100).toFixed(0)}%</span>
                      <span>{beat.rr_ms?.toFixed(0) || '--'}</span>
                      <span>{beat.qrs_width_ms?.toFixed(0) || '--'}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
