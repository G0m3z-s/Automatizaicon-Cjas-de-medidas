// Core data type definitions
export interface RawRow {
  CLIENTE?: string | number;
  FECHA?: any;
  GUIA?: string | number;
  PIEZAS?: number | string;
  LARGO?: number | string;
  ANCHO?: number | string;
  ALTO?: number | string;
  "PESO VOLUMEN"?: number | string;
  "PESO FISICO"?: number | string;
  [key: string]: any; // Allow capturing the second CLIENTE if needed
}

export interface ParsedRow {
  id: string; // Unique row ID
  originalSheet: string;
  cliente: string;
  fecha: Date;
  fechaString: string;
  mes: string;
  dia: string;
  guia: string;
  piezas: number;
  largo: number;
  ancho: number;
  alto: number;
  pesoVolumen: number;
  pesoFisico: number;
  destinatario: string; // The second CLIENTE column
  medidaCaja: string; // LARGOxANCHOxALTO
}

export interface QualityAlert {
  id: string;
  type: "MISSING_COLUMN" | "INVALID_DATE" | "MISSING_GUIA" | "INVALID_PIEZAS" | "INVALID_DIMENSIONS" | "INVALID_SHEET" | "NO_HEADERS";
  message: string;
  sheet?: string;
  row?: number;
  severity: "high" | "medium" | "low";
}

export interface CAJA_KPI {
  medidaCaja: string;
  largo: number;
  ancho: number;
  alto: number;
  volumenPromedio: number;
  piezas: number;
  guias: number;
  porcentaje: number;
  porcentajeAcumulado: number;
  clasificacionABC: "A" | "B" | "C";
}

export interface DashboardMetrics {
  totalPiezas: number;
  totalGuias: number;
  totalClientes: number;
  totalMedidasUnicas: number;
  piezasPorMes: Record<string, number>;
  piezasPorDia: Record<string, number>;
  piezasPorCliente: Record<string, number>;
  rankingCajasPiezas: CAJA_KPI[];
  rankingCajasGuias: Record<string, number>;
  cajaMasUtilizada: string;
  mesMayorMovimiento: string;
  diaMayorMovimiento: string;
  pesoFisicoTotal: number;
  pesoVolumenTotal: number;
}
