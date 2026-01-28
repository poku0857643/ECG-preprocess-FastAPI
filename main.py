from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import HTMLResponse
import numpy as np
import uuid

from ecg.schemas import ECGProcessRequest, ECGProcessResponse
from ecg.processing import processECG
from ecg.websocket import RealtimeECGProcessor, manager

app = FastAPI(
    title="ECG Processing API",
    description="API for ECG signal processing and R-peak detection",
    version="1.0.0"
)


@app.get("/")
async def root():
    return {
        "message": "ECG Processing API",
        "endpoints": {
            "POST /process": "Batch ECG processing",
            "WS /ws/realtimeECG": "Real-time ECG streaming",
            "GET /docs": "API documentation"
        }
    }


@app.get("/hello/{name}")
async def say_hello(name: str):
    return {"message": f"Hello {name}"}


# for batch ECG processing
@app.post("/process", response_model=ECGProcessResponse)
async def process_ecg(request: ECGProcessRequest):
    """
    Process ECG signal and detect R-peaks.

    - **signal**: List of ECG signal values
    - **fs**: Sampling frequency (default: 500 Hz)
    - **threshold_method**: 'fixed' or 'adaptive'
    """
    signal = np.array(request.signal)
    fs = request.fs

    # Run full pipeline
    result = processECG(signal, fs=fs)

    peaks = result['peaks_custom'].tolist()
    peak_count = len(peaks)

    # Calculate RR intervals (in ms)
    rr_intervals = []
    if len(peaks) > 1:
        for i in range(1, len(peaks)):
            rr_ms = (peaks[i] - peaks[i-1]) / fs * 1000
            rr_intervals.append(rr_ms)

    # Calculate heart rate (bpm)
    heart_rate_bpm = None
    if rr_intervals:
        avg_rr_ms = np.mean(rr_intervals)
        heart_rate_bpm = 60000 / avg_rr_ms  # 60000ms = 1 minute

    return ECGProcessResponse(
        peaks=peaks,
        peak_count=peak_count,
        rr_intervals=rr_intervals,
        heart_rate_bpm=heart_rate_bpm,
        filtered_signal=result['filtered'].tolist(),
        integrated_signal=result['integrated'].tolist()
    )


# WebSocket endpoint for real-time peak detection
@app.websocket("/ws/realtimeECG")
async def realtime_ecg(websocket: WebSocket):
    """
    WebSocket for real-time ECG processing with metrics.

    Send JSON:
    {
        "chunk": [0.1, 0.2, ...],  # ECG signal values
        "fs": 500                   # Sampling frequency (optional, default 500)
    }

    Receive JSON:
    {
        "peaks": [45, 120],           # R-peak indices in current buffer
        "heart_rate_bpm": 72.5,       # Current heart rate
        "rr_intervals_ms": [800, 820], # RR intervals in ms
        "hrv_sdnn": 45.2,             # HRV: Standard deviation of RR
        "hrv_rmssd": 32.1,            # HRV: Root mean square of successive diffs
        "signal_quality": 85.0,       # Signal quality 0-100%
        "timestamp": "2024-01-01T12:00:00"
    }

    Commands:
    {"command": "reset"}  - Reset the processor state
    {"command": "status"} - Get processor status
    """
    client_id = str(uuid.uuid4())
    await manager.connect(websocket, client_id)

    try:
        while True:
            data = await websocket.receive_json()

            # Handle commands
            if "command" in data:
                command = data["command"]
                processor = manager.get_processor(client_id)

                if command == "reset":
                    if processor:
                        processor.reset()
                    await websocket.send_json({"status": "reset", "message": "Processor reset"})

                elif command == "status":
                    if processor:
                        await websocket.send_json({"status": "ok", **processor.get_status()})
                    else:
                        await websocket.send_json({"status": "error", "message": "No processor"})

                continue

            # Process ECG chunk
            chunk = data.get("chunk", [])
            fs = data.get("fs", 500)

            if not chunk:
                await websocket.send_json({"status": "error", "message": "No chunk data"})
                continue

            processor = manager.get_processor(client_id)
            if not processor:
                await websocket.send_json({"status": "error", "message": "Processor not found"})
                continue

            # Add chunk and get metrics
            metrics = processor.add_chunk(chunk, fs)

            if metrics:
                # Send metrics
                await websocket.send_json(metrics.to_dict())
            else:
                # Still buffering
                status = processor.get_status()
                await websocket.send_json({
                    "status": "buffering",
                    "buffer_size": status["buffer_size"],
                    "min_samples": status["min_samples"],
                    "progress": f"{status['buffer_size']}/{status['min_samples']}"
                })

    except WebSocketDisconnect:
        manager.disconnect(client_id)
        print(f"Client {client_id} disconnected")


