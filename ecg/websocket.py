# WebSocket handler for real-time ECG processing
import numpy as np
from typing import List, Optional, Dict, Any
from dataclasses import dataclass, field
from datetime import datetime

from .processing import bandpassFilter, derivativeFilter, movingWindowIntegration, identifyRpeaks
from .beat_classifier import BeatClassifier, ClassifiedBeat


@dataclass
class ECGMetrics:
    """Real-time ECG metrics with beat classification."""
    peaks: List[int] = field(default_factory=list)
    beat_classifications: List[Dict[str, Any]] = field(default_factory=list)  # Classified beats
    beat_counts: Dict[str, int] = field(default_factory=dict)  # Count by beat type
    heart_rate_bpm: Optional[float] = None
    rr_intervals_ms: List[float] = field(default_factory=list)
    hrv_sdnn: Optional[float] = None  # Standard deviation of RR intervals
    hrv_rmssd: Optional[float] = None  # Root mean square of successive differences
    signal_quality: float = 0.0  # 0-100%
    timestamp: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return {
            "peaks": self.peaks,
            "beat_classifications": self.beat_classifications,
            "beat_counts": self.beat_counts,
            "heart_rate_bpm": round(self.heart_rate_bpm, 1) if self.heart_rate_bpm else None,
            "rr_intervals_ms": [round(rr, 1) for rr in self.rr_intervals_ms],
            "hrv_sdnn": round(self.hrv_sdnn, 2) if self.hrv_sdnn else None,
            "hrv_rmssd": round(self.hrv_rmssd, 2) if self.hrv_rmssd else None,
            "signal_quality": round(self.signal_quality, 1),
            "timestamp": self.timestamp
        }


