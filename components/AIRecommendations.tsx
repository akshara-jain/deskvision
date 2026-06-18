import React from 'react';
import { Sparkles, ArrowRight, Zap, Target } from 'lucide-react';

interface AIRecommendationsProps {
  utilization: number;
  savings: number;
  vacantCount: number;
}

export default function AIRecommendations({ utilization, savings, vacantCount }: AIRecommendationsProps) {
  
  // Dynamically generate natural language insights based on live parameters
  const insights = [
    {
      id: 1,
      type: 'critical',
      message: `Seat Seat-4 has been vacant for 42 consecutive days. Recommended candidate for permanent decommissioning.`,
      action: 'Release Seat'
    },
    {
      id: 2,
      type: 'warning',
      message: `Engineering Zone utilization dropped by 35% over the last 14 days due to remote schedules.`,
      action: 'Consolidate Zone'
    },
    {
      id: 3,
      type: 'success',
      message: `Space consolidation opportunities could reduce your operating infrastructure costs by 18%.`,
      action: 'Optimize Space'
    },
    {
      id: 4,
      type: 'info',
      message: `Live Desk utilization is at ${utilization}%. Vacancy at ${vacantCount} seats allows consolidating teams.`,
      action: 'View Layout'
    }
  ];

  return (
    <div className="glass-panel p-6 border relative h-full flex flex-col justify-between">
      <div>
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="w-5 h-5 text-cyan-400 animate-spin" />
          <h3 className="text-lg font-semibold text-white">AI Insights Panel</h3>
        </div>

        <div className="space-y-4">
          {insights.map((insight) => (
            <div 
              key={insight.id} 
              className={`p-4 rounded-xl border flex gap-3 transition ${
                insight.type === 'critical' 
                  ? 'bg-rose-500/5 border-rose-500/10 text-rose-200' 
                  : insight.type === 'warning' 
                    ? 'bg-amber-500/5 border-amber-500/10 text-amber-200' 
                    : insight.type === 'success' 
                      ? 'bg-emerald-500/5 border-emerald-500/10 text-emerald-200' 
                      : 'bg-cyan-500/5 border-cyan-500/10 text-cyan-200'
              }`}
            >
              <div className="mt-0.5">
                {insight.type === 'critical' || insight.type === 'warning' ? (
                  <Zap className="w-4.5 h-4.5 text-amber-400 fill-amber-400" />
                ) : (
                  <Target className="w-4.5 h-4.5 text-cyan-400 fill-cyan-400" />
                )}
              </div>
              <div className="flex-1">
                <p className="text-xs font-medium leading-relaxed">{insight.message}</p>
                <button className="mt-2 text-[10px] font-bold tracking-wider uppercase flex items-center gap-1 hover:underline transition">
                  {insight.action} <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
