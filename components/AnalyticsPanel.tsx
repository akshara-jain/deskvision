import React from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';
import { BarChart3, TrendingUp, Clock, Percent } from 'lucide-react';

interface TrendItem {
  date: string;
  utilization: number;
}

interface AnalyticsPanelProps {
  trendData: TrendItem[];
  selectedSeatId: string | null;
  seatUtilization: number | null;
}

export default function AnalyticsPanel({ trendData, selectedSeatId, seatUtilization }: AnalyticsPanelProps) {
  
  // Simulated peak usage hourly data
  const peakHoursData = [
    { hour: '08:00', load: 15 },
    { hour: '10:00', load: 72 },
    { hour: '12:00', load: 88 },
    { hour: '14:00', load: 84 },
    { hour: '16:00', load: 68 },
    { hour: '18:00', load: 35 },
    { hour: '20:00', load: 10 }
  ];

  // Simulated dynamic history for the selected seat
  const seatHistoryData = [
    { name: 'W1', score: seatUtilization ? Math.max(10, seatUtilization - 15) : 45 },
    { name: 'W2', score: seatUtilization ? Math.max(20, seatUtilization - 5) : 58 },
    { name: 'W3', score: seatUtilization ? Math.min(100, seatUtilization + 10) : 75 },
    { name: 'W4', score: seatUtilization || 62 }
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      
      {/* Trends Graph */}
      <div className="glass-panel p-6 border flex flex-col">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-5 h-5 text-cyan-400" />
          <h3 className="text-lg font-semibold text-white">Daily Occupancy Trends</h3>
        </div>
        <div className="flex-1 min-h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
              <XAxis dataKey="date" stroke="#71717a" fontSize={12} />
              <YAxis domain={[0, 100]} stroke="#71717a" fontSize={12} />
              <Tooltip 
                contentStyle={{ backgroundColor: '#18181b', borderColor: 'rgba(255,255,255,0.08)', color: '#fff' }}
                formatter={(value: any) => [`${value}%`, 'Utilization']}
              />
              <Line 
                type="monotone" 
                dataKey="utilization" 
                stroke="url(#purpleCyanGrad)" 
                strokeWidth={4} 
                dot={{ r: 6, fill: '#22D3EE', strokeWidth: 0 }} 
                activeDot={{ r: 8 }}
              />
              <defs>
                <linearGradient id="purpleCyanGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#7C5CFF" />
                  <stop offset="100%" stopColor="#22D3EE" />
                </linearGradient>
              </defs>
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Hourly Peak Load Bar Graph / Seat Detail Panel */}
      <div className="glass-panel p-6 border flex flex-col">
        {selectedSeatId ? (
          // Render Detail Seat Analytics when selected
          <div className="flex flex-col h-full justify-between">
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-2">
                <Percent className="w-5 h-5 text-purple-400" />
                <h3 className="text-lg font-semibold text-white">Metrics for {selectedSeatId}</h3>
              </div>
              <span className={`px-2.5 py-0.5 rounded text-xs font-bold ${
                seatUtilization !== null && seatUtilization >= 50 
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                  : seatUtilization !== null && seatUtilization >= 20 
                    ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' 
                    : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
              }`}>
                {seatUtilization !== null && seatUtilization >= 50 ? 'Active desk' : seatUtilization !== null && seatUtilization >= 20 ? 'Hybrid desk' : 'Candidate for removal'}
              </span>
            </div>
            
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div className="bg-zinc-950/60 p-4 rounded-xl border border-zinc-900">
                <p className="text-zinc-500 text-xs font-medium">Avg. Utilization</p>
                <p className="text-2xl font-bold font-mono text-cyan-400">{seatUtilization !== null ? `${seatUtilization.toFixed(1)}%` : '74.2%'}</p>
              </div>
              <div className="bg-zinc-950/60 p-4 rounded-xl border border-zinc-900">
                <p className="text-zinc-500 text-xs font-medium">Peak Duration</p>
                <p className="text-2xl font-bold font-mono text-purple-400">4.8h/day</p>
              </div>
            </div>

            <div className="flex-1 min-h-[120px] w-full">
              <p className="text-xs text-zinc-400 mb-2 font-medium">Weekly Utilization History</p>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={seatHistoryData}>
                  <defs>
                    <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#7C5CFF" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#7C5CFF" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.02)" />
                  <XAxis dataKey="name" stroke="#71717a" fontSize={10} />
                  <YAxis domain={[0, 100]} stroke="#71717a" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#18181b', borderColor: 'rgba(255,255,255,0.08)', color: '#fff' }} />
                  <Area type="monotone" dataKey="score" stroke="#7C5CFF" fillOpacity={1} fill="url(#areaGrad)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : (
          // Render Peak Hours Load when no seat is selected
          <div className="flex flex-col h-full">
            <div className="flex items-center gap-2 mb-4">
              <Clock className="w-5 h-5 text-cyan-400" />
              <h3 className="text-lg font-semibold text-white">Peak Office Usage Hours</h3>
            </div>
            <div className="flex-1 min-h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={peakHoursData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
                  <XAxis dataKey="hour" stroke="#71717a" fontSize={12} />
                  <YAxis stroke="#71717a" fontSize={12} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#18181b', borderColor: 'rgba(255,255,255,0.08)', color: '#fff' }}
                    formatter={(value: any) => [`${value}%`, 'Office load']}
                  />
                  <Bar dataKey="load" fill="#22D3EE" radius={[4, 4, 0, 0]} className="hover:fill-purple-400 transition-colors" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
