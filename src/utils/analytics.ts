import { ParsedRow, DashboardMetrics, CAJA_KPI } from "../types";

export function computeMetrics(data: ParsedRow[]): DashboardMetrics {
  const piezasPorMes: Record<string, number> = {};
  const piezasPorDia: Record<string, number> = {};
  const piezasPorCliente: Record<string, number> = {};
  
  const medidasCounter: Record<string, { piezas: number; guias: Set<string>; largo: number; ancho: number; alto: number; sumarVolumen: number; }> = {};
  
  let totalPiezas = 0;
  const guiasUnicas = new Set<string>();
  const clientesUnicos = new Set<string>();
  let pesoFisicoTotal = 0;
  let pesoVolumenTotal = 0;

  data.forEach((row) => {
    totalPiezas += row.piezas;
    guiasUnicas.add(row.guia);
    clientesUnicos.add(row.cliente);
    pesoFisicoTotal += row.pesoFisico;
    pesoVolumenTotal += row.pesoVolumen;

    // Meses
    piezasPorMes[row.mes] = (piezasPorMes[row.mes] || 0) + row.piezas;
    // Dias
    piezasPorDia[row.fechaString] = (piezasPorDia[row.fechaString] || 0) + row.piezas;
    // Clientes
    piezasPorCliente[row.cliente] = (piezasPorCliente[row.cliente] || 0) + row.piezas;

    // Medidas
    if (!medidasCounter[row.medidaCaja]) {
        medidasCounter[row.medidaCaja] = { piezas: 0, guias: new Set(), largo: row.largo, ancho: row.ancho, alto: row.alto, sumarVolumen: 0 };
    }
    medidasCounter[row.medidaCaja].piezas += row.piezas;
    medidasCounter[row.medidaCaja].guias.add(row.guia);
    medidasCounter[row.medidaCaja].sumarVolumen += row.pesoVolumen || 0;
  });

  // Calculate Pareto for Medidas
  const cajasArray = Object.keys(medidasCounter).map(medida => ({
      medidaCaja: medida,
      largo: medidasCounter[medida].largo,
      ancho: medidasCounter[medida].ancho,
      alto: medidasCounter[medida].alto,
      volumenPromedio: medidasCounter[medida].piezas > 0 ? (medidasCounter[medida].sumarVolumen / medidasCounter[medida].piezas) : 0,
      piezas: medidasCounter[medida].piezas,
      guias: medidasCounter[medida].guias.size,
      porcentaje: 0,
      porcentajeAcumulado: 0,
      clasificacionABC: "C" as "A" | "B" | "C"
  }));

  // Sort descending by pieces
  cajasArray.sort((a, b) => b.piezas - a.piezas);

  let acumulado = 0;
  cajasArray.forEach(caja => {
      caja.porcentaje = (caja.piezas / totalPiezas) * 100;
      acumulado += caja.porcentaje;
      caja.porcentajeAcumulado = acumulado;

      if (acumulado <= 80) caja.clasificacionABC = "A";
      else if (acumulado <= 95) caja.clasificacionABC = "B";
      else caja.clasificacionABC = "C";
  });

  const cajaMasUtilizada = cajasArray.length > 0 ? cajasArray[0].medidaCaja : "N/A";
  
  // Find max month
  let mesMayorMovimiento = "N/A";
  let maxMesPiezas = -1;
  Object.entries(piezasPorMes).forEach(([mes, pzs]) => {
      if (pzs > maxMesPiezas) {
          maxMesPiezas = pzs;
          mesMayorMovimiento = mes;
      }
  });

  // Find max day
  let diaMayorMovimiento = "N/A";
  let maxDiaPiezas = -1;
  Object.entries(piezasPorDia).forEach(([fecha, pzs]) => {
      if (pzs > maxDiaPiezas) {
          maxDiaPiezas = pzs;
          diaMayorMovimiento = fecha;
      }
  });

  const rankingCajasGuias = Object.fromEntries(
      cajasArray.sort((a, b) => b.guias - a.guias).map(c => [c.medidaCaja, c.guias])
  );

  return {
    totalPiezas,
    totalGuias: guiasUnicas.size,
    totalClientes: clientesUnicos.size,
    totalMedidasUnicas: cajasArray.length,
    piezasPorMes,
    piezasPorDia,
    piezasPorCliente,
    rankingCajasPiezas: cajasArray.sort((a, b) => b.piezas - a.piezas), // restore sorting by pieces 
    rankingCajasGuias,
    cajaMasUtilizada,
    mesMayorMovimiento,
    diaMayorMovimiento,
    pesoFisicoTotal,
    pesoVolumenTotal
  };
}
