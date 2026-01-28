// Feature selection panel for ECG beat type filtering
const FEATURE_CONFIG = [
  {
    group: 'Basic Detection',
    features: [
      { id: 'QRS', label: 'QRS Complexes', color: '#4CAF50', description: 'All detected R-peaks' }
    ]
  },
  {
    group: 'Ventricular Arrhythmias',
    features: [
      { id: 'VEB', label: 'VEB', color: '#f44336', description: 'Ventricular Ectopic Beat' },
      { id: 'PVC', label: 'PVC', color: '#f44336', description: 'Premature Ventricular Contraction' },
      { id: 'R_ON_T', label: 'R-on-T', color: '#ff0000', description: 'R-on-T phenomenon (dangerous)' }
    ]
  },
  {
    group: 'Supraventricular',
    features: [
      { id: 'PAC', label: 'PAC', color: '#FF9800', description: 'Premature Atrial Contraction' },
      { id: 'SVPB', label: 'SVPB', color: '#FF9800', description: 'Supraventricular Premature Beat' }
    ]
  },
  {
    group: 'Conduction Disorders',
    features: [
      { id: 'LBBB', label: 'LBBB', color: '#9C27B0', description: 'Left Bundle Branch Block' },
      { id: 'RBBB', label: 'RBBB', color: '#E91E63', description: 'Right Bundle Branch Block' }
    ]
  },
  {
    group: 'Normal',
    features: [
      { id: 'N', label: 'Normal Beat', color: '#4CAF50', description: 'Normal sinus rhythm beat' }
    ]
  }
]

export function FeaturePanel({
  selectedFeatures,
  onFeatureToggle,
  beatCounts = {},
  onSelectAll,
  onSelectNone,
  collapsed = false,
  onToggleCollapse
}) {
  const totalBeats = Object.values(beatCounts).reduce((sum, count) => sum + count, 0)
  const abnormalBeats = totalBeats - (beatCounts['N'] || 0)

  return (
    <div className={`feature-panel ${collapsed ? 'collapsed' : ''}`}>
      <div className="feature-panel-header">
        <h3>Beat Detection</h3>
        <button
          className="collapse-btn"
          onClick={onToggleCollapse}
          title={collapsed ? 'Expand' : 'Collapse'}
        >
          {collapsed ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 18l6-6-6-6" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          )}
        </button>
      </div>

      {!collapsed && (
        <>
          {/* Summary Stats */}
          <div className="feature-summary">
            <div className="summary-stat">
              <span className="stat-number">{totalBeats}</span>
              <span className="stat-label">Total</span>
            </div>
            <div className="summary-stat normal">
              <span className="stat-number">{beatCounts['N'] || 0}</span>
              <span className="stat-label">Normal</span>
            </div>
            <div className="summary-stat abnormal">
              <span className="stat-number">{abnormalBeats}</span>
              <span className="stat-label">Abnormal</span>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="feature-actions">
            <button onClick={onSelectAll} className="action-btn">
              Select All
            </button>
            <button onClick={onSelectNone} className="action-btn">
              Clear All
            </button>
          </div>

          {/* Feature Groups */}
          <div className="feature-groups">
            {FEATURE_CONFIG.map(group => (
              <div key={group.group} className="feature-group">
                <div className="group-header">{group.group}</div>
                <div className="feature-list">
                  {group.features.map(feature => {
                    const count = beatCounts[feature.id] || 0
                    const isSelected = selectedFeatures.has(feature.id)

                    return (
                      <label
                        key={feature.id}
                        className={`feature-item ${isSelected ? 'selected' : ''}`}
                        title={feature.description}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onFeatureToggle(feature.id)}
                        />
                        <span
                          className="feature-color"
                          style={{ backgroundColor: feature.color }}
                        />
                        <span className="feature-label">{feature.label}</span>
                        {count > 0 && (
                          <span className="feature-count" style={{ color: feature.color }}>
                            {count}
                          </span>
                        )}
                      </label>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Beat Distribution */}
          {totalBeats > 0 && (
            <div className="beat-distribution">
              <div className="distribution-header">Distribution</div>
              <div className="distribution-bar">
                {FEATURE_CONFIG.flatMap(g => g.features).map(feature => {
                  const count = beatCounts[feature.id] || 0
                  if (count === 0) return null
                  const percentage = (count / totalBeats) * 100
                  return (
                    <div
                      key={feature.id}
                      className="distribution-segment"
                      style={{
                        width: `${percentage}%`,
                        backgroundColor: feature.color
                      }}
                      title={`${feature.label}: ${count} (${percentage.toFixed(1)}%)`}
                    />
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

// Export the feature config for use elsewhere
export { FEATURE_CONFIG }
