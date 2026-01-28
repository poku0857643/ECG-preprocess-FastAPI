# Pydantic models for request/response
from pydantic import BaseModel
from typing import List, Optional, Dict, Any


class ECGProcessRequest(BaseModel):
    signal: List[float]
    fs: int = 500
    threshold_method: str = "fixed"  # "fixed" or "adaptive"


class ECGProcessResponse(BaseModel):
    peaks: List[int]
    peak_count: int
    rr_intervals: List[float]  # time between peaks (ms)
    heart_rate_bpm: Optional[float]  # average heart rate
    filtered_signal: List[float]
    integrated_signal: List[float]


class RealtimeChunk(BaseModel):
    chunk: List[float]
    fs: int = 500


class BeatClassification(BaseModel):
    """Beat classification result for a single beat."""
    index: int                          # Sample index in signal
    type: str                           # Beat type: N, VEB, PAC, PVC, LBBB, RBBB, SVPB, R_ON_T, ?
    confidence: float                   # Classification confidence (0-1)
    rr_ms: Optional[float] = None       # RR interval to previous beat (ms)
    rr_ratio: Optional[float] = None    # Ratio to average RR
    qrs_width_ms: Optional[float] = None  # Estimated QRS duration (ms)
    amplitude: float = 0.0              # Peak amplitude
    is_premature: bool = False          # Whether beat is early


class RealtimeResponse(BaseModel):
    """Real-time ECG processing response with beat classifications."""
    peaks: List[int]
    beat_classifications: List[BeatClassification] = []  # Classified beats
    beat_counts: Dict[str, int] = {}    # Count by beat type: {"N": 5, "VEB": 1, ...}
    heart_rate_bpm: Optional[float]
    rr_intervals_ms: List[float] = []
    hrv_sdnn: Optional[float] = None
    hrv_rmssd: Optional[float] = None
    signal_quality: float = 0.0
    timestamp: str = ""