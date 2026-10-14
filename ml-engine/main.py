import os
import shutil
import json
import asyncio
import time
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, WebSocket, WebSocketDisconnect, UploadFile, File, Form, HTTPException
from fastapi.responses import StreamingResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import List
import random
from datetime import datetime, timedelta

try:
    from .database import engine, Base, get_db, SessionLocal
    from .models import Camera, Seat, Employee, OccupancyRecord, Recommendation
    from .schemas import CameraSchema, EmployeeSchema, EmployeeCreate, WorkspaceMetrics, RecommendationSchema
    from .occupancy_engine import active_cameras, start_camera_processor, stop_camera_processor
except ImportError:
    from database import engine, Base, get_db, SessionLocal
    from models import Camera, Seat, Employee, OccupancyRecord, Recommendation
    from schemas import CameraSchema, EmployeeSchema, EmployeeCreate, WorkspaceMetrics, RecommendationSchema
    from occupancy_engine import active_cameras, start_camera_processor, stop_camera_processor

@asynccontextmanager
async def lifespan(app: FastAPI):
    # 1. Create tables
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    # Hotfix database migration to add duration_seconds if it's missing in SQLite
    try:
        from sqlalchemy import text
        db.execute(text("ALTER TABLE occupancy_records ADD COLUMN duration_seconds INTEGER DEFAULT 0"))
        db.commit()
        print("Database schema migration successful: added duration_seconds column.")
    except Exception as e:
        db.rollback()
        # Column already exists or table not ready, fail silently or log
        pass

    # Deactivate all cameras on start for privacy and user control
    try:
        db.query(Camera).update({Camera.is_active: False})
        db.commit()
        print("All cameras deactivated on startup.")
    except Exception as e:
        print(f"Error resetting camera active states: {e}")

    # 2. Seed Cameras if empty
    if db.query(Camera).count() == 0:
        webcam = Camera(name="CCTV Feed 1 (Webcam)", source="0", is_active=False)
        video = Camera(name="CCTV Feed 2 (Workspace A)", source="./ml-engine/Test.mp4", is_active=False)
        db.add(webcam)
        db.add(video)
        db.commit()
        db.refresh(webcam)
        db.refresh(video)
        print("Cameras seeded.")

    # 3. Seed Employees from JSON if empty
    if db.query(Employee).count() == 0:
        json_path = "./data/employees.json"
        if os.path.exists(json_path):
            try:
                with open(json_path, "r", encoding="utf-8") as f:
                    emps_data = json.load(f)
                    for e in emps_data:
                        # Add transition probability randomly for demonstration
                        wfh_prob = round(random.uniform(0.1, 0.95), 2)
                        # Map to stable seat IDs
                        emp = Employee(
                            id=e.get("id"),
                            name=e.get("name"),
                            dept=e.get("dept"),
                            seat_id=e.get("seat"),
                            mode=e.get("mode", "Office"),
                            attendance=e.get("attendance", "100%"),
                            wfh_probability=wfh_prob
                        )
                        db.add(emp)
                    db.commit()
                print("Employees seeded from JSON.")
            except Exception as e:
                print(f"Error seeding employees: {e}")

    # 4. Seed Recommendations if empty
    if db.query(Recommendation).count() == 0:
        recs = [
            Recommendation(
                category="Cost",
                title="Consolidate Engineering Zone",
                description="Engineering Zone utilization dropped by 35%. Workspace optimization could consolidate seating and reduce overhead costs by 18%.",
                savings=45000.0,
                confidence=0.88
            ),
            Recommendation(
                category="Cost",
                title="Decommission Vacant Seat Node A12",
                description="Seat Node Seat-4 has been vacant for 42 consecutive days. Consider releasing this desk node for permanent rent savings.",
                savings=9000.0,
                confidence=0.95
            ),
            Recommendation(
                category="WFH",
                title="Transition Employee WFH Plan",
                description="Tracked recurring vacancy patterns. 3 employees in Sales rarely use office seating. Recommend transitioning to WFH and saving spaces.",
                savings=27000.0,
                confidence=0.82
            )
        ]
        for r in recs:
            db.add(r)
        db.commit()
        print("Recommendations seeded.")

    # 5. Start default camera streams automatically on startup
    cameras = db.query(Camera).filter(Camera.is_active == True).all()
    for cam in cameras:
        # Check if source video path is valid locally
        source = cam.source
        if source.endswith(".mp4") and not os.path.exists(source):
            base_name = os.path.basename(source)
            if os.path.exists(base_name):
                source = base_name
            elif os.path.exists(os.path.join("ml-engine", base_name)):
                source = os.path.join("ml-engine", base_name)
            else:
                print(f"âš ï¸ Video file '{source}' not found. Camera '{cam.name}' will fall back to Synthetic Mock Mode.")
        try:
            start_camera_processor(cam.id, source, cam.name)
        except Exception as e:
            print(f"Failed to start camera {cam.name}: {e}")

    db.close()
    yield

    # Stop all active camera threads
    for cam_id in list(active_cameras.keys()):
        try:
            stop_camera_processor(cam_id)
        except Exception as e:
            print(f"Error stopping camera processor {cam_id}: {e}")
    print("All camera streams shut down.")

