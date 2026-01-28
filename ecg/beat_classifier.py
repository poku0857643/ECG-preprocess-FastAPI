# Rule-based beat classification using RR interval analysis
from enum import Enum
from dataclasses import dataclass
from typing import List, Optional, Dict, Any
import numpy as np


class BeatType(Enum):
    """ECG beat classification types based on cardiac abnormalities."""
    NORMAL = "N"
    VEB = "VEB"        # Ventricular Ectopic Beat
    PAC = "PAC"        # Premature Atrial Contraction
    PVC = "PVC"        # Premature Ventricular Contraction
    LBBB = "LBBB"      # Left Bundle Branch Block
    RBBB = "RBBB"      # Right Bundle Branch Block
    SVPB = "SVPB"      # Supraventricular Premature Beat
    R_ON_T = "R_ON_T"  # R-on-T phenomenon (dangerous)
    UNKNOWN = "?"


@dataclass
class ClassifiedBeat:
    """Represents a classified beat with its properties."""
    index: int                          # Sample index in signal
    beat_type: BeatType                 # Classification result
    confidence: float                   # Confidence score (0-1)
    rr_interval_ms: Optional[float]     # RR interval to previous beat
    rr_ratio: Optional[float]           # Ratio to average RR
    qrs_width_ms: Optional[float]       # Estimated QRS duration
    amplitude: float                    # Peak amplitude
    is_premature: bool                  # Whether beat is early

    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return {
            "index": self.index,
            "type": self.beat_type.value,
            "confidence": round(self.confidence, 2),
            "rr_ms": round(self.rr_interval_ms, 1) if self.rr_interval_ms else None,
            "rr_ratio": round(self.rr_ratio, 2) if self.rr_ratio else None,
            "qrs_width_ms": round(self.qrs_width_ms, 1) if self.qrs_width_ms else None,
            "amplitude": round(self.amplitude, 3),
            "is_premature": self.is_premature
        }


