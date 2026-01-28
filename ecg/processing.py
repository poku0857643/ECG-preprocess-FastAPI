# ECG signal processing functions
from scipy.signal import butter, lfilter
import numpy as np


# bandpass_filter
def bandpassFilter(signal, lowcut=0.5, highcut=24.0, fs=500, order=2):
    """
        Apply bandpass filter to ECG signal.
        Cutoff frequencies are physiologically based (don't change with fs).
        Automatically adjusts highcut if it exceeds Nyquist frequency.
        """
    nyquist = 0.5 * fs
    # Ensure highcut doesn't exceed Nyquist
    highcut = min(highcut, nyquist * 0.9)

    low = lowcut / nyquist
    high = highcut / nyquist
    b, a = butter(order, [low, high], btype='band')
    filtered_signal = lfilter(b, a, signal)
    return filtered_signal

# deriative_filter
def derivativeFilter(signal, fs=500):
    """
        Apply derivative filter (Pan-Tompkins style).
        Using the same kernel as motion ECG process that works well.
        """
    # Fixed kernel scaling (same as motion ECG - works reliably)
    kernel = np.array([-1, -2, 0, 1, 2]) * (1 / 8)
    return np.convolve(signal, kernel, mode='same')


# moving_window_integration
def movingWindowIntegration(signal, fs=500, window_ms=30, normalize=True):
    """
        Apply moving window integration.
        Using 30ms window like motion ECG (shorter = better peak separation).
        """
    window_size = max(int((window_ms / 1000) * fs), 3)  # At least 3 samples
    window = np.ones(window_size) / window_size
    integrated = np.convolve(signal, window, mode='same')

    if normalize and np.max(integrated) > 0:
        integrated = integrated / np.max(integrated)

    return integrated

# identigy_rpeaks
def identifyRpeaks(signal, fs=500, refractory_ms=200):
    """
        Identify R-peaks using adaptive thresholding.
        Same approach as motion ECG.
        """
    threshold = (np.mean(signal) + np.max(signal)) / 2
    min_distance = max(int(fs * refractory_ms / 1000), 1)

    peaks = []
    for i in range(1, len(signal) - 1):
        if (signal[i] > signal[i - 1] and
                signal[i] > signal[i + 1] and
                signal[i] > threshold and
                (not peaks or i - peaks[-1] >= min_distance)):
            peaks.append(i)

    return np.array(peaks)

# process_ecg
def processECG(signal, fs=500):
    """
        Full ECG processing pipeline.
        Matches the motion ECG approach that works well.
        """
    # Handle empty signal
    if len(signal) == 0:
        return {
            'filtered': np.array([]),
            'derivative': np.array([]),
            'squared': np.array([]),
            'integrated': np.array([]),
            'peaks_custom': np.array([])
        }

    # Use first channel if multi-channel
    if len(signal.shape) > 1:
        signal = signal[:, 0]

    # Flatten
    flattened = signal.flatten()

    # Bandpass filter
    filtered = bandpassFilter(flattened, fs=fs)

    # Derivative
    derivative = derivativeFilter(filtered, fs=fs)

    # Squaring
    squared = derivative ** 2

    # Moving window integration (30ms, normalized)
    integrated = movingWindowIntegration(squared, fs=fs, window_ms=30, normalize=True)

    # Find R-peaks
    peaks_custom = identifyRpeaks(integrated, fs=fs)

    return {
        'filtered': filtered,
        'derivative': derivative,
        'squared': squared,
        'integrated': integrated,
        'peaks_custom': peaks_custom
    }

#class customECGProcess:


