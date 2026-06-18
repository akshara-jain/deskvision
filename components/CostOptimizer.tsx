import React from 'react';
import { DollarSign, Cpu, TrendingUp, UserCheck, ShieldAlert, Award } from 'lucide-react';

interface RecommendationItem {
  id: number;
  category: string;
  title: string;
  description: string;
  savings: number;
  confidence: number;
}

interface EmployeeItem {
  id: string;
  name: string;
  dept: string;
  mode: string;
  wfh_probability: number;
}

interface CostOptimizerProps {
  recommendations: RecommendationItem[];
  employees: EmployeeItem[];
}

export default function CostOptimizer({ recommendations, employees }: CostOptimizerProps) {
  
  // Filter high probability WFH candidates (prob > 75%)
  const wfhCandidates = employees
    .filter(emp => emp.mode === 'Office' && emp.wfh_probability > 0.6)
    .sort((a, b) => b.wfh_probability - a.wfh_probability)
    .slice(0, 4);

  // Total savings potential
  const totalSavingsPotential = recommendations.reduce((acc, curr) => acc + curr.savings, 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      
      {/* Cost Savings Recommendations */}
      <div className="glass-panel p-6 border flex flex-col justify-between">
        <div>
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-cyan-400" />
              <h3 className="text-lg font-semibold text-white">Cost Optimization Engine</h3>
            </div>
            <div className="text-right">
              <p className="text-zinc-500 text-xs font-semibold">ESTIMATED INFRA SAVINGS</p>
              <p className="text-xl font-bold font-mono text-emerald-400">₹{totalSavingsPotential.toLocaleString()}/mo</p>
            </div>
          </div>

          <div className="space-y-4">
            {recommendations.map((rec) => (
              <div key={rec.id} className="bg-zinc-950/60 p-4 rounded-xl border border-zinc-900 hover:border-zinc-800 transition">
                <div className="flex justify-between items-start gap-2 mb-1">
                  <h4 className="text-sm font-semibold text-zinc-200">{rec.title}</h4>
                  <span className="text-xs font-bold font-mono text-emerald-400">
                    +₹{rec.savings.toLocaleString()}/mo
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mb-2 leading-relaxed">{rec.description}</p>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-zinc-500 bg-zinc-900 px-2 py-0.5 rounded border border-zinc-800">
                    {rec.category} Engine
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-zinc-500 font-medium">Confidence:</span>
                    <span className="text-xs font-bold text-cyan-400">{Math.round(rec.confidence * 100)}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* WFH Intelligence Panel */}
      <div className="glass-panel p-6 border flex flex-col justify-between">
        <div>
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-purple-400" />
              <h3 className="text-lg font-semibold text-white">WFH Intelligence Forecast</h3>
            </div>
            <span className="text-[10px] uppercase font-bold bg-purple-500/10 text-purple-400 px-2.5 py-0.5 rounded border border-purple-500/20">
              AI Prediction Model
            </span>
          </div>
          
          <p className="text-xs text-zinc-500 mb-4 leading-relaxed">
            Analyzing desk vacancy patterns and attendance history to identify candidates suitable for a full transition to Work From Home.
          </p>

          <div className="space-y-3">
            {wfhCandidates.length === 0 ? (
              <div className="text-center py-6 text-zinc-600 text-xs font-medium">
                No high-probability WFH transitions predicted at this moment.
              </div>
            ) : (
              wfhCandidates.map((emp) => (
                <div key={emp.id} className="bg-zinc-950/40 p-3 rounded-lg border border-zinc-900/60 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-zinc-200">{emp.name}</p>
                    <p className="text-[10px] text-zinc-500">{emp.dept} | ID: {emp.id}</p>
                  </div>
                  <div className="text-right w-24">
                    <div className="flex justify-between text-[10px] text-zinc-500 font-bold mb-1">
                      <span>WFH Prob</span>
                      <span className="text-purple-400">{Math.round(emp.wfh_probability * 100)}%</span>
                    </div>
                    {/* Tiny Progress Bar */}
                    <div className="w-full bg-zinc-850 rounded-full h-1">
                      <div 
                        className="bg-purple-500 h-1 rounded-full" 
                        style={{ width: `${emp.wfh_probability * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
        
        {wfhCandidates.length > 0 && (
          <div className="mt-4 p-3 bg-purple-500/5 rounded-lg border border-purple-500/10 text-xs text-purple-300 flex items-center gap-2">
            <Award className="w-4 h-4 shrink-0 text-purple-400" />
            Consolidating seats for high-probability candidates would open {wfhCandidates.length} desks and optimize layout.
          </div>
        )}
      </div>

    </div>
  );
}