app = FastAPI(title="DeskVision AI Enterprise API", version="1.0.0", lifespan=lifespan)

# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For dev environment, open to all origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- CCTV MULTIPART STREAM ENDPOINT ---
@app.get("/api/cctv/{camera_id}/stream")
def get_video_stream(camera_id: int):
    """Multipart video feed endpoint for streaming processed OpenCV frames."""
    if camera_id not in active_cameras:
        raise HTTPException(status_code=404, detail="Camera stream processor not running or active.")

    processor = active_cameras[camera_id]

    def frame_generator():
        while processor.running:
            jpeg_bytes = processor.get_current_jpeg()
            if jpeg_bytes:
                yield (b'--frame\r\n'
                       b'Content-Type: image/jpeg\r\n\r\n' + jpeg_bytes + b'\r\n')
            time.sleep(0.04)  # Stream around 25 FPS

    return StreamingResponse(frame_generator(), media_type="multipart/x-mixed-replace; boundary=frame")


# --- WEBSOCKET REAL-TIME BROADCASTER ---
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)

    async def broadcast(self, message: str):
        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except Exception:
                pass

manager = ConnectionManager()

@app.websocket("/api/ws/occupancy")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Aggregate metrics across all active cameras
            data = {}
            for cam_id, processor in active_cameras.items():
                with processor.lock:
                    data[cam_id] = {
                        "camera_id": cam_id,
                        "name": processor.name,
                        "total_seats": processor.latest_metrics["total_seats"],
                        "occupied_seats": processor.latest_metrics["occupied_seats"],
                        "vacant_seats": processor.latest_metrics["vacant_seats"],
                        "utilization": processor.latest_metrics["utilization"],
                        "people_count": processor.latest_metrics["people_count"],
                        "seats": [
                            {"seat_id": s["seat_id"], "status": s["status"], "box": s["box"]}
                            for s in processor.latest_metrics["seats_data"]
                        ]
                    }

            await websocket.send_text(json.dumps(data))
            await asyncio.sleep(1.0)  # Broadcast every 1 second
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        print(f"WebSocket Error: {e}")
        manager.disconnect(websocket)


# --- REST API ROUTES ---

# --- Cameras ---
@app.get("/api/cameras", response_model=List[CameraSchema])
def get_cameras(db: Session = Depends(get_db)):
    return db.query(Camera).all()

@app.post("/api/cameras/start/{camera_id}")
def start_camera(camera_id: int, model_type: str = "nano", db: Session = Depends(get_db)):
    cam = db.query(Camera).filter(Camera.id == camera_id).first()
    if not cam:
        raise HTTPException(status_code=404, detail="Camera not found")

    # Resolve source path
    source = cam.source
    if source.endswith(".mp4") and not os.path.exists(source):
        if os.path.exists("ml-engine/Test.mp4"):
            source = "ml-engine/Test.mp4"

    start_camera_processor(cam.id, source, cam.name, model_type=model_type)
    cam.is_active = True
    db.commit()
    return {"status": "started", "camera": cam.name}

