import os
import cv2
import time
import csv
import threading
from datetime import datetime
from ultralytics import YOLO
import torch
from sqlalchemy.orm import Session
try:
    from .database import SessionLocal
    from .models import Camera, Seat, OccupancyRecord, Employee, Recommendation
except ImportError:
    from database import SessionLocal
    from models import Camera, Seat, OccupancyRecord, Employee, Recommendation

# Check hardware acceleration
device = 'cuda' if torch.cuda.is_available() else 'cpu'
print(f"🚀 AI Occupancy Engine using hardware accelerator: {device.upper()}")

if device == 'cpu':
    torch.set_num_threads(min(4, os.cpu_count() or 4))
    print(f"Optimizing CPU threads: PyTorch thread count limited to {torch.get_num_threads()}")

# Load models
# Load standard YOLO model for person detection (and fallback for chair)
std_model_path = os.path.join(os.path.dirname(__file__), "yolov8n.pt")
if not os.path.exists(std_model_path):
    print("Standard model yolov8n.pt not found, downloading standard weights...")
    std_model = YOLO("yolov8n.pt").to(device)
else:
    std_model = YOLO(std_model_path).to(device)

# Load custom trained model best.pt if available
custom_model_path = os.path.join(os.path.dirname(__file__), "best.pt")
custom_model = None
if os.path.exists(custom_model_path):
    try:
        print(f"Loading custom trained model from {custom_model_path}...")
        custom_model = YOLO(custom_model_path).to(device)
        print("Custom trained model loaded successfully.")
    except Exception as e:
        print(f"Failed to load custom model best.pt: {e}. Falling back to standard YOLOv8.")

# Global state for camera streams and model thread-safety
model_lock = threading.Lock()
active_cameras = {}
camera_threads = {}
csv_file_path = "./data/seat_log.csv"

# Make sure directory for CSV exists
os.makedirs("./data", exist_ok=True)

