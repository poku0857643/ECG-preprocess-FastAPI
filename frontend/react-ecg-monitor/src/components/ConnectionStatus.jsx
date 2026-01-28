import { LoadingSpinner } from './LoadingSpinner'

export function ConnectionStatus({ status, bufferInfo }) {
  const getStatusConfig = () => {
    switch (status) {
      case 'connecting':
        return {
          color: '#ffaa00',
          text: 'Connecting...',
          icon: <LoadingSpinner size={16} color="#ffaa00" />
        }
      case 'connected':
        return {
          color: '#00ff88',
          text: 'Connected',
          icon: <span className="status-dot connected" />
        }
      case 'disconnected':
        return {
          color: '#ff4444',
          text: 'Disconnected',
          icon: <span className="status-dot disconnected" />
        }
      case 'buffering':
        return {
          color: '#00aaff',
          text: 'Buffering...',
          icon: <LoadingSpinner size={16} color="#00aaff" />
        }
      case 'processing':
        return {
          color: '#00ff88',
          text: 'Processing',
          icon: <span className="status-dot processing" />
        }
      default:
        return {
          color: '#666',
          text: 'Unknown',
          icon: null
        }
    }
  }

  const config = getStatusConfig()

  return (
    <div className="connection-status-container">
      <div
        className="connection-status"
        style={{ borderColor: config.color }}
      >
        {config.icon}
        <span style={{ color: config.color }}>{config.text}</span>
      </div>

      {bufferInfo && status === 'buffering' && (
        <div className="buffer-info">
          <div className="buffer-progress">
            <div
              className="buffer-progress-fill"
              style={{
                width: `${(bufferInfo.buffer_size / bufferInfo.min_samples) * 100}%`
              }}
            />
          </div>
          <span className="buffer-text">
            {bufferInfo.buffer_size} / {bufferInfo.min_samples} samples
          </span>
        </div>
      )}
    </div>
  )
}