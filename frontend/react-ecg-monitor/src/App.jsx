import { useState, useCallback, useRef } from 'react'
import { useWebSocket } from './hooks/useWebSocket'
import { useECGSimulator } from './hooks/useECGSimulator'
import { ECGCanvas } from './components/ECGCanvas'
import { MetricsPanel } from './components/MetricsPanel'
import { LoadingSpinner } from './components/LoadingSpinner'
import { ProgressBar } from './components/ProgressBar'
import { ConnectionStatus } from './components/ConnectionStatus'
import { SignalViewer } from './components/SignalViewer'
import { FeaturePanel } from './components/FeaturePanel'
import { ExportTools } from './components/ExportTools'

function App() {
  const [wsUrl, setWsUrl] = useState('ws://127.0.0.1:8000/ws/realtimeECG')
  const [fs, setFs] = useState(500)
  const [displaySpeed, setDisplaySpeed] = useState(25)
  const [signalBuffer, setSignalBuffer] = useState([])
  const [connectionState, setConnectionState] = useState('disconnected')
  const [activeTab, setActiveTab] = useState('monitor') // 'monitor' | 'details'

  // Feature panel state
  const [selectedFeatures, setSelectedFeatures] = useState(
    new Set(['QRS', 'N', 'VEB', 'PAC', 'PVC', 'R_ON_T'])
  )
  const [featurePanelCollapsed, setFeaturePanelCollapsed] = useState(false)

  // Canvas ref for screenshot
  const canvasRef = useRef(null)

  const {
    isConnected,
    metrics,
    error,
    connect: wsConnect,
    disconnect: wsDisconnect,
    sendChunk,
    sendCommand
  } = useWebSocket(wsUrl)

  const simulator = useECGSimulator(fs)

  // Determine connection status
  const getConnectionStatus = () => {
    if (connectionState === 'connecting') return 'connecting'
    if (!isConnected) return 'disconnected'
    if (metrics?.buffering) return 'buffering'
    if (simulator.isRunning) return 'processing'
    return 'connected'
  }

  const handleChunk = useCallback((chunk) => {
    setSignalBuffer(prev => [...prev, ...chunk].slice(-fs * 5))
    sendChunk(chunk, fs)
  }, [fs, sendChunk])

  const connect = async () => {
    setConnectionState('connecting')
    await wsConnect()
    setConnectionState('connected')
  }

  const disconnect = () => {
    wsDisconnect()
    simulator.stop()
    setConnectionState('disconnected')
  }

  const toggleConnection = () => {
    if (isConnected) {
      disconnect()
    } else {
      connect()
    }
  }

  const toggleSimulation = () => {
    if (simulator.isRunning) {
      simulator.stop()
    } else {
      if (!isConnected) connect()
      simulator.start(handleChunk, 100)
    }
  }

  const handleReset = () => {
    sendCommand('reset')
    setSignalBuffer([])
    simulator.reset()
  }

  const handleClear = () => {
    setSignalBuffer([])
  }

  // Feature panel handlers
  const handleFeatureToggle = (featureId) => {
    setSelectedFeatures(prev => {
      const next = new Set(prev)
      if (next.has(featureId)) {
        next.delete(featureId)
      } else {
        next.add(featureId)
      }
      return next
    })
  }

  const handleSelectAllFeatures = () => {
    setSelectedFeatures(new Set([
      'QRS', 'N', 'VEB', 'PAC', 'PVC', 'LBBB', 'RBBB', 'SVPB', 'R_ON_T'
    ]))
  }

  const handleSelectNoFeatures = () => {
    setSelectedFeatures(new Set())
  }

  const bufferProgress = metrics?.buffering
    ? (metrics.buffering.buffer_size / metrics.buffering.min_samples) * 100
    : 100

  return (
    <div className="app-container">
      {/* Feature Panel Sidebar */}
      <aside className={`sidebar ${featurePanelCollapsed ? 'collapsed' : ''}`}>
        <FeaturePanel
          selectedFeatures={selectedFeatures}
          onFeatureToggle={handleFeatureToggle}
          beatCounts={metrics?.beat_counts || {}}
          onSelectAll={handleSelectAllFeatures}
          onSelectNone={handleSelectNoFeatures}
          collapsed={featurePanelCollapsed}
          onToggleCollapse={() => setFeaturePanelCollapsed(!featurePanelCollapsed)}
        />
        <ExportTools
          signalData={signalBuffer}
          metrics={metrics}
          fs={fs}
          canvasRef={canvasRef}
        />
      </aside>

      {/* Main Content */}
      <main className="main-content">
        <div className="app">
          <header className="header">
            <div className="header-left">
              <h1>
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#1565C0" strokeWidth="2">
                  <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                </svg>
                ECG Monitor
              </h1>
            </div>
            <ConnectionStatus
              status={getConnectionStatus()}
              bufferInfo={metrics?.buffering}
            />
          </header>

          {/* Tab Navigation */}
          <div className="tab-navigation">
            <button
              className={`tab-btn ${activeTab === 'monitor' ? 'active' : ''}`}
              onClick={() => setActiveTab('monitor')}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
              </svg>
              Live Monitor
            </button>
            <button
              className={`tab-btn ${activeTab === 'details' ? 'active' : ''}`}
              onClick={() => setActiveTab('details')}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="M3 9h18M9 21V9" />
              </svg>
              Signal Details
            </button>
          </div>

          {/* Buffering Progress */}
          {metrics?.buffering && (
            <div className="buffering-section">
              <ProgressBar
                current={metrics.buffering.buffer_size}
                total={metrics.buffering.min_samples}
                label="Buffering Signal"
                color="#00aaff"
              />
            </div>
          )}

          {activeTab === 'monitor' && (
            <>
              <MetricsPanel metrics={metrics} />

              <div className="waveform-section">
                <div className="section-header">
                  <h2>ECG Waveform</h2>
                  {simulator.isRunning && (
                    <div className="live-indicator">
                      <span className="live-dot" />
                      LIVE
                    </div>
                  )}
                </div>

                {signalBuffer.length === 0 ? (
                  <div className="waveform-placeholder">
                    <LoadingSpinner size={48} color="#2d2d44" />
                    <p>Waiting for signal data...</p>
                    <span>Connect and start simulation to view ECG waveform</span>
                  </div>
                ) : (
                  <ECGCanvas
                    ref={canvasRef}
                    signalData={signalBuffer}
                    peaks={metrics?.peaks}
                    beatClassifications={metrics?.beat_classifications}
                    selectedFeatures={selectedFeatures}
                    fs={fs}
                    speed={displaySpeed}
                  />
                )}

                <div className="waveform-info">
                  <span>{displaySpeed} mm/s</span>
                  <span>10 mm/mV</span>
                  <span>{signalBuffer.length.toLocaleString()} samples</span>
                  <span>{(signalBuffer.length / fs).toFixed(1)}s</span>
                </div>
              </div>
            </>
          )}

          {activeTab === 'details' && (
            <SignalViewer
              signalData={signalBuffer}
              fs={fs}
              metrics={metrics}
            />
          )}

          {/* Controls */}
          <div className="controls">
            <div className="controls-grid">
              <div className="control-group">
                <label>WebSocket URL</label>
                <input
                  type="text"
                  value={wsUrl}
                  onChange={(e) => setWsUrl(e.target.value)}
                  disabled={isConnected}
                  placeholder="ws://127.0.0.1:8000/ws/realtimeECG"
                />
              </div>

              <div className="control-group">
                <label>Sampling Rate (Hz)</label>
                <input
                  type="number"
                  value={fs}
                  onChange={(e) => setFs(Number(e.target.value))}
                  min={100}
                  max={1000}
                  disabled={simulator.isRunning}
                />
              </div>

              <div className="control-group">
                <label>Display Speed</label>
                <select
                  value={displaySpeed}
                  onChange={(e) => setDisplaySpeed(Number(e.target.value))}
                >
                  <option value={12.5}>12.5 mm/s (Slow)</option>
                  <option value={25}>25 mm/s (Standard)</option>
                  <option value={50}>50 mm/s (Fast)</option>
                </select>
              </div>
            </div>

            <div className="button-group">
              <button
                onClick={toggleConnection}
                className={isConnected ? 'danger' : 'primary'}
                disabled={connectionState === 'connecting'}
              >
                {connectionState === 'connecting' ? (
                  <>
                    <LoadingSpinner size={16} color="#0d0d1a" />
                    Connecting...
                  </>
                ) : isConnected ? (
                  'Disconnect'
                ) : (
                  'Connect'
                )}
              </button>

              <button
                onClick={toggleSimulation}
                className={simulator.isRunning ? 'warning' : 'success'}
                disabled={!isConnected && !simulator.isRunning}
              >
                {simulator.isRunning ? (
                  <>
                    <span className="pulse-dot" />
                    Stop Simulation
                  </>
                ) : (
                  'Start Simulation'
                )}
              </button>

              <button onClick={handleReset} disabled={!isConnected}>
                Reset
              </button>
              <button onClick={handleClear}>
                Clear
              </button>
            </div>
          </div>

          {error && (
            <div className="error">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 8v4M12 16h.01" />
              </svg>
              {error}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

export default App
