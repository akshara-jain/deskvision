import sys
import os
import time
import unittest
from unittest.mock import MagicMock, patch

# Ensure ml-engine directory is in path
sys.path.append(os.path.dirname(__file__))

# Setup mock models before importing occupancy_engine to avoid loading actual heavy YOLO weights
class MockYOLOModel:
    def __init__(self, *args, **kwargs):
        pass
    def to(self, device):
        return self
    def __call__(self, *args, **kwargs):
        return []

# Apply mock patches to ultralytics.YOLO
sys.modules['ultralytics'] = MagicMock()
import ultralytics
ultralytics.YOLO = MockYOLOModel

import torch
torch.cuda.is_available = MagicMock(return_value=False)

# Now import the modules to test
from occupancy_engine import CameraStreamProcessor, compute_iou, shrink_person_box
from database import Base, engine, SessionLocal
from models import Camera, Seat

class MockBox:
    def __init__(self, xyxy_list):
        # xyxy_list is [x1, y1, x2, y2]
        self.xyxy = [[MockTensor(val) for val in xyxy_list]]

class MockTensor:
    def __init__(self, val):
        self.val = val
    def item(self):
        return self.val

class MockResult:
    def __init__(self, boxes):
        self.boxes = boxes

class TestOccupancyTracker(unittest.TestCase):
    def setUp(self):
        # Create database tables
        Base.metadata.create_all(bind=engine)
        self.db = SessionLocal()
        
        # Add a test camera
        self.camera = Camera(name="Test Camera", source="mock", is_active=True)
        self.db.add(self.camera)
        self.db.commit()
        self.db.refresh(self.camera)

        # Initialize the stream processor
        self.processor = CameraStreamProcessor(self.camera.id, self.camera.source, self.camera.name)
        # Prevent database calls inside start() for clean testing
        self.processor.running = True

        # Mock frame object with correct dimensions
        self.frame = MagicMock()
        self.frame.shape = (480, 640, 3)

    def tearDown(self):
        self.processor.running = False
        self.db.query(Camera).filter(Camera.id == self.camera.id).delete()
        self.db.query(Seat).filter(Seat.camera_id == self.camera.id).delete()
        self.db.commit()
        self.db.close()

    def test_compute_iou(self):
        box1 = [100, 100, 200, 200]
        box2 = [150, 100, 250, 200] # overlaps by 50 * 100 = 5000. Total union = 10000 + 10000 - 5000 = 15000. IoU = 5000/15000 = 0.333
        self.assertAlmostEqual(compute_iou(box1, box2), 0.3333333, places=5)

        box3 = [100, 100, 200, 200]
        box4 = [100, 100, 200, 200] # perfect overlap
        self.assertEqual(compute_iou(box3, box4), 1.0)

        box5 = [0, 0, 10, 10]
        box6 = [20, 20, 30, 30] # no overlap
        self.assertEqual(compute_iou(box5, box6), 0.0)

    @patch('occupancy_engine.std_model')
    def test_startup_calibration_clustering(self, mock_std_model):
        self.processor.startup_frames_to_process = 20
        # Test startup calibration over 20 frames
        # We simulate 20 frames where 1 chair box is consistently detected at [100, 100, 200, 200],
        # and another transient noise box is detected in only 3 frames.
        
        # Configure track method to return no people
        mock_std_model.track.return_value = [MockResult([])]
        
        # Frame 1 to 20 detections
        for i in range(20):
            boxes = [MockBox([100, 100, 200, 200])]
            if i < 3: # transient chair box detected only 3 times
                boxes.append(MockBox([300, 300, 400, 400]))
            
            # Mock std_model call for chair results
            mock_std_model.return_value = [MockResult(boxes)]

            self.processor._process_frame(self.frame, self.db)

        # After 20 frames, calibration should be complete
        self.assertTrue(self.processor.startup_calibrated)
        
        # The consistent chair should be saved as a fixed seat
        self.assertEqual(len(self.processor.fixed_seats), 1)
        self.assertEqual(self.processor.fixed_seats[0][0], "Seat-1")
        # Bounding box should match the average
        self.assertEqual(self.processor.fixed_seats[0][1], [100, 100, 200, 200])

        # Verify database has the seat saved
        db_seats = self.db.query(Seat).filter(Seat.camera_id == self.camera.id).all()
        self.assertEqual(len(db_seats), 1)
        self.assertEqual(db_seats[0].seat_id, "Seat-1")

    @patch('occupancy_engine.std_model')
    def test_runtime_coordinate_smoothing_and_refresh(self, mock_std_model):
        # Manually calibrate and establish seats
        self.processor.startup_calibrated = True
        self.processor.fixed_seats = [("Seat-1", [100, 100, 200, 200])]
        self.processor.last_chair_refresh_time = time.time() - 6.0 # Force refresh immediately

        # Mock track method for person (no people) and main model for chair (shifted)
        mock_std_model.track.return_value = [MockResult([])]
        mock_std_model.return_value = [MockResult([MockBox([110, 110, 210, 210])])]

        self.processor._process_frame(self.frame, self.db)

        # Bounding box should remain frozen (coordinates do not change at runtime)
        expected_box = [100, 100, 200, 200]
        self.assertEqual(self.processor.fixed_seats[0][1], expected_box)

    @patch('occupancy_engine.std_model')
    def test_graceful_deletion_delay(self, mock_std_model):
        self.processor.startup_calibrated = True
        self.processor.fixed_seats = [("Seat-1", [100, 100, 200, 200])]
        self.processor.last_chair_refresh_time = time.time() - 6.0 # Force refresh

        # Simulate track method for person (no people) and main model for chair (missing)
        mock_std_model.track.return_value = [MockResult([])]
        mock_std_model.return_value = [MockResult([])]

        # 1. Process frame when missing first occurs
        self.processor._process_frame(self.frame, self.db)
        
        # Seat-1 should still be present
        self.assertEqual(len(self.processor.fixed_seats), 1)

        # 2. Simulate 61 seconds later and process again
        self.processor.last_chair_refresh_time = time.time() - 6.0 # Force refresh
        
        mock_std_model.side_effect = [
            [MockResult([])], # Person results
            [MockResult([])] # Chair results (still missing)
        ]
        
        self.processor._process_frame(self.frame, self.db)
        
        # Seat-1 should still be present because coordinates are frozen
        self.assertEqual(len(self.processor.fixed_seats), 1)

    @patch('occupancy_engine.std_model')
    def test_temporal_occupancy_state_machine(self, mock_std_model):
        self.processor.startup_calibrated = True
        self.processor.fixed_seats = [("Seat-1", [100, 100, 200, 200])]
        self.processor.seat_state_machines = {"Seat-1": {"state": "VACANT", "state_entered_time": time.time()}}
        
        # Mock person overlap > 25% -> box [100, 100, 160, 200] (covers 60% of chair)
        person_box = [100, 100, 160, 200]
        # Shrunk box will overlap less but still > 25% of chair if set up properly.
        # To make it simple, let's mock std_model to return a person box,
        # and test state machine transition triggers.
        
        # We patch shrink_person_box to return a box that overlaps Seat-1 by >25%
        # Seat-1 is [100, 100, 200, 200] -> area 10000. Overlap needs to be >2500.
        # Let shrunken box be [100, 100, 160, 200] -> area 6000. Overlap with Seat-1 = 6000 (60%).
        with patch('occupancy_engine.shrink_person_box', return_value=[100, 100, 160, 200]):
            
            # Frame 1: Person overlaps
            mock_std_model.track.return_value = [MockResult([MockBox([0, 0, 50, 50])])] # mock person
            
            self.processor._process_frame(self.frame, self.db)
            
            # State should transition from VACANT to CANDIDATE_OCCUPIED
            state_info = self.processor.seat_state_machines["Seat-1"]
            self.assertEqual(state_info["state"], "CANDIDATE_OCCUPIED")
            # Status should still report Vacant (since it hasn't been occupied for 5 seconds)
            self.assertEqual(self.processor.latest_metrics["seats_data"][0]["status"], "Vacant")

            # Simulate 3 seconds of continuous overlap (below 5 seconds limit)
            state_info["state_entered_time"] = time.time() - 3.0
            self.processor._process_frame(self.frame, self.db)
            self.assertEqual(state_info["state"], "CANDIDATE_OCCUPIED")
            self.assertEqual(self.processor.latest_metrics["seats_data"][0]["status"], "Vacant")

            # Simulate 6 seconds of continuous overlap (exceeds 5 seconds limit)
            state_info["state_entered_time"] = time.time() - 6.0
            self.processor._process_frame(self.frame, self.db)
            self.assertEqual(state_info["state"], "OCCUPIED")
            self.assertEqual(self.processor.latest_metrics["seats_data"][0]["status"], "Occupied")

            # Simulate person walking away (no overlap)
            mock_std_model.track.return_value = [MockResult([])] # no people
            self.processor._process_frame(self.frame, self.db)
            
            # State should transition to CANDIDATE_VACANT
            self.assertEqual(state_info["state"], "CANDIDATE_VACANT")
            # Status should still report Occupied (grace period)
            self.assertEqual(self.processor.latest_metrics["seats_data"][0]["status"], "Occupied")

            # Simulate 6 seconds of continuous vacant state
            state_info["state_entered_time"] = time.time() - 6.0
            self.processor._process_frame(self.frame, self.db)
            self.assertEqual(state_info["state"], "VACANT")
            self.assertEqual(self.processor.latest_metrics["seats_data"][0]["status"], "Vacant")

if __name__ == '__main__':
    unittest.main()
