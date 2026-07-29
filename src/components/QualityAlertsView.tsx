import { AlertCircle, FileWarning } from "lucide-react";
import { QualityAlert } from "../types";

export default function QualityAlertsView({ alerts }: { alerts: QualityAlert[] }) {
  if (alerts.length === 0) {
    return (
       <div className="flex flex-col items-center justify-center p-12 text-gray-500">
         <div className="bg-green-100 p-4 rounded-full mb-4">
            <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
         </div>
         <h3 className="text-xl font-medium text-gray-900 mb-2">¡Todo se ve excelente!</h3>
         <p>No se encontraron problemas de calidad de datos en el archivo cargado.</p>
       </div>
    );
  }

  const getSeverityColor = (sev: string) => {
    switch (sev) {
        case 'high': return 'bg-red-100 text-red-800 border-red-200';
        case 'medium': return 'bg-orange-100 text-orange-800 border-orange-200';
        default: return 'bg-blue-100 text-blue-800 border-blue-200';
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
       <div className="bg-[#1A1A1A] p-4 rounded border border-[#333] flex flex-col text-white shadow-sm">
          <h3 className="text-xs font-bold uppercase text-[#D2122E] mb-2 flex items-center gap-2">
            <FileWarning size={14} /> Data Quality Monitor (Reporte de Calidad)
          </h3>
          <p className="text-[10px] text-gray-400">Se identificaron registros que requieren atención.</p>
       </div>

       <div className="bg-white border rounded flex flex-col flex-1 shadow-sm overflow-hidden">
          <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-left">
                 <thead className="bg-gray-50 border-b sticky top-0 z-10">
                    <tr>
                       <th className="p-2 text-[10px] uppercase font-bold text-gray-400">Severidad</th>
                       <th className="p-2 text-[10px] uppercase font-bold text-gray-400">Tipo</th>
                       <th className="p-2 text-[10px] uppercase font-bold text-gray-400">Hoja</th>
                       <th className="p-2 text-[10px] uppercase font-bold text-gray-400">Fila</th>
                       <th className="p-2 text-[10px] uppercase font-bold text-gray-400">Mensaje</th>
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-gray-100">
                     {alerts.map(a => (
                         <tr key={a.id} className="hover:bg-gray-50">
                             <td className="p-2">
                                 <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] border ${getSeverityColor(a.severity)}`}>
                                     {a.severity.toUpperCase()}
                                 </span>
                             </td>
                             <td className="p-2 text-xs font-bold">{a.type}</td>
                             <td className="p-2 text-xs">{a.sheet || '-'}</td>
                             <td className="p-2 text-xs">{a.row || '-'}</td>
                             <td className="p-2 text-xs">{a.message}</td>
                         </tr>
                     ))}
                 </tbody>
              </table>
          </div>
       </div>
    </div>
  );
}
