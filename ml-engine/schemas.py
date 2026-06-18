from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime

class CameraBase(BaseModel):
    name: str
    source: str
    is_active: bool = True

class CameraCreate(CameraBase):
    pass

class CameraSchema(CameraBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True

class SeatBase(BaseModel):
    seat_id: str
    camera_id: int
    x1: int
    y1: int
    x2: int
    y2: int
    status: str

class SeatCreate(SeatBase):
    pass

class SeatSchema(SeatBase):
    id: int
    last_updated: datetime

    class Config:
        from_attributes = True

class EmployeeBase(BaseModel):
    id: str
    name: str
    dept: str
    seat_id: Optional[str] = None
    mode: str = "Office"
    attendance: str = "100%"
    wfh_probability: float = 0.0

class EmployeeCreate(EmployeeBase):
    pass

class EmployeeSchema(EmployeeBase):
    class Config:
        from_attributes = True

class OccupancyRecordSchema(BaseModel):
    id: int
    seat_id: str
    camera_id: int
    timestamp: datetime
    status: str
    utilization_score: float

    class Config:
        from_attributes = True

class RecommendationSchema(BaseModel):
    id: int
    category: str
    title: str
    description: str
    savings: float
    confidence: float
    created_at: datetime

    class Config:
        from_attributes = True

class WorkspaceMetrics(BaseModel):
    total_seats: int
    occupied_seats: int
    vacant_seats: int
    utilization_percentage: float
    wfh_count: int
    savings_amount: float