@app.post("/api/cameras/stop/{camera_id}")
def stop_camera(camera_id: int, db: Session = Depends(get_db)):
    cam = db.query(Camera).filter(Camera.id == camera_id).first()
    if not cam:
        raise HTTPException(status_code=404, detail="Camera not found")

    stop_camera_processor(camera_id)
    cam.is_active = False
    db.commit()
    return {"status": "stopped", "camera": cam.name}

@app.post("/api/cameras/diagnostic/{camera_id}")
def run_camera_diagnostic(camera_id: int, db: Session = Depends(get_db)):
    """Runs diagnostics on the AI model and resets the cached seat layout to trigger re-detection."""
    import torch
    # Check if camera exists
    cam = db.query(Camera).filter(Camera.id == camera_id).first()
    if not cam:
        raise HTTPException(status_code=404, detail="Camera not found")

    # Get hardware info
    cuda_available = torch.cuda.is_available()
    device_name = torch.cuda.get_device_name(0) if cuda_available else "CPU"

    # Clear cached seats in the database to trigger a new spatial layout scan
    try:
        from models import Seat
        deleted_count = db.query(Seat).filter(Seat.camera_id == camera_id).delete()
        db.commit()
    except Exception as e:
        db.rollback()
        deleted_count = 0
        print(f"Error clearing seats for diagnostics: {e}")

    # If the camera processor is running, clear its memory so it re-detects on the next frame
    processor_reset = False
    model_type = "unknown"
    if camera_id in active_cameras:
        processor = active_cameras[camera_id]
        with processor.lock:
            processor.fixed_seats = None
            processor.startup_calibrated = False
            processor.startup_frames_count = 0
            processor.startup_clusters = []
            processor.seat_disappearance_timers = {}
            processor.candidate_runtime_seats = []
            processor.seat_state_machines = {}
            if hasattr(processor, 'seat_detection_attempts'):
                processor.seat_detection_attempts = 0
            if hasattr(processor, 'occupied_start_times'):
                processor.occupied_start_times = {}
            processor.latest_metrics["seats_data"] = []
            processor.latest_metrics["total_seats"] = 0
            processor.latest_metrics["occupied_seats"] = 0
            processor.latest_metrics["vacant_seats"] = 0
            processor.latest_metrics["utilization"] = 0.0
            if "calibration_status" in processor.latest_metrics:
                del processor.latest_metrics["calibration_status"]
        model_type = processor.model_type
        processor_reset = True

    return {
        "status": "success",
        "device": device_name,
        "cuda_available": cuda_available,
        "pytorch_version": torch.__version__,
        "model_type": model_type,
        "deleted_seats_count": deleted_count,
        "processor_reset": processor_reset,
        "message": "AI Diagnostics completed. Cached layout cleared. Re-calibrating camera space..."
    }

@app.post("/api/cameras/upload")
async def upload_cctv_file(file: UploadFile = File(...), name: str = Form(...), model_type: str = Form("nano"), db: Session = Depends(get_db)):
    """Uploads an MP4 CCTV footage file, registers it, and initializes processing."""
    if not file.filename.endswith(".mp4"):
        raise HTTPException(status_code=400, detail="Only MP4 video files are supported.")

    upload_dir = "./ml-engine"
    os.makedirs(upload_dir, exist_ok=True)

    file_path = os.path.join(upload_dir, file.filename)
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # Save camera to database
    new_cam = Camera(name=name, source=file_path, is_active=True)
    db.add(new_cam)
    db.commit()
    db.refresh(new_cam)

    # Start stream processor
    start_camera_processor(new_cam.id, file_path, name, model_type=model_type)

    return {"status": "uploaded", "camera_id": new_cam.id, "file_path": file_path}


# --- Employees ---
@app.get("/api/employees", response_model=List[EmployeeSchema])
def get_employees(db: Session = Depends(get_db)):
    return db.query(Employee).all()

