from flask import Flask, Response, request, jsonify
from flask_cors import CORS
import cv2
from ultralytics import YOLO
import torch
import time

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "http://localhost:3000"}})

# Check if CUDA (NVIDIA GPU acceleration) is available, otherwise use CPU safely
device = 'cuda' if torch.cuda.is_available() else 'cpu'
print(f"🚀 Initializing Hardware Accelerator: Using {device.upper()}")

# Using YOLOv8 Nano - ultra-lightweight model to prevent crashes and run perfectly
model = YOLO("yolov8n.pt").to(device)

camera = None
is_running = False
current_count = 0
current_source = 'webcam'
frame_skip_counter = 0

def generate_frames():
    global camera, is_running, current_count, current_source, frame_skip_counter
    while is_running and camera is not None:
        success, frame = camera.read()
        if not success:
            if current_source == 'video':
                camera.set(cv2.CAP_PROP_POS_FRAMES, 0) # Loop test video
                continue
            time.sleep(0.01)
            continue
        
        frame_skip_counter += 1
        
        # Performance Trick: Run AI tracking on every 3rd frame to guarantee 0% lag
        if frame_skip_counter % 3 == 0:
            # Run inference directly on your selected hardware device
            results = model(frame, classes=[0], device=device, verbose=False)
            current_count = len(results[0].boxes)
            frame = results[0].plot()
        else:
            # For skipped frames, just show the normal video stream instantly
            pass
        
        ret, buffer = cv2.imencode('.jpg', frame)
        if not ret:
            continue
            
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + buffer.tobytes() + b'\r\n')
        time.sleep(0.02) # Keeps streaming sync steady

@app.route('/video_feed')
def video_feed():
    return Response(generate_frames(), mimetype='multipart/x-mixed-replace; boundary=frame')

@app.route('/api/count', methods=['GET'])
def get_live_count():
    global current_count, is_running
    return jsonify({"occupancy": current_count if is_running else 0})

@app.route('/api/start', methods=['POST'])
def start_engine():
    global camera, is_running, current_source
    if not is_running:
        data = request.json or {}
        current_source = data.get('source', 'webcam')
        
        source_target = 0 if current_source == 'webcam' else data.get('filename', 'test.mp4')
        camera = cv2.VideoCapture(source_target)
        is_running = True
    return jsonify({"status": "started"})

@app.route('/api/stop', methods=['POST'])
def stop_engine():
    global camera, is_running, current_count
    is_running = False
    current_count = 0
    if camera:
        camera.release()
        camera = None
    return jsonify({"status": "stopped"})

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, threaded=True)