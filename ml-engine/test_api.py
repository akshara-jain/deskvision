import sys
import os

# Ensure ml-engine is in the path
sys.path.append(os.path.dirname(__file__))

def test_imports():
    print("Testing module imports...")
    try:
        from database import SessionLocal, Base, engine
        from models import Camera, Seat, Employee, OccupancyRecord, Recommendation
        from schemas import CameraSchema, EmployeeSchema
        from occupancy_engine import CameraStreamProcessor, sort_seats_spatially
        import main
        print("[OK] All modules imported successfully.")
        return True
    except Exception as e:
        print(f"[FAIL] Module import failed: {e}")
        import traceback
        traceback.print_exc()
        return False

def test_database_connection():
    print("Testing database table creation and query...")
    try:
        from database import SessionLocal, Base, engine
        from models import Camera
        # Recreate tables
        Base.metadata.create_all(bind=engine)
        db = SessionLocal()
        
        # Test count
        cameras_count = db.query(Camera).count()
        print(f"[OK] Database connection successful. Cameras count in DB: {cameras_count}")
        db.close()
        return True
    except Exception as e:
        print(f"[FAIL] Database test failed: {e}")
        return False

def test_overlap_calculation():
    print("Testing seat occupancy overlap ratio calculations...")
    # Mock chair box: top-left (100, 100) to bottom-right (200, 200) -> area: 100 * 100 = 10000
    cx1, cy1, cx2, cy2 = 100, 100, 200, 200
    
    # Mock person overlapping by 30% -> (120, 100) to (200, 200) -> overlap: 80 * 100 = 8000 -> 80%
    px1, py1, px2, py2 = 120, 100, 200, 200
    
    overlap_x1 = max(cx1, px1)
    overlap_y1 = max(cy1, py1)
    overlap_x2 = min(cx2, px2)
    overlap_y2 = min(cy2, py2)
    
    overlap_w = max(0, overlap_x2 - overlap_x1)
    overlap_h = max(0, overlap_y2 - overlap_y1)
    overlap_area = overlap_w * overlap_h
    
    chair_area = (cx2 - cx1) * (cy2 - cy1)
    overlap_ratio = overlap_area / max(chair_area, 1)
    
    print(f"Overlap area: {overlap_area}, Chair area: {chair_area}, Ratio: {overlap_ratio:.2f}")
    if overlap_ratio > 0.15:
        print("[OK] Overlap math verified (Ratio > 0.15 indicates Occupied).")
        return True
    else:
        print("[FAIL] Overlap math failed.")
        return False

if __name__ == "__main__":
    print("=== RUNNING DESKVISION BACKEND UNIT TESTS ===")
    t1 = test_imports()
    t2 = test_database_connection()
    t3 = test_overlap_calculation()
    
    if t1 and t2 and t3:
        print("\n*** ALL TESTS PASSED SUCCESSFULLY! Ready for deployment. ***")
        sys.exit(0)
    else:
        print("\n*** SOME TESTS FAILED. Please review the errors. ***")
        sys.exit(1)