@app.post("/api/employees", response_model=EmployeeSchema)
def register_employee(emp: EmployeeCreate, db: Session = Depends(get_db)):
    # Check if seat is occupied or employee exists
    db_emp = db.query(Employee).filter(Employee.id == emp.id).first()
    if db_emp:
        raise HTTPException(status_code=400, detail="Employee ID already registered")

    new_emp = Employee(**emp.dict())
    db.add(new_emp)
    db.commit()
    db.refresh(new_emp)

    # Save to JSON database file for consistency
    try:
        json_path = "./data/employees.json"
        emps = db.query(Employee).all()
        emps_json = []
        for e in emps:
            emps_json.append({
                "id": e.id,
                "name": e.name,
                "dept": e.dept,
                "seat": e.seat_id,
                "mode": e.mode,
                "attendance": e.attendance
            })
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(emps_json, f, indent=2)
    except Exception as e:
        print(f"Error syncing employee JSON file: {e}")

    return new_emp


# --- Analytics & Dashboard Metrics ---
@app.get("/api/analytics/metrics", response_model=WorkspaceMetrics)
def get_dashboard_metrics(db: Session = Depends(get_db)):
    # Calculate live totals across all active cameras
    total_seats = 0
    occupied_seats = 0

    for cam_id, processor in active_cameras.items():
        with processor.lock:
            total_seats += processor.latest_metrics["total_seats"]
            occupied_seats += processor.latest_metrics["occupied_seats"]

    # Default fallback values for demonstration if cameras are empty/initializing
    if total_seats == 0:
        total_seats = 248
        occupied_seats = 166

    vacant_seats = total_seats - occupied_seats
    util_percentage = round((occupied_seats / max(total_seats, 1)) * 100, 1)

    # Count remote workers
    wfh_count = db.query(Employee).filter(Employee.mode == "WFH").count()

    # Calculate savings: vacancy count * â‚¹15,000 rent per desk + space optimization savings
    savings_amount = vacant_seats * 15000.0

    return {
        "total_seats": total_seats,
        "occupied_seats": occupied_seats,
        "vacant_seats": vacant_seats,
        "utilization_percentage": util_percentage,
        "wfh_count": wfh_count,
        "savings_amount": savings_amount
    }

@app.get("/api/analytics/trends")
def get_occupancy_trends(db: Session = Depends(get_db)):
    """Generates utilization graphs over daily, weekly, and monthly timeframes."""
    # Dummy trends for mockup chart, synced with database where possible
    trends = [
        {"date": "Mon", "utilization": 68.5},
        {"date": "Tue", "utilization": 74.0},
        {"date": "Wed", "utilization": 78.2},
        {"date": "Thu", "utilization": 71.5},
        {"date": "Fri", "utilization": 62.0},
        {"date": "Sat", "utilization": 15.0},
        {"date": "Sun", "utilization": 8.0}
    ]
    # Check if there are active streams and insert today's value
    live_util = 0.0
    active_count = 0
    for cam_id, p in active_cameras.items():
        with p.lock:
            live_util += p.latest_metrics["utilization"]
            active_count += 1
    if active_count > 0:
        trends[4] = {"date": "Today", "utilization": round(live_util / active_count, 1)}

    return trends

