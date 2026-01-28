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

// Beat type labels
const BEAT_LABELS = {
  N: 'Normal',
  VEB: 'VEB',
  PAC: 'PAC',
  PVC: 'PVC',
  LBBB: 'LBBB',
  RBBB: 'RBBB',
  SVPB: 'SVPB',
  R_ON_T: 'R-on-T',
  '?': 'Unknown'
}

export function MetricsPanel({ metrics }) {
  const getValue = (key, decimals = 1) => {
    if (!metrics || metrics[key] === null || metrics[key] === undefined) {
      return '--'
    }
    return typeof metrics[key] === 'number'
      ? metrics[key].toFixed(decimals)
      : metrics[key]
  }

  const getQualityColor = () => {
    const quality = metrics?.signal_quality
    if (!quality) return '#666'
    if (quality >= 80) return '#00ff88'
    if (quality >= 50) return '#ffaa00'
    return '#ff4444'
  }

  // Get abnormal beat counts (everything except Normal)
  const getAbnormalBeats = () => {
    const counts = metrics?.beat_counts || {}
    const abnormal = []
    for (const [type, count] of Object.entries(counts)) {
      if (type !== 'N' && count > 0) {
        abnormal.push({ type, count, color: BEAT_COLORS[type], label: BEAT_LABELS[type] })
      }
    }
    return abnormal
  }

  const abnormalBeats = getAbnormalBeats()
  const totalBeats = metrics?.peaks?.length || 0
  const normalBeats = metrics?.beat_counts?.N || 0
  const abnormalCount = totalBeats - normalBeats

  return (
    <div className="metrics-panel">
      <div className="metric-card heart-rate">
        <div className="metric-icon">&#9829;</div>
        <div className="metric-value">{getValue('heart_rate_bpm')}</div>
        <div className="metric-label">BPM</div>
      </div>

      <div className="metric-card">
        <div className="metric-value">{getValue('hrv_sdnn')}</div>
        <div className="metric-label">SDNN (ms)</div>
      </div>

      <div className="metric-card">
        <div className="metric-value">{getValue('hrv_rmssd')}</div>
        <div className="metric-label">RMSSD (ms)</div>
      </div>

      <div className="metric-card" style={{ borderColor: getQualityColor() }}>
        <div className="metric-value" style={{ color: getQualityColor() }}>
          {getValue('signal_quality', 0)}%
        </div>
        <div className="metric-label">Signal Quality</div>
      </div>

      <div className="metric-card">
        <div className="metric-value">
          {totalBeats}
        </div>
        <div className="metric-label">Total Beats</div>
      </div>

      {/* Abnormal Beat Summary Card */}
      <div className={`metric-card ${abnormalCount > 0 ? 'abnormal-alert' : ''}`}>
        <div className="metric-value" style={{ color: abnormalCount > 0 ? '#f44336' : '#4CAF50' }}>
          {abnormalCount}
        </div>
        <div className="metric-label">Abnormal</div>
      </div>

      {/* Abnormal Beat Badges */}
      {abnormalBeats.length > 0 && (
        <div className="metric-card wide abnormal-breakdown">
          <div className="metric-label">Detected Abnormalities</div>
          <div className="abnormal-badges">
            {abnormalBeats.map(({ type, count, color, label }) => (
              <span
                key={type}
                className="beat-badge"
                style={{ backgroundColor: color }}
                title={label}
              >
                {type}: {count}
              </span>
            ))}
          </div>
        </div>
      )}

      {metrics?.rr_intervals_ms?.length > 0 && (
        <div className="metric-card wide">
          <div className="metric-value small">
            {metrics.rr_intervals_ms.map(rr => rr.toFixed(0)).join(', ')}
          </div>
          <div className="metric-label">RR Intervals (ms)</div>
        </div>
      )}
    </div>
  )
}
