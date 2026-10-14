import React, { useState, useEffect } from 'react';
import { Camera, Video, Upload, Play, Square, RefreshCw, Maximize2 } from 'lucide-react';
import { toast } from 'sonner';

interface CameraItem {
  id: number;
  name: string;
  source: string;
  is_active: boolean;
}

interface CameraFeedProps {
  activeCameraId?: number;
  setActiveCameraId?: (id: number) => void;
  liveOccupancy?: number;
  liveVacancy?: number;
}

export default function CameraFeed({
  activeCameraId,
  setActiveCameraId,
  liveOccupancy = 142,
  liveVacancy = 28
}: CameraFeedProps) {
  const [cameras, setCameras] = useState<CameraItem[]>([]);
  const [selectedCam, setSelectedCam] = useState<CameraItem | null>(null);
  const [modelType, setModelType] = useState<'nano' | 'custom'>('nano');
  const [isPlaying, setIsPlaying] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fps, setFps] = useState(25);
  const [feedError, setFeedError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  // Load cameras
  const loadCameras = async () => {
    try {
      const res = await fetch('http://localhost:8000/api/cameras');
      if (res.ok) {
        const data = await res.json();
        setCameras(data);
        if (data.length > 0 && !selectedCam) {
          const active = data.find((c: CameraItem) => c.is_active) || data[0];
          setSelectedCam(active);
          setIsPlaying(active.is_active);
          if (setActiveCameraId) {
            setActiveCameraId(active.id);
          }
        }
      } else {
        throw new Error("API response was not OK");
      }
    } catch (err) {
      console.error("Failed to load cameras", err);
      // Fallback mock cameras if backend is not running
      const mockCams = [
        { id: 1, name: "CCTV Feed 1 (Webcam)", source: "0", is_active: true },
        { id: 2, name: "CCTV Feed 2 (Workspace A)", source: "./ml-engine/Test.mp4", is_active: false }
      ];
      setCameras(mockCams);
      if (!selectedCam) {
        setSelectedCam(mockCams[0]);
        setIsPlaying(true);
      }
    }
  };

  useEffect(() => {
    loadCameras();
    const interval = setInterval(() => {
      if (isPlaying && !feedError) {
        setFps(Math.round(23 + Math.random() * 3));
      } else {
        setFps(0);
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [isPlaying, feedError]);

  useEffect(() => {
    if (activeCameraId && cameras.length > 0) {
      const cam = cameras.find(c => c.id === activeCameraId);
      if (cam) {
        setSelectedCam(cam);
        setIsPlaying(cam.is_active);
      }
    }
  }, [activeCameraId, cameras]);

  const toggleStream = async (start: boolean, specificModel = modelType) => {
    if (!selectedCam) return;
    const url = start
      ? `http://localhost:8000/api/cameras/start/${selectedCam.id}?model_type=${specificModel}`
      : `http://localhost:8000/api/cameras/stop/${selectedCam.id}`;

    try {
      const res = await fetch(url, { method: 'POST' });
      if (res.ok) {
        setIsPlaying(start);
        setFeedError(false);
        toast.success(`Camera stream ${start ? 'started' : 'stopped'} successfully`);
        loadCameras();
      } else {
        toast.error("Failed to update camera status");
      }
    } catch (err) {
      toast.error("Network connection error");
    }
  };

  const handleModelChange = async (newModel: 'nano' | 'custom') => {
    setModelType(newModel);
    if (isPlaying && selectedCam) {
      try {
        toast.info(`Restarting feed with ${newModel === 'nano' ? 'YOLOv8 Nano' : 'Custom Trained Model'}...`);
        await fetch(`http://localhost:8000/api/cameras/stop/${selectedCam.id}`, { method: 'POST' });
        const res = await fetch(`http://localhost:8000/api/cameras/start/${selectedCam.id}?model_type=${newModel}`, {
          method: 'POST'
        });
        if (res.ok) {
          setFeedError(false);
          toast.success(`Switched model to ${newModel === 'nano' ? 'YOLOv8 Nano' : 'Custom Trained Model'}`);
          loadCameras();
        } else {
          toast.error("Failed to swap model");
        }
      } catch (err) {
        toast.error("Connection error swapping model");
      }
    } else {
      toast.success(`Active AI model selected: ${newModel === 'nano' ? 'YOLOv8 Nano' : 'Custom Trained Model'}`);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);
    formData.append("name", file.name.split('.')[0] || "CCTV Upload");
    formData.append("model_type", modelType);

    setUploading(true);
    try {
      const res = await fetch('http://localhost:8000/api/cameras/upload', {
        method: 'POST',
        body: formData
      });
      if (res.ok) {
        const data = await res.json();
        toast.success("CCTV video uploaded and initialized!");
        loadCameras();
        if (setActiveCameraId) {
          setActiveCameraId(data.camera_id);
        }
        setSelectedCam({
          id: data.camera_id,
          name: file.name.split('.')[0],
          source: data.file_path,
          is_active: true
        });
        setIsPlaying(true);
        setFeedError(false);
      } else {
        toast.error("Upload failed. Make sure file is an MP4 video.");
      }
    } catch (err) {
      toast.error("Error uploading CCTV file");
    } finally {
      setUploading(false);
    }
  };

  const handleFeedError = () => {
    setFeedError(true);
    setTimeout(() => {
      setFeedError(false);
      setRetryCount(prev => prev + 1);
    }, 2000);
  };

  const currentStreamUrl = selectedCam && isPlaying
    ? `http://localhost:8000/api/cctv/${selectedCam.id}/stream?t=${Date.now()}&retry=${retryCount}`
    : '';

  const runDiagnostic = async () => {
    if (!selectedCam) {
      toast.error("No active camera selected for diagnostics");
      return;
    }

    toast.info("Running AI System Diagnostics...");
    try {
      const res = await fetch(`http://localhost:8000/api/cameras/diagnostic/${selectedCam.id}`, {
        method: 'POST'
      });
      if (res.ok) {
        const data = await res.json();
        toast.success(
          <div className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700">
            <span className="font-bold text-emerald-600 text-xs">AI Diagnostics Success!</span>
            <span>ðŸ–¥ï¸ Hardware Accelerator: <span className="text-slate-900">{data.device}</span> ({data.cuda_available ? 'CUDA Active' : 'CPU Mode'})</span>
            <span>ðŸ§  Model: <span className="text-slate-900">YOLOv8 {data.model_type}</span> (PyTorch {data.pytorch_version})</span>
            <span>ðŸ”„ Calibration: Reset {data.deleted_seats_count} saved seat nodes</span>
            <span className="text-[10px] text-slate-500 italic mt-1">Status: Resetting spatial scan to recalibrate space...</span>
          </div>,
          { duration: 7000 }
        );
      } else {
        toast.error("Failed to run diagnostics on target camera");
      }
    } catch (err) {
      toast.error("Connection error running system diagnostics");
    }
  };

  return (
    <div className="glass-panel p-6 border relative flex flex-col h-full">
      {/* Title Header */}
      <div className="flex justify-between items-center mb-6">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse shrink-0" />
          <h3 className="text-lg font-bold text-slate-800">Live Occupancy Detection</h3>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={selectedCam?.id || ''}
            onChange={(e) => {
              const val = parseInt(e.target.value);
              const cam = cameras.find(c => c.id === val);
              if (cam) {
                setSelectedCam(cam);
                setIsPlaying(cam.is_active);
                setFeedError(false);
                if (setActiveCameraId) {
                  setActiveCameraId(val);
                }
              }
            }}
            className="bg-white border border-slate-200 text-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:border-[#083CA7] transition cursor-pointer"
          >
            {cameras.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <button className="p-1.5 hover:bg-slate-100 rounded text-slate-500 transition">
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="flex flex-col gap-6 flex-1">
        {/* Top Side: Video Stream (full width, 16:9 aspect ratio) */}
        <div className="w-full aspect-video bg-slate-950 rounded-xl overflow-hidden border border-slate-200 relative flex items-center justify-center">
          {/* Custom Stream Watermarks */}
          <div className="absolute top-3 left-3 z-10 flex gap-2">
            <span className="bg-black/70 backdrop-blur-sm px-2.5 py-1 rounded text-[10px] font-bold text-white tracking-wide">
              {selectedCam?.name || 'CAM_04_NORTH'}
            </span>
            <span className="bg-[#083CA7]/90 backdrop-blur-sm px-2.5 py-1 rounded text-[10px] font-bold text-white tracking-wide">
              ACTIVE AI
            </span>
          </div>

          {currentStreamUrl && !feedError ? (
            <img
              src={currentStreamUrl}
              alt="Live CCTV Feed"
              className="w-full h-full object-contain"
              onError={handleFeedError}
            />
          ) : (
            <div className="relative w-full h-full flex items-center justify-center">
              <img
                src="/office_cctv.png"
                alt="Mock CCTV Feed"
                className="w-full h-full object-contain"
              />
            </div>
          )}
        </div>

        {/* Bottom Side: Occupancy Metrics cards (horizontal row) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Detection Status */}
          <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 flex flex-col justify-between min-h-[90px]">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Detection Status
            </span>
            <span className="text-base font-bold text-emerald-600 mt-1">
              Optimized
            </span>
          </div>

          {/* Card 2: Current Floor Count */}
          <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 flex flex-col justify-between min-h-[90px]">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Current Floor Count
            </span>
            <span className="text-2xl font-bold text-slate-800 mt-1">
              {liveOccupancy}
            </span>
          </div>

          {/* Card 3: Est. Seat Availability */}
          <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 flex flex-col justify-between min-h-[90px]">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Est. Seat Availability
            </span>
            <span className="text-2xl font-bold text-slate-800 mt-1">
              {liveVacancy}
            </span>
          </div>

          {/* Purple Button */}
          <button
            onClick={runDiagnostic}
            className="w-full py-3 bg-[#7C5CFF] hover:bg-[#6849E2] text-white text-xs font-bold rounded-xl transition shadow-sm self-center h-fit"
          >
            Run Diagnostic
          </button>
        </div>
      </div>

      {/* Control Actions footer within card */}
      <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-3">
          <select
            value={modelType}
            onChange={(e) => handleModelChange(e.target.value as 'nano' | 'custom')}
            className="bg-white border border-slate-200 text-[#083CA7] font-bold rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#083CA7] transition cursor-pointer hover:bg-slate-50"
          >
            <option value="nano">âš¡ YOLOv8 Nano</option>
            <option value="custom">ðŸ§  Custom Trained</option>
          </select>
          <span className="text-xs font-mono text-slate-400 font-semibold bg-slate-50 px-2 py-1 rounded">FPS: {fps}</span>
        </div>

        <div className="flex items-center gap-3">
          {isPlaying ? (
            <button
              onClick={() => toggleStream(false)}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg transition shadow-sm cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-white" /> Stop Feed
            </button>
          ) : (
            <button
              onClick={() => toggleStream(true)}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-[#083CA7] hover:bg-[#073394] text-white text-xs font-bold rounded-lg transition shadow-sm cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-white" /> Start Feed
            </button>
          )}

          <label className="flex items-center gap-1.5 px-4 py-1.5 bg-white border border-slate-200 text-slate-600 hover:text-[#083CA7] hover:border-[#083CA7] text-xs font-bold rounded-lg cursor-pointer transition shadow-sm">
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? 'Analyzing...' : 'Upload MP4 Video'}</span>
            <input
              type="file"
              accept="video/mp4"
              onChange={handleFileUpload}
              className="hidden"
              disabled={uploading}
            />
          </label>
        </div>
      </div>
    </div>
  );
}
