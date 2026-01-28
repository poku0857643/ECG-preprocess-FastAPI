export function ProgressBar({
  current,
  total,
  label = 'Progress',
  showPercentage = true,
  color = '#00ff88',
  animated = true
}) {
  const percentage = total > 0 ? Math.min((current / total) * 100, 100) : 0

  return (
    <div className="progress-container">
      <div className="progress-header">
        <span className="progress-label">{label}</span>
        {showPercentage && (
          <span className="progress-percentage">{percentage.toFixed(0)}%</span>
        )}
      </div>
      <div className="progress-bar-track">
        <div
          className={`progress-bar-fill ${animated ? 'animated' : ''}`}
          style={{
            width: `${percentage}%`,
            backgroundColor: color
          }}
        />
      </div>
      <div className="progress-details">
        <span>{current.toLocaleString()} / {total.toLocaleString()}</span>
      </div>
    </div>
  )
}