@app.get("/api/analytics/heatmap")
def get_seat_heatmap(db: Session = Depends(get_db)):
    """Returns seat utilization score lists for heatmaps."""
    seats = db.query(Seat).all()
    heatmap = []
    for s in seats:
        # Calculate random utilization for heatmaps if database is fresh
        # Normally would query: count of Occupied logs / total logs for seat_id
        tot_logs = db.query(OccupancyRecord).filter(OccupancyRecord.seat_id == s.seat_id).count()
        occ_logs = db.query(OccupancyRecord).filter(OccupancyRecord.seat_id == s.seat_id, OccupancyRecord.status == "Occupied").count()
        util = round((occ_logs / max(tot_logs, 1)) * 100, 1) if tot_logs > 0 else round(random.uniform(10, 95), 1)

        heatmap.append({
            "seat_id": s.seat_id,
            "camera_id": s.camera_id,
            "x1": s.x1,
            "y1": s.y1,
            "x2": s.x2,
            "y2": s.y2,
            "utilization": util
        })

    # fallback values
    if not heatmap:
        for i in range(1, 13):
            heatmap.append({
                "seat_id": f"Seat-{i}",
                "camera_id": 1,
                "x1": 100 * (i % 4),
                "y1": 120 * (i // 4),
                "x2": 100 * (i % 4) + 80,
                "y2": 120 * (i // 4) + 80,
                "utilization": round(random.uniform(5, 95), 1)
            })

    return heatmap

# --- Recommendations & WFH Intelligence ---
@app.get("/api/optimization/recommendations", response_model=List[RecommendationSchema])
def get_recommendations(db: Session = Depends(get_db)):
    """Dynamically updates cost recommendations in the DB and returns them."""
    try:
        from analytics_manager import generate_ai_recommendations
        # Delete stale recommendations
        db.query(Recommendation).delete()
        # Generate and insert new ones
        recs = generate_ai_recommendations(db)
        for r in recs:
            db.add(r)
        db.commit()
    except Exception as e:
        db.rollback()
        print(f"Error updating dynamic cost recommendations: {e}")

    return db.query(Recommendation).all()

@app.get("/api/analytics/download_csv")
def download_csv(db: Session = Depends(get_db)):
    import io
    import csv

    # Process records sequentially to compute running states and dynamic utilization stats
    records = db.query(OccupancyRecord).order_by(OccupancyRecord.timestamp.asc()).all()

    from occupancy_engine import get_seat_utilization_stats

    # Cache utilization stats to avoid duplicate queries
    seat_utils = {}
    seats = db.query(Seat).all()
    for s in seats:
        seat_utils[s.seat_id] = get_seat_utilization_stats(db, s.seat_id, s.camera_id)

    seat_first_occ = {}
    seat_last_occ = {}
    seat_last_vac = {}

    rows = []
    for r in records:
        sid = r.seat_id
        timestamp_str = r.timestamp.strftime("%Y-%m-%d %H:%M:%S") if r.timestamp else ""
        date_str = r.timestamp.strftime("%Y-%m-%d") if r.timestamp else ""
        time_str = r.timestamp.strftime("%H:%M:%S") if r.timestamp else ""

        if r.status == "Occupied":
            if sid not in seat_first_occ:
                seat_first_occ[sid] = r.timestamp
            seat_last_occ[sid] = r.timestamp
        else:
            seat_last_vac[sid] = r.timestamp

        first_occ_str = seat_first_occ[sid].strftime("%Y-%m-%d %H:%M:%S") if sid in seat_first_occ else ""
        last_occ_str = seat_last_occ[sid].strftime("%Y-%m-%d %H:%M:%S") if sid in seat_last_occ else ""
        last_vac_str = seat_last_vac[sid].strftime("%Y-%m-%d %H:%M:%S") if sid in seat_last_vac else ""

        daily_u, weekly_u, monthly_u = seat_utils.get(sid, (0.0, 0.0, 0.0))

        dur_sec = r.duration_seconds or 0
        dur_min = round(dur_sec / 60.0, 2)

        rows.append([
            timestamp_str, date_str, time_str, sid, r.status,
            dur_sec, dur_min,
            first_occ_str, last_occ_str, last_vac_str,
            f"{daily_u}%", f"{weekly_u}%", f"{monthly_u}%"
        ])

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Timestamp", "Date", "Time", "Seat ID", "Status",
        "Occupied Duration Seconds", "Occupied Duration Minutes",
        "First Occupied Time", "Last Occupied Time", "Last Vacant Time",
        "Daily Utilization %", "Weekly Utilization %", "Monthly Utilization %"
    ])
    for row in reversed(rows):
        writer.writerow(row)

    output.seek(0)

    headers = {
        'Content-Disposition': 'attachment; filename="occupancy_report.csv"'
    }
    return StreamingResponse(io.BytesIO(output.getvalue().encode('utf-8')), media_type="text/csv", headers=headers)

# Run script directly
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
