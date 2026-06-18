import React from 'react';
import { Layout, Info, User } from 'lucide-react';

interface SeatData {
  seat_id: string;
  status: string;
  box: [number, number, number, number];
}

interface FloorPlanProps {
  seats: SeatData[];
  onSelectSeat: (seatId: string) => void;
  selectedSeatId: string | null;
}

export default function FloorPlan({ seats, onSelectSeat, selectedSeatId }: FloorPlanProps) {
  // Normalize coordinates for drawing within a fixed SVG viewBox of 800x450
  const width = 800;
  const height = 450;

  // Find min/max coordinate ranges of detected seats to map them proportionally
  let minX = 0, minY = 0, maxX = 1280, maxY = 720;
  if (seats.length > 0) {
    minX = Math.min(...seats.map(s => s.box[0]));
    minY = Math.min(...seats.map(s => s.box[1]));
    maxX = Math.max(...seats.map(s => s.box[2]));
    maxY = Math.max(...seats.map(s => s.box[3]));
  }

  const padding = 50;
  const deltaX = (maxX - minX) || 1;
  const deltaY = (maxY - minY) || 1;

  const scaleX = (width - padding * 2) / deltaX;
  const scaleY = (height - padding * 2) / deltaY;

  return (
    <div className="glass-panel p-6 border relative h-full flex flex-col">
      <div className="flex justify-between items-center mb-4">
        <div className="flex items-center gap-2">
          <Layout className="w-5 h-5 text-indigo-400" />
          <h3 className="text-lg font-semibold text-white">Dynamic Floor Visualization</h3>
        </div>
        <div className="flex gap-4 text-xs font-semibold">
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" /> Occupied</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" /> Vacant</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" /> Uncertain</span>
        </div>
      </div>

      {/* SVG Canvas Map Area */}
      <div className="flex-1 bg-zinc-950/60 border border-zinc-900 rounded-xl overflow-hidden flex items-center justify-center p-4 relative min-h-[300px]">
        {seats.length === 0 ? (
          <div className="text-center text-zinc-500 text-sm flex flex-col items-center gap-2">
            <Info className="w-8 h-8 text-zinc-600 animate-spin" />
            <p>Waiting for active camera feed to initialize floor map...</p>
          </div>
        ) : (
          <svg 
            viewBox={`0 0 ${width} ${height}`} 
            className="w-full h-auto max-h-[380px]"
          >
            {/* Office Zone boundaries */}
            <rect 
              x={10} 
              y={10} 
              width={width - 20} 
              height={height - 20} 
              rx={12} 
              fill="none" 
              stroke="rgba(255,255,255,0.03)" 
              strokeWidth={3} 
              strokeDasharray="10, 8"
            />
            <text 
              x={30} 
              y={40} 
              fill="rgba(255,255,255,0.12)" 
              fontSize="13" 
              fontWeight="bold" 
              letterSpacing="2"
            >
              WORKSPACE SEAT LAYOUT (ZONE A)
            </text>

            {/* Render dynamically detected seat maps */}
            {seats.map((seat) => {
              const [x1, y1, x2, y2] = seat.box;
              
              // Map detected coordinates to our SVG coordinate system
              const mappedX = padding + (x1 - minX) * scaleX;
              const mappedY = padding + (y1 - minY) * scaleY;
              const seatW = Math.max(50, (x2 - x1) * scaleX);
              const seatH = Math.max(50, (y2 - y1) * scaleY);

              const isOccupied = seat.status === 'Occupied';
              const isSelected = selectedSeatId === seat.seat_id;

              // Color determination
              const fillColor = isOccupied ? 'rgba(16, 185, 129, 0.05)' : 'rgba(239, 68, 68, 0.05)';
              const strokeColor = isOccupied ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)';
              const activeStroke = isSelected 
                ? 'stroke-indigo-400 stroke-[3px] filter drop-shadow-[0_0_6px_rgba(99,102,241,0.5)]' 
                : 'stroke-1';

              return (
                <g 
                  key={seat.seat_id} 
                  onClick={() => onSelectSeat(seat.seat_id)}
                  className="cursor-pointer group"
                >
                  {/* Desk Outline */}
                  <rect
                    x={mappedX - 5}
                    y={mappedY - 5}
                    width={seatW + 10}
                    height={seatH + 10}
                    rx={6}
                    fill="none"
                    stroke="rgba(255,255,255,0.02)"
                    strokeWidth={1}
                    className="group-hover:stroke-zinc-800 transition-colors"
                  />
                  
                  {/* Seat Node */}
                  <rect
                    x={mappedX}
                    y={mappedY}
                    width={seatW}
                    height={seatH}
                    rx={8}
                    fill={fillColor}
                    stroke={strokeColor}
                    className={`transition-all duration-300 ${activeStroke} group-hover:fill-zinc-800/40`}
                  />

                  {/* Icon details inside seat */}
                  {isOccupied && (
                    <circle 
                      cx={mappedX + seatW / 2} 
                      cy={mappedY + seatH / 2} 
                      r={10} 
                      fill="rgba(16, 185, 129, 0.2)" 
                      className="animate-ping"
                    />
                  )}

                  {/* Seat Label */}
                  <text
                    x={mappedX + seatW / 2}
                    y={mappedY + seatH / 2 + 5}
                    fill="#fff"
                    fontSize="11"
                    fontWeight="bold"
                    textAnchor="middle"
                    className="pointer-events-none group-hover:fill-indigo-300 font-mono tracking-tighter"
                  >
                    {seat.seat_id}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>
      <div className="mt-3 text-xs text-zinc-500 text-center flex items-center justify-center gap-1.5">
        <User className="w-3.5 h-3.5" /> Click any seat rectangle to load utilization reports, WFH forecast, and occupancy metrics.
      </div>
    </div>
  );
}