# Prepare CSV file
if not os.path.exists(csv_file_path):
    with open(csv_file_path, "w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["timestamp", "seat_id", "status"])

def sort_seats_spatially(chair_boxes, frame_height):
    """
    Sorts seats dynamically from top-left to bottom-right.
    Groups chairs into rows if their vertical center points are close (within 15% of frame height).
    Then sorts each row from left to right.
    """
    if not chair_boxes:
        return []

    # Calculate center coordinates for each box: (cx, cy, box_index, box_coords)
    centers = []
    for idx, box in enumerate(chair_boxes):
        x1, y1, x2, y2 = box
        cx = (x1 + x2) // 2
        cy = (y1 + y2) // 2
        centers.append((cx, cy, idx, box))

    # Group into rows based on vertical proximity
    row_threshold = int(frame_height * 0.15)
    sorted_by_y = sorted(centers, key=lambda c: c[1])

    rows = []
    current_row = []
    last_y = -1

    for item in sorted_by_y:
        cx, cy, idx, box = item
        if last_y == -1:
            current_row.append(item)
            last_y = cy
        elif abs(cy - last_y) < row_threshold:
            current_row.append(item)
        else:
            rows.append(current_row)
            current_row = [item]
            last_y = cy
    if current_row:
        rows.append(current_row)

    # Sort each row horizontally (by cx) and flatten
    final_sorted_boxes = []
    seat_index = 1
    for r in rows:
        sorted_row = sorted(r, key=lambda c: c[0])
        for cx, cy, idx, box in sorted_row:
            final_sorted_boxes.append((f"Seat-{seat_index}", box))
            seat_index += 1

    return final_sorted_boxes

class CameraStreamProcessor:
    def __init__(self, camera_id: int, source: str, name: str, model_type: str = "nano"):
        self.camera_id = camera_id
        self.source = int(source) if source.isdigit() else source
        self.name = name
        self.model_type = model_type
        self.running = False
        self.current_frame = None
        self.latest_metrics = {
            "total_seats": 0,
            "occupied_seats": 0,
            "vacant_seats": 0,
            "utilization": 0.0,
            "people_count": 0,
            "seats_data": []
        }
        self.last_csv_save = time.time()
        self.save_interval = 60.0  # Log to CSV and DB every 60 seconds
        self.lock = threading.Lock()
        
        # New persistent seat caches and AI worker variables
        self.fixed_seats = None
        self.seat_history = {}        # rolling history of raw occupancy states (list of bools)
        self.seat_frames_vacant = {}  # count of consecutive vacant frames (fallback/unused)
        self.seat_frames_occupied = {}  # count of consecutive occupied frames (fallback/unused)
        self.ai_frame = None
        self.ai_lock = threading.Lock()

    def start(self):
        self.running = True

        # Load any existing persistent seats from database
        db = SessionLocal()
        try:
            from models import Seat
            db_seats = db.query(Seat).filter(Seat.camera_id == self.camera_id).all()
            if db_seats:
                seats_list = []
                for s in db_seats:
                    seats_list.append((s.seat_id, [s.x1, s.y1, s.x2, s.y2]))
                # Sort spatially or by seat ID
                self.fixed_seats = sorted(seats_list, key=lambda x: (x[1][1], x[1][0]))
                
                # Pre-populate seats_data in latest_metrics
                seats_data = []
                for seat_id, box in self.fixed_seats:
                    seats_data.append({
                        "seat_id": seat_id,
                        "status": "Vacant",
                        "box": box
                    })
                self.latest_metrics["seats_data"] = seats_data
                self.latest_metrics["total_seats"] = len(seats_data)
                self.latest_metrics["vacant_seats"] = len(seats_data)
                print(f"Loaded {len(self.fixed_seats)} persistent seats from database for camera {self.name}.")
            else:
                self.fixed_seats = None
        except Exception as e:
            print(f"Error loading seats on startup: {e}")
            self.fixed_seats = None
        finally:
            db.close()

        # Start main frame processor thread
        self.thread = threading.Thread(target=self._run, daemon=True)
        self.thread.start()

        # Start AI worker thread
        self.ai_thread = threading.Thread(target=self._ai_worker, daemon=True)
        self.ai_thread.start()

    def stop(self):
        self.running = False
        if hasattr(self, 'thread'):
            self.thread.join(timeout=3)
        if hasattr(self, 'ai_thread'):
            self.ai_thread.join(timeout=3)

    def _ai_worker(self):
        db = SessionLocal()
        last_process_time = 0.0
        try:
            while self.running:
                frame_to_process = None
                current_time = time.time()
                if current_time - last_process_time >= 0.35:
                    with self.ai_lock:
                        if self.ai_frame is not None:
                            frame_to_process = self.ai_frame
                            self.ai_frame = None

                if frame_to_process is not None:
                    try:
                        self._process_frame(frame_to_process, db)
                        last_process_time = time.time()
                    except Exception as e:
                        print(f"Error in AI background worker: {e}")
                else:
                    time.sleep(0.01)
        finally:
            db.close()

    def _run(self):
        if isinstance(self.source, int) and os.name == 'nt':
            cap = cv2.VideoCapture(self.source, cv2.CAP_DSHOW)
        else:
            cap = cv2.VideoCapture(self.source)
            
        if not cap.isOpened():
            print(f"⚠️ Failed to open camera source: {self.source}. Falling back to Synthetic Mock Stream Mode!")
            self._run_mock_stream()
            return

        # Set webcam resolution to 1280x720 to prevent low-resolution/cropped default
        if isinstance(self.source, int):
            cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
            cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
            print(f"📹 Set webcam resolution to 1280x720")

        print(f"🎬 Camera stream '{self.name}' (ID: {self.camera_id}) started processing.")
        
        # Read frame rate from source
        fps = cap.get(cv2.CAP_PROP_FPS)
        if fps <= 0 or fps > 60:
            fps = 25
        frame_delay = 1.0 / fps
        last_submit_time = 0.0

        try:
            while self.running:
                start_time = time.time()
                success, frame = cap.read()
                if not success:
                    if isinstance(self.source, str) and self.source.endswith(".mp4"):
                        # Loop video files
                        cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                        continue
                    time.sleep(0.1)
                    continue

                # Submit to AI worker if the worker is idle and at least 350ms has passed
                current_time = time.time()
                if self.ai_frame is None and (current_time - last_submit_time >= 0.35):
                    with self.ai_lock:
                        self.ai_frame = frame.copy()
                    last_submit_time = current_time

                # Overlay the latest metrics on the current frame
                self._draw_overlay(frame)

                # Delay to maintain standard video play speed
                elapsed = time.time() - start_time
                sleep_time = max(0.005, frame_delay - elapsed)
                time.sleep(sleep_time)
        except Exception as e:
            print(f"Error in camera processing thread: {e}")
        finally:
            cap.release()
            print(f"🛑 Camera stream '{self.name}' (ID: {self.camera_id}) stopped.")

    def _run_mock_stream(self):
        import numpy as np
        import random
        
        # 1. Define seats if not already resolved
        if not self.fixed_seats:
            self.fixed_seats = []
            if self.camera_id == 1:
                # 8 seats: 2 rows, 4 columns
                seat_w, seat_h = 80, 80
                start_x, start_y = 150, 200
                gap_x, gap_y = 200, 220
                rows, cols = 2, 4
            else:
                # 12 seats: 3 rows, 4 columns
                seat_w, seat_h = 80, 80
                start_x, start_y = 150, 150
                gap_x, gap_y = 200, 160
                rows, cols = 3, 4
                
            seat_index = 1
            for r in range(rows):
                for c in range(cols):
                    x1 = start_x + c * gap_x
                    y1 = start_y + r * gap_y
                    x2 = x1 + seat_w
                    y2 = y1 + seat_h
                    self.fixed_seats.append((f"Seat-{seat_index}", [x1, y1, x2, y2]))
                    seat_index += 1
            
            # Save to DB
            db = SessionLocal()
            try:
                from models import Seat
                db.query(Seat).filter(Seat.camera_id == self.camera_id).delete()
                for seat_id, box in self.fixed_seats:
                    x1, y1, x2, y2 = box
                    new_seat = Seat(
                        seat_id=seat_id,
                        camera_id=self.camera_id,
                        x1=x1, y1=y1, x2=x2, y2=y2,
                        status="Vacant"
                    )
                    db.add(new_seat)
                db.commit()
                print(f"Mock seats saved to database for camera {self.name}.")
            except Exception as e:
                db.rollback()
                print(f"Error saving mock seats: {e}")
            finally:
                db.close()

        # Initialize mock people walking in the room
        people = []
        for i in range(3):
            people.append({
                "id": i + 1,
                "x": random.randint(100, 1100),
                "y": random.randint(100, 600),
                "vx": random.choice([-3, -2, 2, 3]),
                "vy": random.choice([-3, -2, 2, 3]),
                "state": "walking",
                "target_seat_id": None,
                "sit_timer": 0
            })

        print(f"🎬 Mock stream '{self.name}' (ID: {self.camera_id}) started.")
        fps = 25
        frame_delay = 1.0 / fps
        db = SessionLocal()

        try:
            while self.running:
                start_time = time.time()
                
                # Update positions
                for p in people:
                    if p["state"] == "walking":
                        p["x"] += p["vx"]
                        p["y"] += p["vy"]
                        
                        # Bounce borders
                        if p["x"] < 50 or p["x"] > 1230:
                            p["vx"] = -p["vx"]
                        if p["y"] < 50 or p["y"] > 670:
                            p["vy"] = -p["vy"]
                            
                        # Check if near a vacant seat and decide to sit
                        for seat_id, box in self.fixed_seats:
                            targeted = any(other_p["target_seat_id"] == seat_id for other_p in people)
                            if not targeted:
                                x1, y1, x2, y2 = box
                                scx, scy = (x1 + x2) // 2, (y1 + y2) // 2
                                dist = ((p["x"] - scx)**2 + (p["y"] - scy)**2)**0.5
                                if dist < 120 and random.random() < 0.02:
                                    p["state"] = "moving"
                                    p["target_seat_id"] = seat_id
                                    break
                                    
                    elif p["state"] == "moving":
                        # Move toward target seat center
                        target_box = next(box for seat_id, box in self.fixed_seats if seat_id == p["target_seat_id"])
                        x1, y1, x2, y2 = target_box
                        scx, scy = (x1 + x2) // 2, (y1 + y2) // 2
                        
                        dx = scx - p["x"]
                        dy = scy - p["y"]
                        dist = (dx**2 + dy**2)**0.5
                        if dist < 8:
                            p["x"], p["y"] = scx, scy
                            p["state"] = "sitting"
                            p["sit_timer"] = random.randint(150, 450) # 6 to 18 seconds
                        else:
                            p["x"] += int(4 * dx / dist)
                            p["y"] += int(4 * dy / dist)
                            
                    elif p["state"] == "sitting":
                        p["sit_timer"] -= 1
                        if p["sit_timer"] <= 0:
                            p["state"] = "walking"
                            p["target_seat_id"] = None
                            p["vx"] = random.choice([-3, -2, 2, 3])
                            p["vy"] = random.choice([-3, -2, 2, 3])

                # Determine occupancy state for each seat
                occupied_count = 0
                seats_data = []
                for seat_id, box in self.fixed_seats:
                    is_occupied = any(p["state"] == "sitting" and p["target_seat_id"] == seat_id for p in people)
                    status = "Occupied" if is_occupied else "Vacant"
                    if is_occupied:
                        occupied_count += 1
                    seats_data.append({
                        "seat_id": seat_id,
                        "status": status,
                        "box": box
                    })

                # Calculate metrics
                total_seats = len(self.fixed_seats)
                vacant_seats = total_seats - occupied_count
                utilization = (occupied_count / max(total_seats, 1)) * 100.0

                with self.lock:
                    self.latest_metrics = {
                        "total_seats": total_seats,
                        "occupied_seats": occupied_count,
                        "vacant_seats": vacant_seats,
                        "utilization": round(utilization, 1),
                        "people_count": sum(1 for p in people if p["state"] != "sitting"),
                        "seats_data": seats_data
                    }

                # Periodically save status to CSV and SQLite
                current_time = time.time()
                if current_time - self.last_csv_save >= self.save_interval:
                    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                    dt_now = datetime.now()
                    
                    try:
                        with open(csv_file_path, "a", newline="") as f:
                            writer = csv.writer(f)
                            for item in seats_data:
                                writer.writerow([timestamp, item["seat_id"], item["status"]])
                    except Exception as e:
                        print(f"Error saving mock stream to CSV: {e}")

                    try:
                        from models import Seat, OccupancyRecord
                        for item in seats_data:
                            sid = item["seat_id"]
                            status = item["status"]
                            x1, y1, x2, y2 = item["box"]

                            db_seat = db.query(Seat).filter(Seat.camera_id == self.camera_id, Seat.seat_id == sid).first()
                            if db_seat:
                                db_seat.status = status
                                db_seat.x1, db_seat.y1, db_seat.x2, db_seat.y2 = x1, y1, x2, y2
                            else:
                                new_seat = Seat(
                                    seat_id=sid,
                                    camera_id=self.camera_id,
                                    x1=x1, y1=y1, x2=x2, y2=y2,
                                    status=status
                                )
                                db.add(new_seat)

                            record = OccupancyRecord(
                                seat_id=sid,
                                camera_id=self.camera_id,
                                timestamp=dt_now,
                                status=status,
                                utilization_score=1.0 if status == "Occupied" else 0.0
                            )
                            db.add(record)
                        db.commit()
                    except Exception as e:
                        db.rollback()
                        print(f"Error saving mock stream database records: {e}")
                    
                    self.last_csv_save = current_time

                # Generate drawing
                frame = np.zeros((720, 1280, 3), dtype=np.uint8)
                frame[:] = (30, 25, 20) # Slate dark gray background
                
                # Draw grid lines for high-tech aesthetic
                for x in range(0, 1280, 80):
                    cv2.line(frame, (x, 0), (x, 720), (35, 30, 25), 1)
                for y in range(0, 720, 80):
                    cv2.line(frame, (0, y), (1280, y), (35, 30, 25), 1)

                # Draw office tables
                # Table A: Row 1
                cv2.rectangle(frame, (100, 180), (950, 300), (55, 45, 40), -1)
                cv2.rectangle(frame, (100, 180), (950, 300), (80, 70, 60), 2)
                cv2.putText(frame, "Desk Row A (Engineering Cluster)", (115, 175), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (150, 140, 130), 2)

                # Table B: Row 2
                cv2.rectangle(frame, (100, 400), (950, 520), (55, 45, 40), -1)
                cv2.rectangle(frame, (100, 400), (950, 520), (80, 70, 60), 2)
                cv2.putText(frame, "Desk Row B (Marketing Cluster)", (115, 395), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (150, 140, 130), 2)

                # Draw people walking
                for p in people:
                    if p["state"] != "sitting":
                        # Draw person indicator (circle)
                        cv2.circle(frame, (p["x"], p["y"]), 18, (15, 196, 241), -1) # Yellow circle
                        cv2.circle(frame, (p["x"], p["y"]), 18, (255, 255, 255), 2)
                        cv2.putText(
                            frame,
                            f"P{p['id']}",
                            (p["x"] - 10, p["y"] + 5),
                            cv2.FONT_HERSHEY_SIMPLEX,
                            0.4,
                            (0, 0, 0),
                            2
                        )
                        # Draw bounding box for tracking aesthetic
                        px1, py1 = p["x"] - 22, p["y"] - 22
                        px2, py2 = p["x"] + 22, p["y"] + 22
                        cv2.rectangle(frame, (px1, py1), (px2, py2), (15, 196, 241), 1)

                # Overlay watermark / diagnostic
                cv2.putText(frame, "SYNTHETIC SIMULATED CCTV FEED", (20, 680), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (120, 120, 120), 1)
                
                # Overlay stats on frame
                self._draw_overlay(frame)

                # Delay to maintain standard video play speed
                elapsed = time.time() - start_time
                sleep_time = max(0.005, frame_delay - elapsed)
                time.sleep(sleep_time)

        except Exception as e:
            print(f"Error in mock stream thread: {e}")
        finally:
            db.close()
            print(f"🛑 Mock stream '{self.name}' (ID: {self.camera_id}) stopped.")


    def _process_frame(self, frame, db: Session):
        h, w, _ = frame.shape
        chair_boxes = []
        person_boxes = []

        # Determine which model to use and its class mapping
        active_model = std_model
        chair_cls = 56
        person_cls = 0

        if self.model_type == "custom" and custom_model is not None:
            active_model = custom_model
            chair_cls = 0
            person_cls = 2

        # If seats are not yet resolved, run detection on both person and chair
        if not self.fixed_seats:
            if not hasattr(self, 'seat_detection_attempts'):
                self.seat_detection_attempts = 0
            self.seat_detection_attempts += 1

            with model_lock:
                results = active_model(frame, classes=[chair_cls, person_cls], verbose=False)
            for result in results:
                for box in result.boxes:
                    conf = float(box.conf[0])
                    if conf >= 0.4:
                        cls = int(box.cls[0])
                        x1, y1, x2, y2 = map(int, box.xyxy[0])
                        if cls == person_cls:
                            person_boxes.append((x1, y1, x2, y2))
                        elif cls == chair_cls:
                            chair_boxes.append((x1, y1, x2, y2))
            
            # If we successfully detected some chairs, freeze layout
            if chair_boxes:
                self.fixed_seats = sort_seats_spatially(chair_boxes, h)
                try:
                    from models import Seat
                    # Clear out old seats in DB to avoid duplicates
                    db.query(Seat).filter(Seat.camera_id == self.camera_id).delete()
                    for seat_id, box in self.fixed_seats:
                        x1, y1, x2, y2 = box
                        new_seat = Seat(
                            seat_id=seat_id,
                            camera_id=self.camera_id,
                            x1=x1, y1=y1, x2=x2, y2=y2,
                            status="Vacant"
                        )
                        db.add(new_seat)
                    db.commit()
                    print(f"Successfully saved {len(self.fixed_seats)} seats to DB for camera {self.name} using model '{self.model_type}'.")
                except Exception as e:
                    db.rollback()
                    print(f"Error saving seats to database: {e}")
            elif self.seat_detection_attempts >= 15:
                # Fallback layout: generate default grid of seats
                print(f"⚠️ YOLO did not detect chairs after 15 frames. Seeding default seat layout for camera '{self.name}'.")
                self.fixed_seats = []
                # 8 seats grid
                seat_w, seat_h = int(w * 0.08), int(h * 0.12)
                start_x, start_y = int(w * 0.15), int(h * 0.25)
                gap_x, gap_y = int(w * 0.18), int(h * 0.28)
                rows, cols = 2, 4
                
                seat_index = 1
                for r in range(rows):
                    for c in range(cols):
                        x1 = start_x + c * gap_x
                        y1 = start_y + r * gap_y
                        x2 = x1 + seat_w
                        y2 = y1 + seat_h
                        self.fixed_seats.append((f"Seat-{seat_index}", [x1, y1, x2, y2]))
                        seat_index += 1
                        
                try:
                    from models import Seat
                    db.query(Seat).filter(Seat.camera_id == self.camera_id).delete()
                    for seat_id, box in self.fixed_seats:
                        x1, y1, x2, y2 = box
                        new_seat = Seat(
                            seat_id=seat_id,
                            camera_id=self.camera_id,
                            x1=x1, y1=y1, x2=x2, y2=y2,
                            status="Vacant"
                        )
                        db.add(new_seat)
                    db.commit()
                    print(f"Successfully seeded {len(self.fixed_seats)} fallback seats for camera {self.name}.")
                except Exception as e:
                    db.rollback()
                    print(f"Error saving fallback seats to database: {e}")
        else:
            # We already have a resolved seat layout. Only detect people
            with model_lock:
                results = active_model(frame, classes=[person_cls], verbose=False)
            for result in results:
                for box in result.boxes:
                    conf = float(box.conf[0])
                    if conf >= 0.4:
                        x1, y1, x2, y2 = map(int, box.xyxy[0])
                        person_boxes.append((x1, y1, x2, y2))

        # If we still have no seats resolved, stop processing
        if not self.fixed_seats:
            return

        # Check occupancy of each persistent seat
        occupied_count = 0
        seats_data = []

        for seat_id, box in self.fixed_seats:
            cx1, cy1, cx2, cy2 = box
            occupied = False

            # Check overlap with all detected people
            for person in person_boxes:
                px1, py1, px2, py2 = person

                overlap_x1 = max(cx1, px1)
                overlap_y1 = max(cy1, py1)
                overlap_x2 = min(cx2, px2)
                overlap_y2 = min(cy2, py2)

                overlap_w = max(0, overlap_x2 - overlap_x1)
                overlap_h = max(0, overlap_y2 - overlap_y1)
                overlap_area = overlap_w * overlap_h

                chair_area = (cx2 - cx1) * (cy2 - cy1)
                overlap_ratio = overlap_area / max(chair_area, 1)

                if overlap_ratio > 0.15:
                    occupied = True
                    break

            # Debouncing to prevent rapid flickering (Symmetric hysteresis)
            prev_status = "Vacant"
            for s_data in self.latest_metrics.get("seats_data", []):
                if s_data["seat_id"] == seat_id:
                    prev_status = s_data["status"]
                    break

            if occupied:
                self.seat_frames_vacant[seat_id] = 0
                self.seat_frames_occupied[seat_id] = self.seat_frames_occupied.get(seat_id, 0) + 1
                if self.seat_frames_occupied[seat_id] >= 2:
                    status = "Occupied"
                else:
                    status = prev_status
            else:
                self.seat_frames_occupied[seat_id] = 0
                self.seat_frames_vacant[seat_id] = self.seat_frames_vacant.get(seat_id, 0) + 1
                if self.seat_frames_vacant[seat_id] >= 2:
                    status = "Vacant"
                else:
                    status = prev_status

            if status == "Occupied":
                occupied_count += 1

            seats_data.append({
                "seat_id": seat_id,
                "status": status,
                "box": box
            })

        # Calculate metrics
        total_seats = len(self.fixed_seats)
        vacant_seats = total_seats - occupied_count
        utilization = (occupied_count / max(total_seats, 1)) * 100.0

        with self.lock:
            self.latest_metrics = {
                "total_seats": total_seats,
                "occupied_seats": occupied_count,
                "vacant_seats": vacant_seats,
                "utilization": round(utilization, 1),
                "people_count": len(person_boxes),
                "seats_data": seats_data
            }

        # Periodically save status to CSV and SQLite
        current_time = time.time()
        if current_time - self.last_csv_save >= self.save_interval:
            timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            dt_now = datetime.now()

            # Append to CSV
            try:
                with open(csv_file_path, "a", newline="") as f:
                    writer = csv.writer(f)
                    for item in seats_data:
                        writer.writerow([timestamp, item["seat_id"], item["status"]])
            except Exception as e:
                print(f"Error saving to CSV: {e}")

            # Persist to database
            try:
                from models import Seat, OccupancyRecord
                for item in seats_data:
                    seat_id = item["seat_id"]
                    status = item["status"]
                    x1, y1, x2, y2 = item["box"]

                    db_seat = db.query(Seat).filter(Seat.camera_id == self.camera_id, Seat.seat_id == seat_id).first()
                    if db_seat:
                        db_seat.status = status
                        db_seat.x1, db_seat.y1, db_seat.x2, db_seat.y2 = x1, y1, x2, y2
                    else:
                        new_seat = Seat(
                            seat_id=seat_id,
                            camera_id=self.camera_id,
                            x1=x1, y1=y1, x2=x2, y2=y2,
                            status=status
                        )
                        db.add(new_seat)

                    record = OccupancyRecord(
                        seat_id=seat_id,
                        camera_id=self.camera_id,
                        timestamp=dt_now,
                        status=status,
                        utilization_score=1.0 if status == "Occupied" else 0.0
                    )
                    db.add(record)

                db.commit()
            except Exception as e:
                db.rollback()
                print(f"Error saving database records: {e}")

            self.last_csv_save = current_time

    def _draw_overlay(self, frame):
        """Draws current seat status overlay on a frame."""
        with self.lock:
            if not self.latest_metrics["seats_data"]:
                self.current_frame = frame.copy()
                return

            annotated_frame = frame.copy()
            
            # Draw seats in green (occupied) or red (vacant)
            for item in self.latest_metrics["seats_data"]:
                seat_id = item["seat_id"]
                status = item["status"]
                x1, y1, x2, y2 = item["box"]

                color = (0, 200, 0) if status == "Occupied" else (0, 0, 200)
                cv2.rectangle(annotated_frame, (x1, y1), (x2, y2), color, 2)
                cv2.putText(
                    annotated_frame,
                    f"{seat_id}: {status}",
                    (x1, y1 - 10),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.5,
                    color,
                    2
                )

            # Draw system roster stats overlay
            cv2.putText(
                annotated_frame,
                f"Total Seats: {self.latest_metrics['total_seats']}",
                (20, 30),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.7,
                (255, 255, 255),
                2
            )
            cv2.putText(
                annotated_frame,
                f"Occupied: {self.latest_metrics['occupied_seats']} | Vacant: {self.latest_metrics['vacant_seats']}",
                (20, 60),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.7,
                (0, 255, 0),
                2
            )
            cv2.putText(
                annotated_frame,
                f"Utilization: {self.latest_metrics['utilization']}%",
                (20, 90),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.7,
                (255, 255, 0),
                2
            )

            self.current_frame = annotated_frame

    def get_current_jpeg(self):
        """Encodes current frame as JPEG for multipart streaming."""
        with self.lock:
            if self.current_frame is None:
                import numpy as np
                placeholder = np.zeros((480, 640, 3), dtype=np.uint8)
                cv2.putText(placeholder, "INITIALIZING AI FEED...", (120, 240), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
                ret, jpeg = cv2.imencode('.jpg', placeholder)
                return jpeg.tobytes()

            ret, jpeg = cv2.imencode('.jpg', self.current_frame)
            if not ret:
                return b''
            return jpeg.tobytes()

def start_camera_processor(camera_id: int, source: str, name: str, model_type: str = "nano"):
    """Starts a camera streaming processor background thread."""
    if camera_id in active_cameras:
        active_cameras[camera_id].stop()
    
    processor = CameraStreamProcessor(camera_id, source, name, model_type)
    active_cameras[camera_id] = processor
    processor.start()
    return processor

def stop_camera_processor(camera_id: int):
    """Stops an active camera stream thread."""
    if camera_id in active_cameras:
        active_cameras[camera_id].stop()
        del active_cameras[camera_id]
