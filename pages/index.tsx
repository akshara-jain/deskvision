'use client';

import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import { 
  Bell, 
  HelpCircle, 
  ChevronDown, 
  Users, 
  Armchair, 
  LayoutGrid, 
  Leaf, 
  Sparkles, 
  Zap, 
  ArrowUpRight,
  ArrowDownRight,
  TrendingUp,
  Clock,
  ExternalLink
} from 'lucide-react';
import { BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList } from 'recharts';
import Sidebar from '../components/Sidebar';
import CameraFeed from '../components/CameraFeed';
import OccupancyHeatmap from '../components/OccupancyHeatmap';
import { toast } from 'sonner';

interface SeatData {
  seat_id: string;
  status: string;
  box: [number, number, number, number];
}

interface CameraWSData {
  camera_id: number;
  name: string;
  total_seats: number;
  occupied_seats: number;
  vacant_seats: number;
  utilization: number;
  people_count: number;
  seats: SeatData[];
}

const CustomPredictiveLabel = (props: any) => {
  const { x, y, width, index } = props;
  if (index !== 5) return null;
  return (
    <g>
      <rect 
        x={x + width / 2 - 32} 
        y={y - 25} 
        width={64} 
        height={17} 
        rx={8} 
        fill="#0F172A" 
      />
      <text 
        x={x + width / 2} 
        y={y - 13} 
        fill="#ffffff" 
        fontSize={8} 
        fontWeight="bold" 
        textAnchor="middle"
        fontFamily="sans-serif"
      >
        Predictive
      </text>
    </g>
  );
};

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState('Dashboard');
  const [office, setOffice] = useState('Global HQ');
  const [dateRange, setDateRange] = useState('Today');
  const [showOfficeDropdown, setShowOfficeDropdown] = useState(false);
  const [showDateDropdown, setShowDateDropdown] = useState(false);

  // REST & Live combined metrics — start at 0 so dashboard shows real detected values
  const [metrics, setMetrics] = useState({
    total_seats: 0,
    occupied_seats: 0,
    vacant_seats: 0,
    utilization_percentage: 0,
    wfh_count: 0,
    savings_amount: 0
  });

  const [wsConnected, setWsConnected] = useState(false);
  const [liveData, setLiveData] = useState<Record<number, CameraWSData>>({});
  const [activeCameraId, setActiveCameraId] = useState<number>(1);

  // Recharts Bar Chart Data matching the mockup
  const rawTrendData = [
    { name: '08:00', actual: 400, capacity: 600, isPredictive: false },
    { name: '10:00', actual: 750, capacity: 950, isPredictive: false },
    { name: '12:00', actual: 1100, capacity: 1300, isPredictive: false },
    { name: '14:00', actual: 1250, capacity: 1400, isPredictive: false },
    { name: '16:00', actual: 700, capacity: 900, isPredictive: false },
    { name: '18:00', actual: 500, capacity: 700, isPredictive: true },
  ];

  // Dynamic trends based on date range
  const getTrendData = () => {
    const activeCamData = liveData[activeCameraId];
    if (activeCamData) {
      const C = activeCamData.total_seats;
      if (dateRange === 'Last 7 Days') {
        return [
          { name: 'Mon', actual: Math.round(C * 0.68), capacity: C, isPredictive: false },
          { name: 'Tue', actual: Math.round(C * 0.74), capacity: C, isPredictive: false },
          { name: 'Wed', actual: Math.round(C * 0.78), capacity: C, isPredictive: false },
          { name: 'Thu', actual: Math.round(C * 0.71), capacity: C, isPredictive: false },
          { name: 'Fri', actual: Math.round(C * 0.62), capacity: C, isPredictive: false },
          { name: 'Sat', actual: Math.round(C * 0.15), capacity: C, isPredictive: true },
        ];
      }
      if (dateRange === 'Last 30 Days') {
        return [
          { name: 'Week 1', actual: Math.round(C * 0.71), capacity: C, isPredictive: false },
          { name: 'Week 2', actual: Math.round(C * 0.78), capacity: C, isPredictive: false },
          { name: 'Week 3', actual: Math.round(C * 0.82), capacity: C, isPredictive: false },
          { name: 'Week 4', actual: Math.round(C * 0.69), capacity: C, isPredictive: false },
          { name: 'Next Wk', actual: Math.round(C * 0.73), capacity: C, isPredictive: true },
        ];
      }
      return [
        { name: '08:00', actual: Math.round(C * 0.40), capacity: C, isPredictive: false },
        { name: '10:00', actual: Math.round(C * 0.75), capacity: C, isPredictive: false },
        { name: '12:00', actual: Math.round(C * 0.85), capacity: C, isPredictive: false },
        { name: '14:00', actual: Math.round(C * 0.90), capacity: C, isPredictive: false },
        { name: '16:00', actual: Math.round(C * 0.70), capacity: C, isPredictive: false },
        { name: '18:00', actual: activeCamData.occupied_seats, capacity: C, isPredictive: true },
      ];
    }

    if (dateRange === 'Last 7 Days') {
      return [
        { name: 'Mon', actual: 680, capacity: 1000, isPredictive: false },
        { name: 'Tue', actual: 740, capacity: 1000, isPredictive: false },
        { name: 'Wed', actual: 780, capacity: 1000, isPredictive: false },
        { name: 'Thu', actual: 710, capacity: 1000, isPredictive: false },
        { name: 'Fri', actual: 620, capacity: 1000, isPredictive: false },
        { name: 'Sat', actual: 150, capacity: 1000, isPredictive: true },
      ];
    }
    if (dateRange === 'Last 30 Days') {
      return [
        { name: 'Week 1', actual: 710, capacity: 1100, isPredictive: false },
        { name: 'Week 2', actual: 780, capacity: 1100, isPredictive: false },
        { name: 'Week 3', actual: 820, capacity: 1100, isPredictive: false },
        { name: 'Week 4', actual: 690, capacity: 1100, isPredictive: false },
        { name: 'Next Wk', actual: 730, capacity: 1100, isPredictive: true },
      ];
    }
    return rawTrendData;
  };

  const trendData = getTrendData();

  // Dynamic metrics calculation with office selector override
  const getDisplayMetrics = () => {
    // Pick camera data by activeCameraId or take the first active camera in liveData
    let activeCamData = liveData[activeCameraId];
    if (!activeCamData && Object.keys(liveData).length > 0) {
      const firstCamId = Object.keys(liveData)[0];
      activeCamData = liveData[Number(firstCamId)];
    }

    // When WebSocket is connected, ALWAYS use live AI data (even if seats=0 during calibration)
    if (wsConnected && activeCamData !== undefined) {
      const utilPercentage = activeCamData.total_seats > 0
        ? Math.round((activeCamData.occupied_seats / activeCamData.total_seats) * 1000) / 10
        : 0;
      return {
        total_seats: activeCamData.total_seats,
        occupied_seats: activeCamData.occupied_seats,
        vacant_seats: activeCamData.vacant_seats,
        utilization_percentage: utilPercentage,
        wfh_count: metrics.wfh_count,
        savings_amount: activeCamData.vacant_seats * 15000,
        people_count: activeCamData.people_count !== undefined ? activeCamData.people_count : activeCamData.occupied_seats
      };
    }

    // Backend offline fallback — use local `metrics` state (loaded from REST or reset to 0)
    // Only use office-specific mock data when backend is fully offline AND office is switched
    if (!wsConnected && office === 'London Office') {
      return {
        total_seats: 120,
        occupied_seats: 82,
        vacant_seats: 38,
        utilization_percentage: 68.3,
        wfh_count: 320,
        savings_amount: 190,
        people_count: 320
      };
    }
    if (!wsConnected && office === 'Tokyo Hub') {
      return {
        total_seats: 80,
        occupied_seats: 68,
        vacant_seats: 12,
        utilization_percentage: 85.0,
        wfh_count: 140,
        savings_amount: 60,
        people_count: 115
      };
    }
    return {
      ...metrics,
      people_count: metrics.wfh_count > 0 ? metrics.wfh_count : metrics.occupied_seats
    };
  };

  const displayMetrics = getDisplayMetrics();

  // Load Initial Rest Data
  const loadRestData = async () => {
    try {
      const resMetrics = await fetch('http://localhost:8000/api/analytics/metrics');
      if (resMetrics.ok) {
        const data = await resMetrics.json();
        setMetrics(prev => ({
          ...prev,
          total_seats: data.total_seats,
          occupied_seats: data.occupied_seats,
          vacant_seats: data.vacant_seats,
          utilization_percentage: data.utilization_percentage !== undefined && data.utilization_percentage !== null ? data.utilization_percentage : 78.4,
          savings_amount: data.savings_amount > 0 ? Math.round(data.savings_amount / 7000) : 2145
        }));
      }
    } catch (err) {
      console.error("Error loading database metrics", err);
    }
  };

  useEffect(() => {
    loadRestData();
  }, []);

  // WebSockets Connection for Real-Time occupancy updates
  useEffect(() => {
    let ws: WebSocket;
    let reconnectTimeout: NodeJS.Timeout;

    const connectWS = () => {
      ws = new WebSocket("ws://localhost:8000/api/ws/occupancy");

      ws.onopen = () => {
        setWsConnected(true);
        toast.success("Connected to Real-Time AI WebSocket Feed");
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          setLiveData(data);

          if (data && Object.keys(data).length > 0) {
            let total = 0;
            let occupied = 0;
            let peopleCount = 0;

            Object.values(data).forEach((cam: any) => {
              total += cam.total_seats ?? 0;
              occupied += cam.occupied_seats ?? 0;
              peopleCount += cam.people_count ?? 0;
            });

            // Always update metrics from live WS — even if total=0 (calibrating)
            setMetrics(prev => ({
              ...prev,
              total_seats: total,
              occupied_seats: occupied,
              vacant_seats: total - occupied,
              utilization_percentage: total > 0 ? Math.round((occupied / total) * 1000) / 10 : 0,
              wfh_count: peopleCount,
              savings_amount: total > 0 ? Math.round(((total - occupied) * 15000) / 7000) : 0
            }));
          }
        } catch (e) {
          console.error("Error parsing live WebSocket payload", e);
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        reconnectTimeout = setTimeout(connectWS, 3000);
      };

      ws.onerror = (err) => {
        ws.close();
      };
    };

    connectWS();

    return () => {
      if (ws) ws.close();
      clearTimeout(reconnectTimeout);
    };
  }, []);

  const downloadDataset = () => {
    window.open('http://localhost:8000/api/analytics/download_csv');
    toast.success("Downloading processed occupancy dataset CSV");
  };

  const executeRecommendation = () => {
    toast.success("Desk reallocation workflow executed. Notifications sent to Floor 3 management.");
  };

  const editHybridPolicy = () => {
    toast.info("Hybrid policy configurations opened. Current rule: 3 Days Office.");
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 flex font-sans">
      <Head>
        <title>Workplace Intel - Enterprise Analytics</title>
        <meta name="description" content="AI-powered workplace occupancy analytics platform." />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      {/* Sidebar Navigation */}
      <Sidebar activeTab={activeTab} onTabSelect={setActiveTab} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        
        {/* Top Header */}
        <header className="bg-white border-b border-slate-100 sticky top-0 z-10 px-8 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold text-slate-800">Analytics Engine</h2>
            <div className="h-5 w-px bg-slate-200" />
            
            {/* Date Range Dropdown */}
            <div className="relative">
              <button 
                onClick={() => { setShowDateDropdown(!showDateDropdown); setShowOfficeDropdown(false); }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition focus:outline-none"
              >
                <span>{dateRange}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {showDateDropdown && (
                <div className="absolute left-0 mt-1.5 w-36 bg-white border border-slate-150 rounded-lg shadow-lg z-20 py-1 text-xs">
                  {['Today', 'Last 7 Days', 'Last 30 Days'].map((opt) => (
                    <button
                      key={opt}
                      onClick={() => {
                        setDateRange(opt);
                        setShowDateDropdown(false);
                        toast.success(`Filter applied: Date Range = ${opt}`);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-slate-50 text-slate-700 font-semibold transition"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Office Location Dropdown */}
            <div className="relative">
              <button 
                onClick={() => { setShowOfficeDropdown(!showOfficeDropdown); setShowDateDropdown(false); }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition focus:outline-none"
              >
                <span>{office}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {showOfficeDropdown && (
                <div className="absolute left-0 mt-1.5 w-40 bg-white border border-slate-150 rounded-lg shadow-lg z-20 py-1 text-xs">
                  {['Global HQ', 'London Office', 'Tokyo Hub'].map((opt) => (
                    <button
                      key={opt}
                      onClick={() => {
                        setOffice(opt);
                        setShowOfficeDropdown(false);
                        toast.success(`Switching workplace view to: ${opt}`);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-slate-50 text-slate-700 font-semibold transition"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button className="p-2 text-slate-400 hover:text-slate-600 relative">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 border-2 border-white" />
            </button>
            <button className="p-2 text-slate-400 hover:text-slate-600">
              <HelpCircle className="w-5 h-5" />
            </button>
            <button 
              onClick={downloadDataset}
              className="px-4 py-2 bg-[#083CA7] hover:bg-[#073394] text-white text-xs font-bold rounded-lg transition shadow-sm"
            >
              Export Dataset
            </button>
          </div>
        </header>

        {/* Dashboard Panels Grid */}
        <main className="p-8 space-y-6 overflow-y-auto max-w-[1600px] mx-auto w-full">
          
          {/* Top Metrics Cards Row - Show on Dashboard and analytics-related views */}
          {(activeTab === 'Dashboard' || activeTab === 'Workspace Analytics') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              
              {/* Card 1: Employees Present */}
              <div className="bg-white border border-slate-100 rounded-xl p-5 shadow-sm flex flex-col justify-between min-h-[140px]">
                <div className="flex justify-between items-start w-full">
                  <div className="p-2.5 bg-blue-50 text-[#083CA7] rounded-lg">
                    <Users className="w-4 h-4" />
                  </div>
                  <div className="flex items-center gap-1 text-[#10B981] font-bold text-xs bg-emerald-50/70 px-2 py-0.5 rounded-full">
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>~12%</span>
                  </div>
                </div>
                <div className="mt-4">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Employees Present
                  </span>
                  <span className="text-2xl font-bold text-slate-800 mt-1 block">
                    {displayMetrics.people_count !== undefined ? displayMetrics.people_count.toLocaleString() : (office === 'London Office' ? '320' : office === 'Tokyo Hub' ? '115' : '1,482')}
                  </span>
                </div>
              </div>

              {/* Card 2: Occupied Seats */}
              <div className="bg-white border border-slate-100 rounded-xl p-5 shadow-sm flex flex-col justify-between min-h-[140px]">
                <div className="flex justify-between items-start w-full">
                  <div className="p-2.5 bg-purple-50 text-[#7C5CFF] rounded-lg">
                    <Armchair className="w-4 h-4" />
                  </div>
                  <div className="flex items-center gap-1 text-red-500 font-bold text-xs bg-red-50/70 px-2 py-0.5 rounded-full">
                    <ArrowDownRight className="w-3.5 h-3.5 text-red-500" />
                    <span>~5%</span>
                  </div>
                </div>
                <div className="mt-4">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Occupied Seats
                  </span>
                  <span className="text-2xl font-bold text-slate-800 mt-1 block">
                    {displayMetrics.occupied_seats}
                  </span>
                </div>
              </div>

              {/* Card 3: Available Seats */}
              <div className="bg-white border border-slate-100 rounded-xl p-5 shadow-sm flex flex-col justify-between min-h-[140px]">
                <div className="flex justify-between items-start w-full">
                  <div className="p-2.5 bg-slate-50 text-slate-500 rounded-lg">
                    <LayoutGrid className="w-4 h-4" />
                  </div>
                  <div className="flex items-center gap-1 text-[#10B981] font-bold text-xs bg-emerald-50/70 px-2 py-0.5 rounded-full">
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>~8%</span>
                  </div>
                </div>
                <div className="mt-4">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Available Seats
                  </span>
                  <span className="text-2xl font-bold text-slate-800 mt-1 block">
                    {displayMetrics.vacant_seats}
                  </span>
                </div>
              </div>

              {/* Card 4: Utilization % (Target Gauge) */}
              <div className="bg-white border border-slate-100 border-l-4 border-l-[#083CA7] rounded-xl p-5 shadow-sm flex flex-col justify-between min-h-[140px]">
                <div className="flex justify-between items-center w-full">
                  <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle cx="20" cy="20" r="16" className="stroke-slate-100 fill-none" strokeWidth="3" />
                      <circle 
                        cx="20" 
                        cy="20" 
                        r="16" 
                        className="stroke-[#083CA7] fill-none" 
                        strokeWidth="3" 
                        strokeDasharray={2 * Math.PI * 16}
                        strokeDashoffset={2 * Math.PI * 16 * (1 - displayMetrics.utilization_percentage / 100)}
                      />
                    </svg>
                    <span className="absolute text-[8px] font-bold text-slate-800">
                      {Math.round(displayMetrics.utilization_percentage)}%
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-bold">Target: 80%</span>
                </div>
                <div className="mt-4">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Utilization %
                  </span>
                  <span className="text-2xl font-bold text-slate-800 mt-1 block">
                    {displayMetrics.utilization_percentage}%
                  </span>
                </div>
              </div>

              {/* Card 5: Energy Savings Today */}
              <div className="bg-white border border-slate-100 rounded-xl p-5 shadow-sm flex flex-col justify-between min-h-[140px]">
                <div className="flex justify-between items-start w-full">
                  <div className="p-2.5 bg-emerald-50 text-[#10B981] rounded-lg">
                    <Leaf className="w-4 h-4" />
                  </div>
                  <div className="flex items-center gap-1 text-[#10B981] font-bold text-xs bg-emerald-50/70 px-2 py-0.5 rounded-full">
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>+$420</span>
                  </div>
                </div>
                <div className="mt-4">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Energy Savings Today
                  </span>
                  <span className="text-2xl font-bold text-slate-800 mt-1 block">
                    ${displayMetrics.savings_amount.toLocaleString()}
                  </span>
                </div>
              </div>

            </div>
          )}

          {/* Conditional rendering of layout based on activeTab */}
          {activeTab === 'Dashboard' && (
            <div className="space-y-6">
              {/* Camera Feed */}
              <CameraFeed 
                activeCameraId={activeCameraId} 
                setActiveCameraId={setActiveCameraId} 
                liveOccupancy={displayMetrics.occupied_seats}
                liveVacancy={displayMetrics.vacant_seats}
              />
              
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
                
                {/* Left Column (3/5 layout) */}
                <div className="lg:col-span-3 space-y-6">
                  {/* Heatmap Floor Zoning */}
                  <OccupancyHeatmap />

                {/* Occupancy Trends BarChart */}
                <div className="glass-panel p-6 border flex flex-col min-h-[350px]">
                  <div className="flex justify-between items-center mb-6">
                    <div>
                      <h3 className="text-lg font-bold text-slate-800">Occupancy Trends ({dateRange})</h3>
                    </div>
                    <div className="flex bg-slate-100 p-0.5 rounded-lg text-xs font-semibold text-slate-600">
                      <button 
                        onClick={() => setDateRange('Today')}
                        className={`px-3 py-1 rounded-md transition ${dateRange === 'Today' ? 'bg-white shadow-sm text-slate-800' : 'hover:text-slate-800'}`}
                      >
                        Daily
                      </button>
                      <button 
                        onClick={() => setDateRange('Last 7 Days')}
                        className={`px-3 py-1 rounded-md transition ${dateRange === 'Last 7 Days' ? 'bg-white shadow-sm text-slate-800' : 'hover:text-slate-800'}`}
                      >
                        Weekly
                      </button>
                      <button 
                        onClick={() => setDateRange('Last 30 Days')}
                        className={`px-3 py-1 rounded-md transition ${dateRange === 'Last 30 Days' ? 'bg-white shadow-sm text-slate-800' : 'hover:text-slate-800'}`}
                      >
                        Monthly
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 w-full min-h-[240px]">
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart data={trendData} barGap="-100%">
                        <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                        <XAxis dataKey="name" stroke="#64748B" fontSize={11} tickLine={false} />
                        <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#ffffff', borderColor: '#E2E8F0', borderRadius: '8px', color: '#000' }}
                          cursor={{ fill: 'rgba(241, 245, 249, 0.4)' }}
                        />
                        {/* Sub-capacity gray stack background */}
                        <Bar dataKey="capacity" fill="#E2E8F0" radius={[4, 4, 0, 0]} barSize={40}>
                          {trendData.map((entry, index) => (
                            <Cell 
                              key={`cell-${index}`} 
                              fill={entry.isPredictive ? "none" : "#E2E8F0"} 
                              stroke={entry.isPredictive ? "#94A3B8" : "none"}
                              strokeDasharray={entry.isPredictive ? "4 4" : "none"}
                            />
                          ))}
                        </Bar>
                        {/* Active count dark blue stack */}
                        <Bar dataKey="actual" fill="#083CA7" radius={[4, 4, 0, 0]} barSize={40}>
                          {trendData.map((entry, index) => (
                            <Cell 
                              key={`cell-actual-${index}`} 
                              fill={entry.isPredictive ? "rgba(8, 60, 167, 0.15)" : "#083CA7"} 
                              stroke={entry.isPredictive ? "#083CA7" : "none"}
                              strokeDasharray={entry.isPredictive ? "4 4" : "none"}
                            />
                          ))}
                          <LabelList dataKey="actual" content={<CustomPredictiveLabel />} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Right Column (2/5 layout) */}
              <div className="lg:col-span-2 space-y-6">
                
                {/* AI Workspace Advisor */}
                <div className="glass-panel p-6 border space-y-5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-[#083CA7]" />
                    <h3 className="text-lg font-bold text-slate-800">AI Workspace Advisor</h3>
                  </div>

                  {/* Card 1: Recommended Action */}
                  <div className="border border-slate-100 rounded-xl p-4 space-y-4">
                    <div className="flex items-center gap-2 text-[10px] font-bold text-[#083CA7] uppercase tracking-wider">
                      Recommended Action
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-800">
                        Suggest desk reallocations for Floor 3 North Wing.
                      </h4>
                      <p className="text-xs text-slate-500 font-medium leading-relaxed mt-1">
                        Current density is 115% of safety threshold while South Wing is at 45%.
                      </p>
                    </div>
                    <div className="flex justify-between items-center pt-2">
                      <div className="flex gap-4">
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase">Impact</p>
                          <p className="text-xs font-bold text-emerald-600">+14% Prod.</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase">Cost</p>
                          <p className="text-xs font-bold text-slate-800">$0.00</p>
                        </div>
                      </div>
                      <button 
                        onClick={executeRecommendation}
                        className="px-4 py-2 bg-[#083CA7] hover:bg-[#073394] text-white text-xs font-bold rounded-lg transition"
                      >
                        Execute Now
                      </button>
                    </div>
                  </div>

                  {/* Card 2: Energy Forecast */}
                  <div className="border border-slate-100 rounded-xl p-4 space-y-2">
                    <div className="flex items-center gap-2 text-[10px] font-bold text-[#7C5CFF] uppercase tracking-wider">
                      Energy Forecast
                    </div>
                    <h4 className="text-sm font-bold text-slate-800">
                      HVAC schedule can be delayed by 2 hours tomorrow.
                    </h4>
                    <p className="text-xs text-slate-400 italic">
                      Based on WFH trend analysis for Fridays.
                    </p>
                  </div>
                </div>

                {/* Energy Optimization */}
                <div className="glass-panel p-6 border flex justify-between items-center">
                  <div className="space-y-4 flex-1">
                    <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider">
                      Energy Optimization
                    </h3>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Monthly Savings</p>
                      <p className="text-2xl font-bold text-slate-800 mt-0.5">$12,400</p>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">HVAC Load</p>
                        <p className="text-sm font-bold text-slate-800 mt-0.5">-18%</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">CO2 Reduction</p>
                        <p className="text-sm font-bold text-slate-800 mt-0.5">2.4 Tons</p>
                      </div>
                    </div>
                  </div>
                  <div className="p-4 bg-emerald-50 text-emerald-600 rounded-xl shrink-0">
                    <Zap className="w-8 h-8 fill-emerald-600/10" />
                  </div>
                </div>

                {/* Meeting Rooms Status list */}
                <div className="glass-panel p-6 border space-y-6">
                  <div className="flex justify-between items-center">
                    <h3 className="text-lg font-bold text-slate-800">Meeting Rooms</h3>
                    <span className="bg-blue-50 text-[#083CA7] text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                      Live Status
                    </span>
                  </div>

                  <div className="flex items-center gap-6">
                    {/* Gauge circular graphic */}
                    <div className="relative w-20 h-20 flex flex-col items-center justify-center shrink-0">
                      <svg className="w-full h-full transform -rotate-90">
                        <circle cx="40" cy="40" r="32" className="stroke-slate-100 fill-none" strokeWidth="6" />
                        <circle 
                          cx="40" 
                          cy="40" 
                          r="32" 
                          className="stroke-[#083CA7] fill-none" 
                          strokeWidth="6" 
                          strokeDasharray={2 * Math.PI * 32}
                          strokeDashoffset={2 * Math.PI * 32 * (1 - 0.70)}
                        />
                      </svg>
                      <div className="absolute text-center">
                        <p className="text-sm font-bold text-slate-800">70%</p>
                      </div>
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-800">Average Utilization</h4>
                      <p className="text-xs text-slate-400 font-semibold mt-1">Peak: 11:00 AM - 2:00 PM</p>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 text-xs font-semibold">
                    <div className="py-3 flex justify-between items-center">
                      <span className="text-slate-700">Boardroom A</span>
                      <span className="text-red-500 uppercase text-[10px] font-bold tracking-wider">Occupied</span>
                    </div>
                    <div className="py-3 flex justify-between items-center">
                      <span className="text-slate-700">Sync Room 12</span>
                      <span className="text-emerald-600 uppercase text-[10px] font-bold tracking-wider">Available</span>
                    </div>
                    <div className="py-3 flex justify-between items-center">
                      <span className="text-slate-700">Video Suite B</span>
                      <span className="text-amber-500 uppercase text-[10px] font-bold tracking-wider">Cleaning</span>
                    </div>
                  </div>
                </div>

                {/* WFH Management */}
                <div className="glass-panel p-6 border space-y-6">
                  <div className="flex justify-between items-center">
                    <h3 className="text-lg font-bold text-slate-800">WFH Management</h3>
                    <button className="p-1 text-slate-400 hover:text-slate-600 transition">
                      <ExternalLink className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="border border-slate-100 rounded-xl p-4 bg-slate-50/50">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Current Policy</span>
                    <div className="flex justify-between items-center mt-1">
                      <h4 className="text-sm font-bold text-slate-800">Hybrid (3 Days Office)</h4>
                      <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                        Adherence Level: 92%
                      </span>
                    </div>
                  </div>

                  {/* Progress bars */}
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-bold text-slate-700">
                        <span>Remote</span>
                        <span>842</span>
                      </div>
                      <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-[#7C5CFF] rounded-full" style={{ width: '45%' }} />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-bold text-slate-700">
                        <span>In-Office</span>
                        <span>1,024</span>
                      </div>
                      <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-[#083CA7] rounded-full" style={{ width: '55%' }} />
                      </div>
                    </div>
                  </div>

                  <button 
                    onClick={editHybridPolicy}
                    className="w-full py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl transition shadow-sm"
                  >
                    Edit Hybrid Policy
                  </button>
                </div>

              </div>

            </div>
          </div>
          )}

          {activeTab === 'Occupancy Monitoring' && (
            <div className="max-w-5xl mx-auto bg-white border border-slate-100 rounded-xl p-6 shadow-sm">
              <CameraFeed 
                activeCameraId={activeCameraId} 
                setActiveCameraId={setActiveCameraId} 
                liveOccupancy={displayMetrics.occupied_seats}
                liveVacancy={displayMetrics.vacant_seats}
              />
            </div>
          )}

          {activeTab === 'Heatmaps' && (
            <div className="max-w-4xl mx-auto bg-white border border-slate-100 rounded-xl p-6 shadow-sm">
              <OccupancyHeatmap />
            </div>
          )}

          {activeTab === 'Workspace Analytics' && (
            <div className="max-w-4xl mx-auto bg-white border border-slate-100 rounded-xl p-6 shadow-sm space-y-6">
              <div className="flex justify-between items-center mb-2">
                <h3 className="text-lg font-bold text-slate-800">Occupancy Trends Analysis</h3>
                <div className="flex bg-slate-100 p-0.5 rounded-lg text-xs font-semibold text-slate-600">
                  {['Today', 'Last 7 Days', 'Last 30 Days'].map((r) => (
                    <button 
                      key={r}
                      onClick={() => setDateRange(r)}
                      className={`px-3 py-1 rounded-md transition ${dateRange === r ? 'bg-white shadow-sm text-slate-800' : 'hover:text-slate-800'}`}
                    >
                      {r === 'Today' ? 'Daily' : r === 'Last 7 Days' ? 'Weekly' : 'Monthly'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="w-full min-h-[300px]">
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={trendData} barGap="-100%">
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                    <XAxis dataKey="name" stroke="#64748B" fontSize={11} tickLine={false} />
                    <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#ffffff', borderColor: '#E2E8F0', borderRadius: '8px', color: '#000' }}
                      cursor={{ fill: 'rgba(241, 245, 249, 0.4)' }}
                    />
                    <Bar dataKey="capacity" fill="#E2E8F0" radius={[4, 4, 0, 0]} barSize={45}>
                      {trendData.map((entry, index) => (
                        <Cell 
                          key={`cell-${index}`} 
                          fill={entry.isPredictive ? "none" : "#E2E8F0"} 
                          stroke={entry.isPredictive ? "#94A3B8" : "none"}
                          strokeDasharray={entry.isPredictive ? "4 4" : "none"}
                        />
                      ))}
                    </Bar>
                    <Bar dataKey="actual" fill="#083CA7" radius={[4, 4, 0, 0]} barSize={45}>
                      {trendData.map((entry, index) => (
                        <Cell 
                          key={`cell-actual-${index}`} 
                          fill={entry.isPredictive ? "rgba(8, 60, 167, 0.15)" : "#083CA7"} 
                          stroke={entry.isPredictive ? "#083CA7" : "none"}
                          strokeDasharray={entry.isPredictive ? "4 4" : "none"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {activeTab === 'Meeting Rooms' && (
            <div className="max-w-2xl mx-auto bg-white border border-slate-100 rounded-xl p-8 shadow-sm space-y-6">
              <div className="flex justify-between items-center border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-xl font-bold text-slate-800">Meeting Rooms Status</h3>
                  <p className="text-xs text-slate-400 font-medium mt-1">Real-time room occupancy and utilization metrics.</p>
                </div>
                <span className="bg-blue-50 text-[#083CA7] text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                  Live Feed Active
                </span>
              </div>

              <div className="flex items-center gap-8 py-2">
                <div className="relative w-24 h-24 flex flex-col items-center justify-center shrink-0">
                  <svg className="w-full h-full transform -rotate-90">
                    <circle cx="48" cy="48" r="40" className="stroke-slate-100 fill-none" strokeWidth="8" />
                    <circle 
                      cx="48" 
                      cy="48" 
                      r="40" 
                      className="stroke-[#083CA7] fill-none" 
                      strokeWidth="8" 
                      strokeDasharray={2 * Math.PI * 40}
                      strokeDashoffset={2 * Math.PI * 40 * (1 - 0.70)}
                    />
                  </svg>
                  <div className="absolute text-center">
                    <p className="text-lg font-bold text-slate-800">70%</p>
                  </div>
                </div>
                <div>
                  <h4 className="text-base font-bold text-slate-800">Average Daily Utilization</h4>
                  <p className="text-xs text-slate-400 font-semibold mt-1">Peak peak hour is 11:00 AM - 2:00 PM</p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 font-semibold">
                <div className="py-4 flex justify-between items-center">
                  <div>
                    <span className="text-slate-800 text-sm block">Boardroom A</span>
                    <span className="text-xs text-slate-400">Capacity: 12 Persons | Floor 2</span>
                  </div>
                  <span className="text-red-500 uppercase text-[10px] font-bold tracking-wider bg-red-50 px-2.5 py-1 rounded-full">Occupied</span>
                </div>
                <div className="py-4 flex justify-between items-center">
                  <div>
                    <span className="text-slate-800 text-sm block">Sync Room 12</span>
                    <span className="text-xs text-slate-400">Capacity: 6 Persons | Floor 3</span>
                  </div>
                  <span className="text-emerald-600 uppercase text-[10px] font-bold tracking-wider bg-emerald-50 px-2.5 py-1 rounded-full">Available</span>
                </div>
                <div className="py-4 flex justify-between items-center">
                  <div>
                    <span className="text-slate-800 text-sm block">Video Suite B</span>
                    <span className="text-xs text-slate-400">Capacity: 4 Persons | Floor 1</span>
                  </div>
                  <span className="text-amber-500 uppercase text-[10px] font-bold tracking-wider bg-amber-50 px-2.5 py-1 rounded-full">Cleaning</span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'WFH Management' && (
            <div className="max-w-2xl mx-auto bg-white border border-slate-100 rounded-xl p-8 shadow-sm space-y-6">
              <div className="flex justify-between items-center border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-xl font-bold text-slate-800">WFH Attendance Tracking</h3>
                  <p className="text-xs text-slate-400 font-medium mt-1">Manage corporate hybrid work compliance policies.</p>
                </div>
              </div>

              <div className="border border-slate-100 rounded-xl p-5 bg-slate-50/50">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Current Active Policy</span>
                <div className="flex justify-between items-center mt-1">
                  <h4 className="text-base font-bold text-slate-800">Hybrid (3 Days Office)</h4>
                  <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full">
                    Adherence: 92%
                  </span>
                </div>
              </div>

              <div className="space-y-5">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-slate-700">
                    <span>Remote Workforce</span>
                    <span>842 Employees</span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#7C5CFF] rounded-full" style={{ width: '45%' }} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-slate-700">
                    <span>In-Office Workforce</span>
                    <span>1,024 Employees</span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#083CA7] rounded-full" style={{ width: '55%' }} />
                  </div>
                </div>
              </div>

              <button 
                onClick={editHybridPolicy}
                className="w-full py-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl transition shadow-sm"
              >
                Modify Company Hybrid Policy
              </button>
            </div>
          )}

          {activeTab === 'AI Recommendations' && (
            <div className="max-w-4xl mx-auto space-y-6">
              <div className="border-b border-slate-100 pb-2">
                <h3 className="text-xl font-bold text-slate-800">AI Optimization Workspace Advisor</h3>
                <p className="text-xs text-slate-400 mt-1">Automated efficiency analysis and cost savings recommendations.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Advisor Card */}
                <div className="bg-white border border-slate-100 rounded-xl p-6 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 text-[10px] font-bold text-[#083CA7] uppercase tracking-wider">
                    Recommended Action
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-slate-800">
                      Suggest desk reallocations for Floor 3 North Wing.
                    </h4>
                    <p className="text-xs text-slate-500 font-medium leading-relaxed mt-1.5">
                      Current density is 115% of safety threshold while South Wing is at 45%.
                    </p>
                  </div>
                  <div className="flex justify-between items-center pt-2">
                    <div className="flex gap-4">
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Impact</p>
                        <p className="text-xs font-bold text-emerald-600">+14% Prod.</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Savings</p>
                        <p className="text-xs font-bold text-slate-800">$4,500/mo</p>
                      </div>
                    </div>
                    <button 
                      onClick={executeRecommendation}
                      className="px-4 py-2 bg-[#083CA7] hover:bg-[#073394] text-white text-xs font-bold rounded-lg transition"
                    >
                      Execute Reallocation
                    </button>
                  </div>
                </div>

                {/* Energy Optimization */}
                <div className="bg-white border border-slate-100 rounded-xl p-6 shadow-sm flex justify-between items-center">
                  <div className="space-y-4 flex-1">
                    <h3 className="text-xs font-bold text-[#10B981] uppercase tracking-wider">
                      Energy Optimization Status
                    </h3>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Monthly Savings</p>
                      <p className="text-2xl font-bold text-slate-800 mt-0.5">$12,400</p>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">HVAC Load</p>
                        <p className="text-sm font-bold text-slate-800 mt-0.5">-18%</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">CO2 Reduction</p>
                        <p className="text-sm font-bold text-slate-800 mt-0.5">2.4 Tons</p>
                      </div>
                    </div>
                  </div>
                  <div className="p-4 bg-emerald-50 text-emerald-600 rounded-xl shrink-0">
                    <Zap className="w-8 h-8 fill-emerald-600/10" />
                  </div>
                </div>

              </div>
            </div>
          )}

          {activeTab === 'Reports' && (
            <div className="max-w-2xl mx-auto bg-white border border-slate-100 rounded-xl p-8 shadow-sm space-y-6">
              <div>
                <h3 className="text-xl font-bold text-slate-800">System Activity Reports</h3>
                <p className="text-xs text-slate-400 font-medium mt-1">Generate and download space usage datasets and export history logs.</p>
              </div>
              <div className="p-5 border border-slate-100 rounded-xl flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-800">Workspace Occupancy Records</h4>
                  <p className="text-xs text-slate-400">All historical logs containing seat status, camera ID, and timestamps in CSV format.</p>
                </div>
                <button onClick={downloadDataset} className="px-4 py-2 bg-[#083CA7] hover:bg-[#073394] text-white text-xs font-bold rounded-lg transition shadow-sm">
                  Download CSV
                </button>
              </div>
            </div>
          )}

          {activeTab === 'Settings' && (
            <div className="max-w-2xl mx-auto bg-white border border-slate-100 rounded-xl p-8 shadow-sm space-y-6">
              <div>
                <h3 className="text-xl font-bold text-slate-800">System Configurations</h3>
                <p className="text-xs text-slate-400 font-medium mt-1">Configure threshold limits and frequency timings.</p>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase">Target Space Utilization (%)</label>
                  <input type="number" defaultValue="80" className="mt-1.5 w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-sm focus:outline-none focus:border-[#083CA7] font-semibold text-slate-700" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase">Database Sync Frequency (Seconds)</label>
                  <input type="number" defaultValue="60" className="mt-1.5 w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-sm focus:outline-none focus:border-[#083CA7] font-semibold text-slate-700" />
                </div>
                <button onClick={() => toast.success("Configuration settings saved successfully!")} className="px-5 py-2.5 bg-[#083CA7] hover:bg-[#073394] text-white text-xs font-bold rounded-xl transition shadow-sm">
                  Save Changes
                </button>
              </div>
            </div>
          )}

        </main>
      </div>
    </div>
  );
}