class RealtimeECGProcessor:
    """
    Real-time ECG processor that maintains state across streaming chunks.

    Features:
    - Continuous signal buffering with overlap
    - Real-time R-peak detection
    - Heart rate calculation
    - HRV metrics (SDNN, RMSSD)
    - Signal quality estimation
    """

    def __init__(self, fs: int = 500, buffer_seconds: float = 5.0):
        """
        Initialize the real-time processor.

        Args:
            fs: Sampling frequency in Hz
            buffer_seconds: How many seconds of data to buffer
        """
        self.fs = fs
        self.buffer_size = int(fs * buffer_seconds)
        self.min_samples = int(fs * 1.0)  # Minimum 1 second before processing

        # Signal buffer
        self.signal_buffer: List[float] = []

        # Peak history for HRV calculation
        self.peak_times_ms: List[float] = []  # Absolute peak times in ms
        self.total_samples_processed: int = 0

        # RR interval history (last 60 seconds for HRV)
        self.rr_history: List[float] = []
        self.max_rr_history = 100  # Keep last 100 RR intervals

        # Beat classifier for rhythm analysis
        self.beat_classifier = BeatClassifier(fs=fs)

    def reset(self):
        """Reset the processor state."""
        self.signal_buffer = []
        self.peak_times_ms = []
        self.total_samples_processed = 0
        self.rr_history = []
        self.beat_classifier.reset()

    def add_chunk(self, chunk: List[float], fs: Optional[int] = None) -> Optional[ECGMetrics]:
        """
        Add a new chunk of ECG data and process if enough samples.

        Args:
            chunk: List of ECG signal values
            fs: Optional sampling frequency (updates internal fs if provided)

        Returns:
            ECGMetrics if processing occurred, None if still buffering
        """
        if fs and fs != self.fs:
            self.fs = fs
            self.buffer_size = int(fs * 5.0)
            self.min_samples = int(fs * 1.0)
            self.beat_classifier.update_fs(fs)

        # Add chunk to buffer
        self.signal_buffer.extend(chunk)

        # Check if we have enough samples
        if len(self.signal_buffer) < self.min_samples:
            return None

        # Process the buffer
        metrics = self._process_buffer()

        # Trim buffer (keep overlap for continuity)
        overlap_samples = int(self.fs * 0.5)  # 500ms overlap
        if len(self.signal_buffer) > self.buffer_size:
            samples_to_remove = len(self.signal_buffer) - overlap_samples
            self.total_samples_processed += samples_to_remove
            self.signal_buffer = self.signal_buffer[-overlap_samples:]

        return metrics

    def _process_buffer(self) -> ECGMetrics:
        """Process the current buffer and return metrics."""
        signal = np.array(self.signal_buffer)

        # Apply processing pipeline
        filtered = bandpassFilter(signal, fs=self.fs)
        derivative = derivativeFilter(filtered, fs=self.fs)
        squared = derivative ** 2
        integrated = movingWindowIntegration(squared, fs=self.fs, window_ms=30, normalize=True)

        # Detect peaks
        peaks = identifyRpeaks(integrated, fs=self.fs)

        # Convert peak indices to absolute time (ms)
        buffer_start_time = (self.total_samples_processed / self.fs) * 1000
        absolute_peak_times = [buffer_start_time + (p / self.fs) * 1000 for p in peaks]

        # Calculate RR intervals from new peaks
        rr_intervals = self._calculate_rr_intervals(absolute_peak_times)

        # Update RR history
        self.rr_history.extend(rr_intervals)
        if len(self.rr_history) > self.max_rr_history:
            self.rr_history = self.rr_history[-self.max_rr_history:]

        # Calculate heart rate
        heart_rate = self._calculate_heart_rate(rr_intervals)

        # Calculate HRV metrics
        hrv_sdnn, hrv_rmssd = self._calculate_hrv()

        # Estimate signal quality
        signal_quality = self._estimate_signal_quality(signal, peaks)

        # Classify beats using the original filtered signal for better morphology
        classifications = self.beat_classifier.classify_beats(
            signal=filtered,
            peak_indices=peaks,
            rr_intervals_ms=rr_intervals
        )

        # Convert classifications to dict format for JSON
        beat_classifications = [beat.to_dict() for beat in classifications]
        beat_counts = self.beat_classifier.get_beat_counts(classifications)

        # Update peak history
        self.peak_times_ms = absolute_peak_times[-20:]  # Keep last 20 peaks

        return ECGMetrics(
            peaks=peaks.tolist(),
            beat_classifications=beat_classifications,
            beat_counts=beat_counts,
            heart_rate_bpm=heart_rate,
            rr_intervals_ms=rr_intervals,
            hrv_sdnn=hrv_sdnn,
            hrv_rmssd=hrv_rmssd,
            signal_quality=signal_quality,
            timestamp=datetime.now().isoformat()
        )

    def _calculate_rr_intervals(self, peak_times_ms: List[float]) -> List[float]:
        """Calculate RR intervals from peak times."""
        if len(peak_times_ms) < 2:
            return []

        rr_intervals = []
        for i in range(1, len(peak_times_ms)):
            rr = peak_times_ms[i] - peak_times_ms[i - 1]
            # Filter physiologically plausible RR intervals (300ms - 2000ms = 30-200 bpm)
            if 300 <= rr <= 2000:
                rr_intervals.append(rr)

        return rr_intervals

    def _calculate_heart_rate(self, rr_intervals: List[float]) -> Optional[float]:
        """Calculate heart rate from RR intervals."""
        if not rr_intervals:
            # Try using history
            if self.rr_history:
                recent_rr = self.rr_history[-10:]  # Last 10 RR intervals
                avg_rr = np.mean(recent_rr)
                return 60000 / avg_rr
            return None

        avg_rr = np.mean(rr_intervals)
        return 60000 / avg_rr  # Convert ms to bpm

    def _calculate_hrv(self) -> tuple[Optional[float], Optional[float]]:
        """
        Calculate HRV metrics from RR history.

        Returns:
            (SDNN, RMSSD) tuple
        """
        if len(self.rr_history) < 5:
            return None, None

        rr_array = np.array(self.rr_history)

        # SDNN: Standard deviation of NN intervals
        sdnn = np.std(rr_array)

        # RMSSD: Root mean square of successive differences
        successive_diffs = np.diff(rr_array)
        rmssd = np.sqrt(np.mean(successive_diffs ** 2))

        return sdnn, rmssd

    def _estimate_signal_quality(self, signal: np.ndarray, peaks: np.ndarray) -> float:
        """
        Estimate signal quality (0-100%).

        Based on:
        - Peak regularity
        - Signal-to-noise ratio
        - Expected heart rate range
        """
        quality_score = 100.0

        # Check if we have peaks
        if len(peaks) < 2:
            return 20.0  # Low quality if no peaks detected

        # Check peak regularity (coefficient of variation of RR intervals)
        rr_intervals = np.diff(peaks) / self.fs * 1000
        if len(rr_intervals) > 1:
            cv = np.std(rr_intervals) / np.mean(rr_intervals)
            # CV > 0.2 suggests irregular rhythm or noise
            if cv > 0.3:
                quality_score -= 30
            elif cv > 0.2:
                quality_score -= 15

        # Check if heart rate is in normal range (40-180 bpm)
        avg_rr = np.mean(rr_intervals) if len(rr_intervals) > 0 else 0
        if avg_rr > 0:
            hr = 60000 / avg_rr
            if hr < 40 or hr > 180:
                quality_score -= 20

        # Check signal variance (too flat or too noisy)
        signal_std = np.std(signal)
        if signal_std < 0.01:  # Too flat
            quality_score -= 30
        elif signal_std > 5:  # Too noisy
            quality_score -= 20

        return max(0, min(100, quality_score))

    def get_status(self) -> Dict[str, Any]:
        """Get current processor status."""
        return {
            "buffer_size": len(self.signal_buffer),
            "min_samples": self.min_samples,
            "total_processed": self.total_samples_processed,
            "rr_history_count": len(self.rr_history),
            "fs": self.fs,
            "ready": len(self.signal_buffer) >= self.min_samples
        }


# Connection manager for multiple WebSocket clients
class ConnectionManager:
    """Manage multiple WebSocket connections."""

    def __init__(self):
        self.active_connections: Dict[str, Any] = {}
        self.processors: Dict[str, RealtimeECGProcessor] = {}

    async def connect(self, websocket, client_id: str):
        """Accept a new WebSocket connection."""
        await websocket.accept()
        self.active_connections[client_id] = websocket
        self.processors[client_id] = RealtimeECGProcessor()

    def disconnect(self, client_id: str):
        """Remove a WebSocket connection."""
        if client_id in self.active_connections:
            del self.active_connections[client_id]
        if client_id in self.processors:
            del self.processors[client_id]

    def get_processor(self, client_id: str) -> Optional[RealtimeECGProcessor]:
        """Get the processor for a client."""
        return self.processors.get(client_id)

    async def send_metrics(self, client_id: str, metrics: ECGMetrics):
        """Send metrics to a specific client."""
        if client_id in self.active_connections:
            await self.active_connections[client_id].send_json(metrics.to_dict())

    async def broadcast(self, message: Dict[str, Any]):
        """Broadcast message to all connected clients."""
        for connection in self.active_connections.values():
            await connection.send_json(message)


# Global connection manager instance
manager = ConnectionManager()