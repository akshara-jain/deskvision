import React, { useState } from 'react';
import { UserPlus, Search, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

interface EmployeeItem {
  id: string;
  name: string;
  dept: string;
  seat_id: string;
  mode: string;
  attendance: string;
  wfh_probability: number;
}

interface EmployeeRosterProps {
  employees: EmployeeItem[];
  onAddEmployee: (newEmp: EmployeeItem) => void;
}

export default function EmployeeRoster({ employees, onAddEmployee }: EmployeeRosterProps) {
  const [searchTerm, setSearchTerm] = useState("");
  
  // Form State
  const [name, setName] = useState("");
  const [seatId, setSeatId] = useState("");
  const [dept, setDept] = useState("Engineering");
  const [mode, setMode] = useState("Office");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !seatId) {
      return toast.error("Please fill out all fields");
    }

    setSubmitting(true);
    try {
      const newEmpPayload = {
        id: `EMP${String(employees.length + 1).padStart(3, '0')}`,
        name,
        dept,
        seat_id: seatId,
        mode,
        attendance: "100%",
        wfh_probability: roundToTwo(Math.random())
      };

      const res = await fetch('http://localhost:8000/api/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newEmpPayload)
      });

      if (res.ok) {
        const addedEmp = await res.json();
        onAddEmployee(addedEmp);
        toast.success(`Employee ${name} registered on seat ${seatId}!`);
        setName("");
        setSeatId("");
      } else {
        const err = await res.json();
        toast.error(err.detail || "Desk registration failed");
      }
    } catch (err) {
      toast.error("Connection error. Is backend FastAPI running?");
    } finally {
      setSubmitting(false);
    }
  };

  const roundToTwo = (num: number) => {
    return Math.round((num + Number.EPSILON) * 100) / 100;
  };

  const filteredEmployees = employees.filter(emp =>
    emp.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    emp.dept.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (emp.seat_id && emp.seat_id.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      
      {/* Left Column: Form Registration */}
      <div className="glass-panel p-6 border flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2 mb-4">
            <UserPlus className="w-5 h-5 text-cyan-400" />
            <h3 className="text-lg font-semibold text-white">Register Asset Allocation</h3>
          </div>
          
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-500 mb-1.5 uppercase">Employee Name</label>
              <input 
                type="text" 
                placeholder="E.g., Akshara Jain" 
                value={name} 
                onChange={e => setName(e.target.value)} 
                className="w-full bg-zinc-950 border border-zinc-850 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-cyan-500 transition"
              />
            </div>
            
            <div>
              <label className="block text-xs font-semibold text-zinc-500 mb-1.5 uppercase">Seat Identifier Node</label>
              <input 
                type="text" 
                placeholder="E.g., Seat-3" 
                value={seatId} 
                onChange={e => setSeatId(e.target.value)} 
                className="w-full bg-zinc-950 border border-zinc-850 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-cyan-500 transition font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-500 mb-1.5 uppercase">Department</label>
                <select 
                  value={dept} 
                  onChange={e => setDept(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-cyan-500 transition"
                >
                  <option>Engineering</option>
                  <option>Marketing</option>
                  <option>Sales</option>
                  <option>Operations</option>
                </select>
              </div>
              
              <div>
                <label className="block text-xs font-semibold text-zinc-500 mb-1.5 uppercase">Work Mode</label>
                <select 
                  value={mode} 
                  onChange={e => setMode(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-cyan-500 transition"
                >
                  <option>Office</option>
                  <option>WFH</option>
                </select>
              </div>
            </div>

            <button 
              type="submit" 
              disabled={submitting}
              className="w-full py-2.5 bg-zinc-900 border border-zinc-800 text-zinc-200 hover:text-white hover:border-zinc-700 font-semibold rounded-lg text-sm transition focus:outline-none flex items-center justify-center gap-2"
            >
              {submitting ? 'Registering...' : 'Commit to Database'}
            </button>
          </form>
        </div>
      </div>

      {/* Right Column: Searchable Table (spans 2 columns) */}
      <div className="glass-panel p-6 border lg:col-span-2 flex flex-col justify-between">
        <div>
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-purple-400" />
              <h3 className="text-lg font-semibold text-white">Live System Roster</h3>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-zinc-600 absolute left-3 top-3" />
              <input 
                type="text" 
                placeholder="Search name, zone, dept..." 
                value={searchTerm} 
                onChange={e => setSearchTerm(e.target.value)} 
                className="w-full bg-zinc-950 border border-zinc-850 text-white rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-purple-500 transition"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs text-zinc-400">
              <thead>
                <tr className="border-b border-zinc-900 text-zinc-500 uppercase tracking-wider font-bold">
                  <th className="py-3 px-2">ID</th>
                  <th className="py-3 px-2">Personnel</th>
                  <th className="py-3 px-2">Department</th>
                  <th className="py-3 px-2">Seat Node</th>
                  <th className="py-3 px-2">Work Mode</th>
                  <th className="py-3 px-2 text-right">WFH Prob</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-950">
                {filteredEmployees.map(emp => (
                  <tr key={emp.id} className="hover:bg-white/[0.01] transition-colors">
                    <td className="py-3 px-2 font-mono text-zinc-500">{emp.id}</td>
                    <td className="py-3 px-2 font-semibold text-zinc-200">{emp.name}</td>
                    <td className="py-3 px-2">{emp.dept}</td>
                    <td className="py-3 px-2 font-mono text-cyan-400">{emp.seat_id || 'Unallocated'}</td>
                    <td className="py-3 px-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        emp.mode === 'Office' 
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                          : 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                      }`}>
                        {emp.mode}
                      </span>
                    </td>
                    <td className="py-3 px-2 text-right font-mono font-semibold text-purple-400">
                      {Math.round(emp.wfh_probability * 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

    </div>
  );
}