# Simple HTML test page for WebSocket
@app.get("/test", response_class=HTMLResponse)
async def test_page():
    """Simple HTML page to test WebSocket connection."""
    return """
    <!DOCTYPE html>
    <html>
    <head>
        <title>ECG WebSocket Test</title>
        <style>
            body { font-family: monospace; padding: 20px; background: #1a1a1a; color: #00ff00; }
            #output { height: 400px; overflow-y: auto; border: 1px solid #00ff00; padding: 10px; margin: 10px 0; }
            button { background: #00ff00; color: black; border: none; padding: 10px 20px; cursor: pointer; margin: 5px; }
            button:hover { background: #00cc00; }
            .metric { display: inline-block; margin: 10px; padding: 10px; border: 1px solid #00ff00; }
            .metric-value { font-size: 24px; font-weight: bold; }
            .metric-label { font-size: 12px; color: #888; }
        </style>
    </head>
    <body>
        <h1>ECG Real-time WebSocket Test</h1>

        <div id="metrics">
            <div class="metric">
                <div class="metric-value" id="hr">--</div>
                <div class="metric-label">Heart Rate (BPM)</div>
            </div>
            <div class="metric">
                <div class="metric-value" id="quality">--</div>
                <div class="metric-label">Signal Quality (%)</div>
            </div>
            <div class="metric">
                <div class="metric-value" id="hrv">--</div>
                <div class="metric-label">HRV SDNN (ms)</div>
            </div>
        </div>

        <div>
            <button onclick="connect()">Connect</button>
            <button onclick="sendTestData()">Send Test ECG</button>
            <button onclick="sendReset()">Reset</button>
            <button onclick="disconnect()">Disconnect</button>
        </div>

        <div id="output"></div>

        <script>
            let ws = null;
            const output = document.getElementById('output');

            function log(msg) {
                output.innerHTML += new Date().toLocaleTimeString() + ': ' + msg + '<br>';
                output.scrollTop = output.scrollHeight;
            }

            function connect() {
                ws = new WebSocket('ws://' + window.location.host + '/ws/realtimeECG');
                ws.onopen = () => log('Connected!');
                ws.onclose = () => log('Disconnected');
                ws.onerror = (e) => log('Error: ' + e);
                ws.onmessage = (e) => {
                    const data = JSON.parse(e.data);
                    log('Received: ' + JSON.stringify(data));

                    if (data.heart_rate_bpm) {
                        document.getElementById('hr').textContent = data.heart_rate_bpm.toFixed(1);
                    }
                    if (data.signal_quality !== undefined) {
                        document.getElementById('quality').textContent = data.signal_quality.toFixed(0);
                    }
                    if (data.hrv_sdnn) {
                        document.getElementById('hrv').textContent = data.hrv_sdnn.toFixed(1);
                    }
                };
            }

            function sendTestData() {
                if (!ws || ws.readyState !== WebSocket.OPEN) {
                    log('Not connected!');
                    return;
                }

                // Generate 2 seconds of synthetic ECG at 500Hz
                const fs = 500;
                const duration = 2;
                const samples = fs * duration;
                const chunk = [];

                for (let i = 0; i < samples; i++) {
                    const t = i / fs;
                    let val = Math.sin(2 * Math.PI * 1 * t) * 0.3;

                    // Add R-peaks every 0.8 seconds (75 bpm)
                    const peakTime = t % 0.8;
                    if (peakTime < 0.02) {
                        val += 2.0 * Math.exp(-Math.pow(peakTime - 0.01, 2) / 0.0001);
                    }

                    chunk.push(val);
                }

                ws.send(JSON.stringify({ chunk: chunk, fs: fs }));
                log('Sent ' + samples + ' samples');
            }

            function sendReset() {
                if (ws && ws.readyState === WebSocket.OPEN) {
                    ws.send(JSON.stringify({ command: 'reset' }));
                }
            }

            function disconnect() {
                if (ws) {
                    ws.close();
                }
            }
        </script>
    </body>
    </html>
    """