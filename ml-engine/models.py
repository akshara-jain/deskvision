from sqlalchemy import Column, Integer, String, Boolean, Float, DateTime, ForeignKey
from sqlalchemy.sql import func
try:
    from .database import Base
except ImportError:
    from database import Base

class Camera(Base):
    __tablename__ = "cameras"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, index=True)
    source = Column(String, default="0")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())

class Seat(Base):
    __tablename__ = "seats"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    seat_id = Column(String, index=True)  # e.g., Seat-1, Seat-2
    camera_id = Column(Integer, ForeignKey("cameras.id"))
    x1 = Column(Integer)
    y1 = Column(Integer)
    x2 = Column(Integer)
    y2 = Column(Integer)
    status = Column(String, default="Vacant")  # Occupied, Vacant, Uncertain
    last_updated = Column(DateTime, default=func.now(), onupdate=func.now())

class Employee(Base):
    __tablename__ = "employees"

    id = Column(String, primary_key=True, index=True)  # e.g. EMP001
    name = Column(String)
    dept = Column(String)
    seat_id = Column(String, nullable=True)
    mode = Column(String, default="Office")  # Office, WFH
    attendance = Column(String, default="100%")
    wfh_probability = Column(Float, default=0.0)

class OccupancyRecord(Base):
    __tablename__ = "occupancy_records"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    seat_id = Column(String, index=True)
    camera_id = Column(Integer)
    timestamp = Column(DateTime, index=True, default=func.now())
    status = Column(String)  # Occupied, Vacant
    utilization_score = Column(Float, default=0.0)
    duration_seconds = Column(Integer, default=0, nullable=True)

class Recommendation(Base):
    __tablename__ = "recommendations"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    category = Column(String)  # Cost, WFH, Layout
    title = Column(String)
    description = Column(String)
    savings = Column(Float, default=0.0)
    confidence = Column(Float, default=0.0)
    created_at = Column(DateTime, default=func.now())