class BeatClassifier:
    """
    Rule-based beat classifier using RR interval analysis.

    Classification Rules:
    - PAC: Premature (RR < 0.8 * avg) + normal QRS width (<120ms)
    - VEB/PVC: Premature + wide QRS (>120ms)
    - R-on-T: Very premature beat (RR < 0.5 * avg) occurring on T-wave
    - LBBB/RBBB: Wide QRS with specific morphology patterns
    - SVPB: Supraventricular premature beat (early, narrow QRS)
    - Normal: Regular RR, normal QRS
    """

    # Thresholds for classification
    PREMATURE_THRESHOLD = 0.80      # RR < 80% of avg is premature
    VERY_PREMATURE_THRESHOLD = 0.50 # RR < 50% of avg might be R-on-T
    WIDE_QRS_THRESHOLD_MS = 120     # QRS > 120ms is wide
    NORMAL_QRS_MIN_MS = 60          # Normal QRS 60-100ms
    NORMAL_QRS_MAX_MS = 100

    def __init__(self, fs: int = 500):
        """
        Initialize the beat classifier.

        Args:
            fs: Sampling frequency in Hz
        """
        self.fs = fs
        self.rr_history: List[float] = []
        self.max_history = 20  # Keep last 20 RR intervals for averaging
        self.avg_rr: Optional[float] = None

    def reset(self):
        """Reset classifier state."""
        self.rr_history = []
        self.avg_rr = None

    def update_fs(self, fs: int):
        """Update sampling frequency."""
        self.fs = fs

    def estimate_qrs_width(self, signal: np.ndarray, peak_idx: int) -> float:
        """
        Estimate QRS width around a peak.

        Uses the width at half-maximum amplitude approach.

        Args:
            signal: ECG signal array
            peak_idx: Index of the R-peak

        Returns:
            Estimated QRS width in milliseconds
        """
        if len(signal) == 0 or peak_idx < 0 or peak_idx >= len(signal):
            return 80.0  # Default normal QRS width

        # Search window: 100ms before and after peak
        window_samples = int(0.1 * self.fs)
        start = max(0, peak_idx - window_samples)
        end = min(len(signal), peak_idx + window_samples)

        if start >= end:
            return 80.0

        segment = signal[start:end]
        local_peak_idx = peak_idx - start

        # Find half-maximum points
        peak_val = signal[peak_idx]
        baseline = np.median(segment)
        half_height = baseline + (peak_val - baseline) / 2

        # Search left for crossing
        left_cross = local_peak_idx
        for i in range(local_peak_idx, 0, -1):
            if segment[i] < half_height:
                left_cross = i
                break

        # Search right for crossing
        right_cross = local_peak_idx
        for i in range(local_peak_idx, len(segment) - 1):
            if segment[i] < half_height:
                right_cross = i
                break

        width_samples = right_cross - left_cross
        width_ms = (width_samples / self.fs) * 1000

        # Clamp to reasonable range (40-200ms)
        return max(40.0, min(200.0, width_ms))

    def classify_beats(
        self,
        signal: np.ndarray,
        peak_indices: np.ndarray,
        rr_intervals_ms: List[float]
    ) -> List[ClassifiedBeat]:
        """
        Classify all detected beats in a signal segment.

        Args:
            signal: ECG signal array
            peak_indices: Array of R-peak indices
            rr_intervals_ms: List of RR intervals in milliseconds

        Returns:
            List of ClassifiedBeat objects
        """
        if len(peak_indices) == 0:
            return []

        classifications = []

        # Update RR history and calculate average
        if rr_intervals_ms:
            self.rr_history.extend(rr_intervals_ms)
            if len(self.rr_history) > self.max_history:
                self.rr_history = self.rr_history[-self.max_history:]
            self.avg_rr = np.median(self.rr_history) if self.rr_history else None

        for i, peak_idx in enumerate(peak_indices):
            # Get RR interval for this beat (to previous beat)
            rr_interval = rr_intervals_ms[i - 1] if i > 0 and i <= len(rr_intervals_ms) else None

            # Calculate RR ratio
            rr_ratio = None
            if rr_interval and self.avg_rr and self.avg_rr > 0:
                rr_ratio = rr_interval / self.avg_rr

            # Estimate QRS width
            qrs_width = self.estimate_qrs_width(signal, peak_idx)

            # Get amplitude
            amplitude = float(signal[peak_idx]) if peak_idx < len(signal) else 0.0

            # Determine if premature
            is_premature = rr_ratio is not None and rr_ratio < self.PREMATURE_THRESHOLD

            # Classify the beat
            beat_type, confidence = self._classify_single_beat(
                rr_ratio=rr_ratio,
                qrs_width_ms=qrs_width,
                is_premature=is_premature
            )

            classifications.append(ClassifiedBeat(
                index=int(peak_idx),
                beat_type=beat_type,
                confidence=confidence,
                rr_interval_ms=rr_interval,
                rr_ratio=rr_ratio,
                qrs_width_ms=qrs_width,
                amplitude=amplitude,
                is_premature=is_premature
            ))

        return classifications

    def _classify_single_beat(
        self,
        rr_ratio: Optional[float],
        qrs_width_ms: float,
        is_premature: bool
    ) -> tuple[BeatType, float]:
        """
        Classify a single beat based on its properties.

        Args:
            rr_ratio: Ratio of RR interval to average
            qrs_width_ms: QRS complex width in milliseconds
            is_premature: Whether the beat is premature

        Returns:
            Tuple of (BeatType, confidence)
        """
        # Insufficient data for classification
        if rr_ratio is None:
            if qrs_width_ms > self.WIDE_QRS_THRESHOLD_MS:
                return BeatType.UNKNOWN, 0.3
            return BeatType.NORMAL, 0.5

        is_wide_qrs = qrs_width_ms > self.WIDE_QRS_THRESHOLD_MS
        is_very_premature = rr_ratio < self.VERY_PREMATURE_THRESHOLD

        # R-on-T: Very premature ventricular beat (dangerous)
        if is_very_premature and is_wide_qrs:
            confidence = min(0.95, 0.7 + (0.5 - rr_ratio) * 0.5)
            return BeatType.R_ON_T, confidence

        # VEB/PVC: Premature with wide QRS
        if is_premature and is_wide_qrs:
            confidence = min(0.9, 0.6 + (0.8 - rr_ratio) * 0.3)
            # Use PVC if very premature, VEB otherwise
            if rr_ratio < 0.7:
                return BeatType.PVC, confidence
            return BeatType.VEB, confidence

        # PAC/SVPB: Premature with narrow QRS
        if is_premature and not is_wide_qrs:
            confidence = min(0.85, 0.5 + (0.8 - rr_ratio) * 0.35)
            # PAC if moderately premature, SVPB if slightly premature
            if rr_ratio < 0.7:
                return BeatType.PAC, confidence
            return BeatType.SVPB, confidence

        # Wide QRS but not premature - conduction disorder
        if is_wide_qrs and not is_premature:
            confidence = 0.6
            # Simplified: alternate between LBBB/RBBB based on width
            # In real implementation, would use morphology analysis
            if qrs_width_ms > 140:
                return BeatType.LBBB, confidence
            return BeatType.RBBB, confidence

        # Normal beat: regular rhythm, normal QRS
        if self.NORMAL_QRS_MIN_MS <= qrs_width_ms <= self.NORMAL_QRS_MAX_MS:
            confidence = 0.9
        elif qrs_width_ms < self.WIDE_QRS_THRESHOLD_MS:
            confidence = 0.8
        else:
            confidence = 0.6

        return BeatType.NORMAL, confidence

    def get_beat_counts(self, classifications: List[ClassifiedBeat]) -> Dict[str, int]:
        """
        Count beats by type.

        Args:
            classifications: List of classified beats

        Returns:
            Dictionary of beat type to count
        """
        counts: Dict[str, int] = {}
        for beat in classifications:
            type_str = beat.beat_type.value
            counts[type_str] = counts.get(type_str, 0) + 1
        return counts

    def get_abnormal_count(self, classifications: List[ClassifiedBeat]) -> int:
        """
        Count abnormal beats.

        Args:
            classifications: List of classified beats

        Returns:
            Number of abnormal (non-normal) beats
        """
        return sum(1 for beat in classifications if beat.beat_type != BeatType.NORMAL)

    def get_summary(self, classifications: List[ClassifiedBeat]) -> Dict[str, Any]:
        """
        Generate a summary of beat classifications.

        Args:
            classifications: List of classified beats

        Returns:
            Summary dictionary with counts and statistics
        """
        if not classifications:
            return {
                "total_beats": 0,
                "normal_beats": 0,
                "abnormal_beats": 0,
                "beat_counts": {},
                "abnormal_percentage": 0.0
            }

        counts = self.get_beat_counts(classifications)
        normal_count = counts.get("N", 0)
        abnormal_count = len(classifications) - normal_count

        return {
            "total_beats": len(classifications),
            "normal_beats": normal_count,
            "abnormal_beats": abnormal_count,
            "beat_counts": counts,
            "abnormal_percentage": round((abnormal_count / len(classifications)) * 100, 1)
        }
