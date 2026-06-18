import React, { useState } from 'react';

interface Zone {
  id: string;
  name: string;
  capacity: number;
  status: 'Low' | 'Med' | 'High';
  rects: { x: number; y: number; w: number; h: number }[];
}

export default function OccupancyHeatmap() {
  const [hoveredZone, setHoveredZone] = useState<Zone | null>(null);

  const zones: Zone[] = [
    {
      id: 'z1',
      name: 'Zone 1 (Reception)',
      capacity: 34,
      status: 'Low',
      rects: [{ x: 30, y: 30, w: 70, h: 90 }]
    },
    {
      id: 'z2',
      name: 'Zone 2 (Engineering)',
      capacity: 89,
      status: 'High',
      rects: [{ x: 110, y: 30, w: 100, h: 140 }]
    },
    {
      id: 'z3',
      name: 'Zone 3 (Marketing)',
      capacity: 62,
      status: 'Med',
      rects: [
        { x: 220, y: 30, w: 70, h: 50 },
        { x: 220, y: 90, w: 70, h: 80 }
      ]
    },
    {
      id: 'z7',
      name: 'Zone 7 (Operations)',
      capacity: 25,
      status: 'Low',
      rects: [{ x: 300, y: 30, w: 110, h: 90 }]
    },
    {
      id: 'z5',
      name: 'Zone 5 (Meeting Hub)',
      capacity: 88,
      status: 'High',
      rects: [{ x: 30, y: 130, w: 170, h: 90 }]
    },
    {
      id: 'z6',
      name: 'Zone 6 (Finance)',
      capacity: 18,
      status: 'Low',
      rects: [{ x: 210, y: 180, w: 80, h: 40 }]
    },
    {
      id: 'z4',
      name: 'Zone 4 (Cafeteria)',
      capacity: 94,
      status: 'Med',
      rects: [{ x: 300, y: 130, w: 110, h: 90 }]
    }
  ];

  const getColor = (status: 'Low' | 'Med' | 'High') => {
    switch (status) {
      case 'Low':
        return { fill: 'rgba(16, 185, 129, 0.25)', stroke: '#10B981' };
      case 'Med':
        return { fill: 'rgba(245, 158, 11, 0.25)', stroke: '#F59E0B' };
      case 'High':
        return { fill: 'rgba(239, 68, 68, 0.25)', stroke: '#EF4444' };
    }
  };

  return (
    <div className="glass-panel p-6 border relative h-full flex flex-col justify-between">
      <div>
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-lg font-bold text-slate-800">Occupancy Heatmap</h3>
          <div className="flex gap-4 text-xs font-semibold text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" /> Low
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" /> Med
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" /> High
            </span>
          </div>
        </div>

        {/* Heatmap Visual Floor Layout */}
        <div className="relative bg-slate-50 border border-slate-100 rounded-xl p-4 min-h-[260px] flex items-center justify-center overflow-visible">
          <svg viewBox="0 0 440 250" className="w-full h-auto max-h-[220px] overflow-visible">
            {zones.map((zone) => {
              const colors = getColor(zone.status);
              return (
                <g 
                  key={zone.id} 
                  className="cursor-pointer group"
                  onMouseEnter={() => setHoveredZone(zone)}
                  onMouseLeave={() => setHoveredZone(null)}
                >
                  {zone.rects.map((rect, idx) => (
                    <rect
                      key={idx}
                      x={rect.x}
                      y={rect.y}
                      width={rect.w}
                      height={rect.h}
                      rx={6}
                      fill={colors.fill}
                      stroke={colors.stroke}
                      strokeWidth={1.5}
                      className="transition-all duration-200 group-hover:stroke-2 group-hover:opacity-90"
                    />
                  ))}
                </g>
              );
            })}

            {/* Tooltip Card Overlay */}
            {(() => {
              const activeZone = hoveredZone || zones.find(z => z.id === 'z4');
              if (!activeZone) return null;
              
              // Tooltip target is the top-center of the first rect of the active zone
              const targetX = activeZone.rects[0].x + activeZone.rects[0].w / 2;
              const targetY = activeZone.rects[0].y;

              // Clamp tooltip X to prevent clipping on SVG edges (width of card is 140)
              const translateX = Math.max(5, Math.min(440 - 145, targetX - 70));
              const translateY = targetY - 72;

              // Offset of the tail relative to the card center
              const tailOffset = (targetX - 70) - translateX;
              const tailX = 70 + tailOffset;
              const tailPoints = `${tailX - 10},60 ${tailX},68 ${tailX + 10},60`;
              const innerTailPoints = `${tailX - 9},59 ${tailX},66 ${tailX + 9},59`;

              return (
                <g transform={`translate(${translateX}, ${translateY})`} className="pointer-events-none drop-shadow-md">
                  {/* Tooltip card background */}
                  <rect
                    width="140"
                    height="60"
                    rx="6"
                    fill="white"
                    stroke="#E2E8F0"
                    strokeWidth="1"
                  />
                  {/* Tooltip speech bubble tail */}
                  <polygon
                    points={tailPoints}
                    fill="white"
                    stroke="#E2E8F0"
                    strokeWidth="1"
                  />
                  <polygon
                    points={innerTailPoints}
                    fill="white"
                  />
                  
                  <text x="10" y="18" className="text-[10px] font-bold fill-slate-800 font-sans">
                    {activeZone.name}
                  </text>
                  <text x="10" y="32" className="text-[9px] font-semibold fill-slate-500 font-sans">
                    Current: {activeZone.capacity}% Capacity
                  </text>
                  <text 
                    x="10" 
                    y="46" 
                    className={`text-[9px] font-bold font-sans ${
                      activeZone.status === 'High' || activeZone.id === 'z4' 
                        ? 'fill-red-500' 
                        : activeZone.status === 'Med' 
                          ? 'fill-amber-500' 
                          : 'fill-emerald-500'
                    }`}
                  >
                    {activeZone.status === 'High' || activeZone.id === 'z4' ? 'Critical Level Reached' : 'Optimal Capacity'}
                  </text>
                </g>
              );
            })()}
          </svg>
        </div>
      </div>
    </div>
  );
}
