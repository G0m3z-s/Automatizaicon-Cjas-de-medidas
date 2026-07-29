import React, { useState } from 'react';
import { Upload, FileSpreadsheet, AlertCircle, LayoutDashboard, Settings, Info, Box } from 'lucide-react';
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { processExcel } from './utils/excelParser';
import { computeMetrics } from './utils/analytics';
import { ParsedRow, QualityAlert, DashboardMetrics } from './types';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Subcomponents will be broken into separate files if needed, but for simplicity we keep small ones here
import DashboardView from './components/DashboardView';
import QualityAlertsView from './components/QualityAlertsView';

export default function App() {
  const [activeTab, setActiveTab] = useState<'upload' | 'dashboard' | 'alerts'>('upload');
  
  const [isProcessing, setIsProcessing] = useState(false);
  const [data, setData] = useState<ParsedRow[]>([]);
  const [alerts, setAlerts] = useState<QualityAlert[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsProcessing(true);
      const { data: parsedData, alerts: qualityAlerts } = await processExcel(file);
      
      setData(parsedData);
      setAlerts(qualityAlerts);
      
      if (parsedData.length > 0) {
        const computed = computeMetrics(parsedData);
        setMetrics(computed);
        setActiveTab('dashboard');
      } else {
        alert("No se encontraron registros válidos en el archivo.");
      }
    } catch (err) {
      console.error(err);
      alert("Error procesando el archivo: " + String(err));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex h-screen w-full bg-[#F4F5F7] text-[#1A1A1A] font-sans overflow-hidden">
      {/* Sidebar */}
      <aside className="w-56 bg-[#1A1A1A] flex flex-col shrink-0 border-r border-[#333]">
        <div className="p-4 flex flex-col items-center justify-center border-b border-[#333]">
           <img src="https://lnlzjysaznaijoctyyuq.supabase.co/storage/v1/object/public/videos%20tekaii/gle_colombia_logo.jfif" alt="GLE Logo" className="object-contain w-36 mb-2 rounded" />
           <div className="text-white font-bold leading-none text-center">
            <span className="block text-[10px] uppercase tracking-widest opacity-60">Operations</span>
            <span className="text-sm italic">Analytics</span>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
           <button
            onClick={() => setActiveTab('upload')}
            className={cn("w-full flex items-center gap-2 px-3 py-2 rounded text-xs font-semibold transition-colors text-left", 
            activeTab === 'upload' ? "bg-[#D2122E] text-white" : "text-gray-400 hover:text-white")}
          >
            <Upload size={14} /> CARGA DE DATOS
          </button>
          
          <button
            onClick={() => setActiveTab('dashboard')}
            disabled={!metrics}
            className={cn("w-full flex items-center gap-2 px-3 py-2 rounded text-xs font-semibold transition-colors text-left", 
            activeTab === 'dashboard' ? "bg-[#D2122E] text-white" : "text-gray-400 hover:text-white",
            !metrics && "opacity-50 cursor-not-allowed")}
          >
            <LayoutDashboard size={14} /> DASHBOARD
          </button>

          <button
            onClick={() => setActiveTab('alerts')}
            disabled={alerts.length === 0}
            className={cn("w-full flex items-center gap-2 px-3 py-2 rounded text-xs font-semibold transition-colors justify-between", 
            activeTab === 'alerts' ? "bg-[#D2122E] text-white" : "text-gray-400 hover:text-white",
            alerts.length === 0 && "opacity-50 cursor-not-allowed")}
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={14} /> QUALITY ALERTS
            </div>
            {alerts.length > 0 && (
              <span className="bg-[#D2122E] text-white text-[10px] px-1.5 py-0.5 rounded font-bold">
                {alerts.length}
              </span>
            )}
          </button>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="h-14 bg-white border-b flex items-center justify-between px-6 shrink-0">
          <h2 className="text-sm font-bold text-[#1A1A1A] flex items-center gap-2 uppercase">
            <span className="w-2 h-2 bg-[#D2122E] rounded-full" />
            {activeTab === 'upload' && "Carga de Datos Operativos"}
            {activeTab === 'dashboard' && "Resumen Ejecutivo & Analítica"}
            {activeTab === 'alerts' && "Auditoría de Calidad"}
          </h2>
          {data.length > 0 && (
             <div className="flex gap-2 items-center">
               <div className="flex bg-gray-100 p-1 rounded border gap-1">
                 <div className="px-3 py-1 text-[10px] bg-white shadow-sm border rounded font-bold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-500" /> CONNECTED
                 </div>
                 <div className="px-3 py-1 text-[10px] text-gray-500">
                    {data.length.toLocaleString()} RECORDS
                 </div>
               </div>
             </div>
          )}
        </header>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-auto p-4 space-y-4">
            {activeTab === 'upload' && (
              <div className="max-w-2xl mx-auto mt-12 bg-white rounded border border-gray-200 p-6 shadow-sm text-center">
                <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
                  <FileSpreadsheet size={32} className="text-[#D2122E]" />
                </div>
                <h3 className="text-sm font-bold text-gray-900 mb-2 uppercase">Importar base de Excel</h3>
                <p className="text-gray-500 text-xs mb-8">
                  Debe contener las columnas CLIENTE, FECHA, GUIA, PIEZAS, LARGO, ANCHO, ALTO.<br/>
                  El sistema leerá las hojas mensuales (ENERO, FEBRERO, etc.).
                </p>

                <div className="relative">
                   <input 
                     type="file" 
                     accept=".xlsx, .xls" 
                     onChange={handleFileUpload}
                     disabled={isProcessing}
                     className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                   />
                   <div className={cn("bg-[#D2122E] text-white px-4 py-2 rounded text-xs font-bold inline-flex items-center gap-2", isProcessing && "opacity-70")}>
                      {isProcessing ? "Procesando hojas y reglas..." : "SELECCIONAR ARCHIVO EXCEL"}
                   </div>
                </div>

                <div className="mt-6 pt-4 border-t border-gray-100 flex items-start gap-2 text-left">
                  <Info className="text-blue-500 shrink-0 mt-0.5" size={14} />
                  <div className="text-[10px] text-gray-500">
                    <strong>Privacidad:</strong> Todo el procesamiento inicial de reglas de negocio, creación de MedidaCaja y Pareto se realiza en esta sesión.
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'dashboard' && metrics && (
               <DashboardView metrics={metrics} rawData={data} />
            )}

            {activeTab === 'alerts' && (
               <QualityAlertsView alerts={alerts} />
            )}
        </div>
      </main>
    </div>
  );
}
