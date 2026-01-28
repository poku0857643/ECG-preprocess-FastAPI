export function LoadingSpinner({ size = 40, color = '#00ff88' }) {
  return (
    <div className="loading-spinner" style={{ width: size, height: size }}>
      <svg viewBox="0 0 50 50" style={{ width: '100%', height: '100%' }}>
        <circle
          cx="25"
          cy="25"
          r="20"
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray="80, 200"
          strokeDashoffset="0"
        >
          <animateTransform
            attributeName="transform"
            type="rotate"
            from="0 25 25"
            to="360 25 25"
            dur="1s"
            repeatCount="indefinite"
          />
        </circle>
      </svg>
    </div>
  )
}