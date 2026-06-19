import React from 'react';
import { 
  LayoutDashboard, 
  Radio, 
  Map, 
  BarChart3, 
  DoorOpen, 
  Home, 
  Sparkles, 
  FileText, 
  Settings 
} from 'lucide-react';

interface SidebarProps {
  activeTab?: string;
  onTabSelect?: (tab: string) => void;
}

export default function Sidebar({ activeTab = 'Dashboard', onTabSelect }: SidebarProps) {
  const menuItems = [
    { name: 'Dashboard', icon: LayoutDashboard },
    { name: 'Occupancy Monitoring', icon: Radio },
    { name: 'Heatmaps', icon: Map },
    { name: 'Workspace Analytics', icon: BarChart3 },
    { name: 'Meeting Rooms', icon: DoorOpen },
    { name: 'WFH Management', icon: Home },
    { name: 'AI Recommendations', icon: Sparkles },
  ];

  const adminItems = [
    { name: 'Reports', icon: FileText },
    { name: 'Settings', icon: Settings },
  ];

  return (
    <aside className="w-64 bg-white border-r border-slate-100 flex flex-col justify-between h-screen sticky top-0 font-sans z-10">
      <div className="flex flex-col pt-6">
        {/* Branding header */}
        <div className="px-6 mb-8">
          <h1 className="text-xl font-bold tracking-tight text-[#083CA7]">
            Workplace Intel
          </h1>
          <p className="text-[11px] text-slate-400 font-medium tracking-wide">
            Enterprise Analytics
          </p>
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1 px-3">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.name;
            return (
              <a
                key={item.name}
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  if (onTabSelect) onTabSelect(item.name);
                }}
                className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-semibold transition-all group relative ${
                  isActive
                    ? 'bg-[#E8EEFA] text-[#083CA7]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-[#083CA7]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 transition-colors ${
                    isActive ? 'text-[#083CA7]' : 'text-slate-400 group-hover:text-[#083CA7]'
                  }`} />
                  <span>{item.name}</span>
                </div>
                {isActive && (
                  <div className="w-1.5 h-6 bg-[#083CA7] rounded-r absolute right-0" />
                )}
              </a>
            );
          })}

          {/* Administration Header */}
          <div className="pt-6 pb-2 px-3">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Administration
            </span>
          </div>

          {adminItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.name;
            return (
              <a
                key={item.name}
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  if (onTabSelect) onTabSelect(item.name);
                }}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all group relative ${
                  isActive
                    ? 'bg-[#E8EEFA] text-[#083CA7]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-[#083CA7]'
                }`}
              >
                <Icon className={`w-4 h-4 transition-colors ${
                  isActive ? 'text-[#083CA7]' : 'text-slate-400 group-hover:text-[#083CA7]'
                }`} />
                <span>{item.name}</span>
              </a>
            );
          })}
        </nav>
      </div>

      {/* User profile footer section */}
      <div className="p-4 border-t border-slate-100 flex items-center gap-3 bg-white">
        <div className="w-10 h-10 rounded-full overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
          {/* Avatar mockup using simple letters or placeholder image */}
          <img src="/alex-rivera.png" alt="Alex Rivera" className="w-full h-full object-cover" />
        </div>
        <div className="overflow-hidden">
          <h4 className="text-sm font-bold text-slate-800 leading-tight truncate">
            Alex Rivera
          </h4>
          <p className="text-[11px] text-slate-500 font-medium truncate">
            Operations Director
          </p>
        </div>
      </div>
    </aside>
  );
}
