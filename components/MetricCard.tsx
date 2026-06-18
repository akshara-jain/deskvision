import React from 'react';
import { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  title: string;
  value: string | number;
  change?: string;
  isPositive?: boolean;
  icon: LucideIcon;
  glowColor?: 'cyan' | 'purple' | 'green' | 'red' | 'yellow';
}

export default function MetricCard({
  title,
  value,
  change,
  isPositive = true,
  icon: Icon,
  glowColor = 'cyan'
}: MetricCardProps) {
  
  const glowClasses = {
    cyan: 'glow-cyan border-cyan-500/10 text-cyan-400',
    purple: 'glow-purple border-indigo-500/15 text-indigo-400',
    green: 'glow-green border-emerald-500/10 text-emerald-400',
    red: 'glow-red border-rose-500/10 text-rose-400',
    yellow: 'glow-yellow border-amber-500/10 text-amber-400'
  };

  return (
    <div className={`glass-panel p-6 ${glowClasses[glowColor]} border relative overflow-hidden group`}>
      {/* Decorative gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-br from-white/[0.01] to-transparent pointer-events-none" />
      
      <div className="flex justify-between items-start">
        <div>
          <p className="text-sm font-medium text-zinc-400 mb-1">{title}</p>
          <h3 className="text-3xl font-bold font-mono tracking-tight text-white mb-2 group-hover:text-indigo-400 transition-colors">
            {value}
          </h3>
          {change && (
            <div className="flex items-center gap-1">
              <span className={`text-xs font-semibold ${isPositive ? 'text-emerald-400/95' : 'text-rose-400/95'}`}>
                {isPositive ? '↑' : '↓'} {change}
              </span>
              <span className="text-xs text-zinc-500">vs last week</span>
            </div>
          )}
        </div>
        <div className={`p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 group-hover:text-indigo-400 group-hover:border-indigo-500/20 group-hover:bg-zinc-900/50 transition-all duration-300`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
}
