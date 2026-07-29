import { useMemo, useState } from 'react';
import { DashboardMetrics, ParsedRow } from "../types";
import { computeMetrics } from "../utils/analytics";
import { Package, Truck, Users, LayoutList, Layers, TrendingUp, Sparkles, Activity } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ComposedChart, Line, ScatterChart, Scatter, ZAxis } from 'recharts';

export default function DashboardView({ rawData, metrics: initialMetrics }: { rawData: ParsedRow[], metrics: DashboardMetrics }) {
  const [filterCliente, setFilterCliente] = useState<string>('ALL');
  const [filterMes, setFilterMes] = useState<string>('ALL');
  const [filterABC, setFilterABC] = useState<string>('ALL');
  const [aiSummary, setAiSummary] = useState<string>('');
  const [loadingSummary, setLoadingSummary] = useState<boolean>(false);

  const mesesDisponibles = useMemo(() => {
    const meses = new Set<string>();
    rawData.forEach(r => meses.add(r.mes));
    // Sort logic can be improved but let's just make it a simple list
    const order = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];
    return Array.from(meses).sort((a,b) => order.indexOf(a) - order.indexOf(b));
  }, [rawData]);

  const filteredData = useMemo(() => {
     return rawData.filter(row => {
        if (filterCliente !== 'ALL' && row.cliente !== filterCliente) return false;
        if (filterMes !== 'ALL' && row.mes !== filterMes) return false;
        return true;
     });
  }, [rawData, filterCliente, filterMes]);

  const metrics = useMemo(() => {
     if (filteredData.length === 0) return initialMetrics; // Fallback
     // Re-compute metrics based on the filtered records
     const result = computeMetrics(filteredData);
     
     // Apply ABC filter if needed (this just filters the ranking arrays)
     if (filterABC !== 'ALL') {
         result.rankingCajasPiezas = result.rankingCajasPiezas.filter(c => c.clasificacionABC === filterABC);
     }
     return result;
  }, [filteredData, filterABC, initialMetrics]);

  const getAiSummary = async () => {
     setLoadingSummary(true);
     try {
         const res = await fetch('/api/summary', {
             method: 'POST',
             headers: { 'Content-Type': 'application/json' },
             body: JSON.stringify({
                 systemPrompt: "Eres un consultor logístico experto. Redacta un resumen ejecutivo de máximo 2 párrafos enfocado en métricas logísticas (cajas más usadas, clasificación ABC, volumen vs peso). Destaca concentraciones de operación y recomendaciones simples.",
                 data: {
                    totalPiezas: metrics.totalPiezas,
                    cajaMasUsada: metrics.cajaMasUtilizada,
                    mesMayor: metrics.mesMayorMovimiento,
                    rankingTop5: metrics.rankingCajasPiezas.slice(0, 5),
                    totalMedidasUnicas: metrics.totalMedidasUnicas,
                 }
             })
         });
         const data = await res.json();
         if(data.text) setAiSummary(data.text);
         else setAiSummary('Error generando resumen...');
     } catch(e) {
         setAiSummary('Error de conexión con la IA.');
     }
     setLoadingSummary(false);
  };

  // Convert objects to array for Recharts
  const chartDataMeses = useMemo(() => {
     const order = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];
     return Object.entries(metrics.piezasPorMes)
        .map(([mes, piezas]) => ({ mes, piezas }))
        .sort((a,b) => order.indexOf(a.mes) - order.indexOf(b.mes));
  }, [metrics]);

  const paretoData = useMemo(() => {
     return metrics.rankingCajasPiezas.slice(0, 20).map(item => ({
         medida: item.medidaCaja,
         piezas: item.piezas,
         acumulado: Number(item.porcentajeAcumulado.toFixed(2)),
         tipo: item.clasificacionABC
     }));
  }, [metrics]);

  const rangeData = useMemo(() => {
     return metrics.rankingCajasPiezas.map(item => ({
         medida: item.medidaCaja,
         largo: item.largo,
         ancho: item.ancho,
         alto: item.alto,
         volumenPromedio: Math.round(item.volumenPromedio),
         piezas: item.piezas,
         tipo: item.clasificacionABC
     }));
  }, [metrics]);

  const { matrix, orderedMonths } = useMemo(() => {
     const order = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];
     const activeMonths = new Set<string>();
     const measuresMap: Record<string, any> = {};
     
     filteredData.forEach(row => {
         activeMonths.add(row.mes);
         if (!measuresMap[row.medidaCaja]) {
             measuresMap[row.medidaCaja] = { medidaCaja: row.medidaCaja, totalPiezas: 0 };
             order.forEach(m => measuresMap[row.medidaCaja][m] = 0);
         }
         measuresMap[row.medidaCaja][row.mes] += row.piezas;
         measuresMap[row.medidaCaja].totalPiezas += row.piezas;
     });

     const resultMatrix = Object.values(measuresMap).sort((a,b) => b.totalPiezas - a.totalPiezas);
     
     const abcTypeMap = new Map(metrics.rankingCajasPiezas.map(c => [c.medidaCaja, c.clasificacionABC]));
     
     resultMatrix.forEach((row: any) => {
         row.clasificacionABC = abcTypeMap.get(row.medidaCaja) || '-';
     });

     let finalMatrix = resultMatrix;
     if (filterABC !== 'ALL') {
         finalMatrix = finalMatrix.filter((r: any) => r.clasificacionABC === filterABC);
     }

     const validMonths = order.filter(m => activeMonths.has(m));

     return { matrix: finalMatrix, orderedMonths: validMonths };
  }, [filteredData, metrics, filterABC]);

  const MetricCard = ({ title, value, icon: Icon, desc }: any) => (
      <div className="bg-white p-3 border border-gray-200 rounded shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start">
             <div>
                 <p className="text-[10px] font-bold text-gray-400 uppercase">{title}</p>
                 <p className="text-2xl font-black">{value}</p>
                 {desc && <p className="text-[10px] text-[#D2122E] mt-1 font-bold">{desc}</p>}
             </div>
             <div className="p-1.5 bg-gray-50 text-gray-500 rounded border border-gray-100">
                 <Icon size={16} />
             </div>
          </div>
      </div>
  );

  return (
      <div className="space-y-4">
         {/* Filters Bar */}
         <div className="bg-white p-3 rounded border border-gray-200 shadow-sm flex items-center gap-3">
             <span className="text-[10px] font-bold text-gray-400 uppercase">Filters:</span>
             <select className="bg-gray-50 border border-gray-200 text-xs rounded px-2 py-1 focus:ring-[#D2122E] focus:border-[#D2122E]"
                value={filterMes} onChange={e => setFilterMes(e.target.value)}>
                <option value="ALL">ALL MONTHS</option>
                {mesesDisponibles.map(m => <option key={m} value={m}>{m}</option>)}
             </select>
             <select className="bg-gray-50 border border-gray-200 text-xs rounded px-2 py-1 focus:ring-[#D2122E] focus:border-[#D2122E]"
                value={filterCliente} onChange={e => setFilterCliente(e.target.value)}>
                <option value="ALL">ALL CLIENTS</option>
                {Object.keys(metrics.piezasPorCliente).map(c => <option key={c} value={c}>{c}</option>)}
             </select>
             <select className="bg-gray-50 border border-gray-200 text-xs rounded px-2 py-1 focus:ring-[#D2122E] focus:border-[#D2122E]"
                value={filterABC} onChange={e => setFilterABC(e.target.value)}>
                <option value="ALL">TYPES A, B, C</option>
                <option value="A">CLASS A</option>
                <option value="B">CLASS B</option>
                <option value="C">CLASS C</option>
             </select>

             <button onClick={getAiSummary} disabled={loadingSummary} className="ml-auto bg-[#D2122E] text-white text-[10px] uppercase font-bold px-3 py-1 rounded shadow-sm flex items-center gap-1 hover:opacity-90 disabled:opacity-50">
               <Sparkles size={12} /> {loadingSummary ? 'GENERATING...' : 'AI INSIGHTS'}
             </button>
         </div>

         {/* AI Summary Banner */}
         {aiSummary && (
             <div className="bg-[#1A1A1A] rounded p-4 text-white overflow-hidden flex flex-col shadow-sm border border-[#333]">
                 <h3 className="text-xs font-bold uppercase text-[#D2122E] mb-2">AI Insight Manager</h3>
                 <p className="text-[10px] italic text-gray-300 leading-relaxed whitespace-pre-wrap">{aiSummary}</p>
             </div>
         )}

         {/* KPI Cards */}
         <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
             <MetricCard title="Total Pieces" value={metrics.totalPiezas.toLocaleString()} icon={Package} desc={`${metrics.totalGuias.toLocaleString()} Guides Total`} />
             <MetricCard title="Active Clients" value={metrics.totalClientes.toLocaleString()} icon={Users} desc="Distinct clients" />
             <MetricCard title="Unique Measures" value={metrics.totalMedidasUnicas.toLocaleString()} icon={Layers} desc="Distinct box formats" />
             <MetricCard title="Peak Month" value={metrics.mesMayorMovimiento.toUpperCase()} icon={TrendingUp} desc="Highest operational volume" />
         </div>

         {/* Charts Row */}
         <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
             
             {/* Box Pareto Chart */}
             <div className="bg-white border rounded p-4 flex flex-col shadow-sm">
                 <h3 className="text-xs font-bold uppercase mb-4">Pareto Distribution (ABC Class)</h3>
                 <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                       <ComposedChart data={paretoData} margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB"/>
                          <XAxis dataKey="medida" tick={{fontSize: 10}} angle={-45} textAnchor="end" />
                          <YAxis yAxisId="left" tick={{fontSize: 10}} />
                          <YAxis yAxisId="right" orientation="right" tick={{fontSize: 10}} domain={[0, 100]} />
                          <Tooltip contentStyle={{ borderRadius: '4px', fontSize: '10px' }} />
                          <Legend wrapperStyle={{ fontSize: '10px' }}/>
                          <Bar yAxisId="left" dataKey="piezas" fill="#D2122E" name="Pieces" radius={[2,2,0,0]} />
                          <Line yAxisId="right" type="monotone" dataKey="acumulado" stroke="#1A1A1A" strokeWidth={2} name="% Accum" dot={{ r: 3 }} />
                       </ComposedChart>
                    </ResponsiveContainer>
                 </div>
             </div>

             {/* Monthly Volume */}
             <div className="bg-white border rounded p-4 flex flex-col shadow-sm">
                 <h3 className="text-xs font-bold uppercase mb-4">Monthly Volume</h3>
                 <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                       <BarChart data={chartDataMeses} margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB"/>
                          <XAxis dataKey="mes" tick={{fontSize: 10}} />
                          <YAxis tick={{fontSize: 10}} />
                          <Tooltip contentStyle={{ borderRadius: '4px', fontSize: '10px' }} cursor={{fill: '#f3f4f6'}} />
                          <Bar dataKey="piezas" fill="#1A1A1A" name="Pieces" radius={[2,2,0,0]} />
                       </BarChart>
                    </ResponsiveContainer>
                 </div>
             </div>
         </div>

         {/* Ranges of Movement Profile */}
         <div className="bg-white border rounded p-4 flex flex-col shadow-sm">
             <div className="flex justify-between items-center mb-4">
                 <h3 className="flex items-center gap-2 text-xs font-bold uppercase text-[#D2122E]">
                    <Activity size={16} /> Movement Ranges Profile
                 </h3>
                 <span className="text-[10px] text-gray-500 bg-gray-100 px-2 py-1 rounded font-bold">X: Length | Y: Pieces | Bubble: Volume</span>
             </div>
             <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                   <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB"/>
                      <XAxis type="number" dataKey="largo" name="Length" tick={{fontSize: 10}} unit="cm" />
                      <YAxis type="number" dataKey="piezas" name="Pieces" tick={{fontSize: 10}} />
                      <ZAxis type="number" dataKey="volumenPromedio" range={[50, 400]} name="Volume" />
                      <Tooltip 
                        contentStyle={{ borderRadius: '4px', fontSize: '10px' }} 
                        cursor={{strokeDasharray: '3 3'}}
                        content={({ active, payload }) => {
                           if (active && payload && payload.length) {
                             const data = payload[0].payload;
                             return (
                               <div className="bg-white p-2 border rounded shadow-sm text-[10px]">
                                 <p className="font-bold text-[#D2122E] mb-1">{data.medida}</p>
                                 <p>Pieces: <span className="font-bold">{data.piezas}</span></p>
                                 <p>Length: <span className="font-bold">{data.largo} cm</span></p>
                                 <p>Volume: <span className="font-bold">{data.volumenPromedio}</span></p>
                                 <p>Class: <span className="font-bold">Type {data.tipo}</span></p>
                               </div>
                             );
                           }
                           return null;
                        }}
                      />
                      <Scatter name="Boxes" data={rangeData} fill="#D2122E" fillOpacity={0.6} />
                   </ScatterChart>
                </ResponsiveContainer>
             </div>
         </div>

         {/* Matrix Data Table */}
         <div className="bg-white border rounded flex flex-col flex-1 shadow-sm overflow-hidden">
             <div className="p-3 border-b flex justify-between items-center bg-[#1A1A1A] text-white">
                 <h3 className="text-xs font-bold uppercase text-[#D2122E]">Box Typology & Monthly Matrix</h3>
                 <button onClick={() => {
                     const headers = ["Measure", "Class ABC", ...orderedMonths, "Total Pieces"];
                     const csvRows = [headers.join(",")];
                     matrix.forEach((row: any) => {
                         const values = [
                             `"${row.medidaCaja}"`,
                             `"${row.clasificacionABC}"`,
                             ...orderedMonths.map(m => row[m]),
                             row.totalPiezas
                         ];
                         csvRows.push(values.join(","));
                     });
                     const blob = new Blob([csvRows.join("\n")], { type: 'text/csv' });
                     const url = window.URL.createObjectURL(blob);
                     const a = document.createElement('a');
                     a.setAttribute('hidden', '');
                     a.setAttribute('href', url);
                     a.setAttribute('download', 'matrix_export.csv');
                     document.body.appendChild(a);
                     a.click();
                     document.body.removeChild(a);
                 }} className="text-[10px] bg-white text-[#1A1A1A] px-2 py-1 rounded font-bold uppercase hover:bg-gray-200">
                     Download CSV
                 </button>
             </div>
             <div className="max-h-96 overflow-auto">
                 <table className="w-full text-left whitespace-nowrap">
                     <thead className="bg-[#f0f0f0] border-b border-[#ddd] sticky top-0 z-10">
                        <tr>
                          <th className="p-2 text-[10px] uppercase font-bold text-[#1A1A1A] border-r border-[#ddd]">Measure (L x A x H)</th>
                          <th className="p-2 text-[10px] uppercase font-bold text-[#1A1A1A] text-center border-r border-[#ddd]">Class ABC</th>
                          {orderedMonths.map(m => (
                              <th key={m} className="p-2 text-[10px] uppercase font-bold text-gray-600 text-right border-r border-[#ddd] min-w-[70px]">{m.substring(0,3)}</th>
                          ))}
                          <th className="p-2 text-[10px] uppercase font-bold text-[#D2122E] text-right">Tot. Pieces</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-gray-200">
                        {matrix.map((row: any, i: number) => {
                           const maxVal = Math.max(...orderedMonths.map(m => row[m] || 0));
                           return (
                           <tr key={i} className="hover:bg-blue-50">
                              <td className="p-2 text-xs font-bold border-r border-gray-100">{row.medidaCaja}</td>
                              <td className="p-2 text-xs text-center border-r border-gray-100">
                                 <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                                    row.clasificacionABC === 'A' ? 'bg-red-100 text-red-700' :
                                    row.clasificacionABC === 'B' ? 'bg-gray-200 text-gray-700' :
                                    row.clasificacionABC === 'C' ? 'bg-gray-100 text-gray-500' :
                                    'bg-transparent text-gray-400'
                                 }`}>
                                     {row.clasificacionABC}
                                 </span>
                              </td>
                              {orderedMonths.map(m => {
                                  let intensity = 0;
                                  if (maxVal > 0 && row[m] > 0) {
                                      intensity = Math.max(0.1, row[m] / maxVal);
                                  }
                                  return (
                                  <td key={m} 
                                      className="p-2 text-xs text-right text-gray-600 border-r border-white font-medium"
                                      style={{ backgroundColor: intensity > 0 ? `rgba(210, 18, 46, ${intensity * 0.4})` : 'transparent' }}>
                                      {row[m] > 0 ? row[m].toLocaleString() : <span className="text-gray-300">-</span>}
                                  </td>
                                  );
                              })}
                              <td className="p-2 text-xs text-right font-black text-[#1A1A1A] bg-gray-50">{row.totalPiezas.toLocaleString()}</td>
                           </tr>
                        )})}
                     </tbody>
                 </table>
             </div>
         </div>
      </div>
  );
}
