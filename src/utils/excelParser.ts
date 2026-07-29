import * as XLSX from "xlsx";
import { ParsedRow, QualityAlert } from "../types";
import { parse, isValid, format, getMonth } from "date-fns";
import { es } from "date-fns/locale";

const COLUMN_ALIASES: Record<string, string[]> = {
    CLIENTE: ["CLIENTE", "REMITENTE", "EMPRESA", "RAZON SOCIAL", "CUENTA"],
    FECHA: ["FECHA", "DATE", "FEC", "CREACION", "FECHA CREACION", "CREADO"],
    GUIA: ["GUIA", "TRACKING", "NUMERO DE GUIA", "N° GUIA", "DOCUMENTO", "REMISION", "PEDIDO", "ORDEN"],
    PIEZAS: ["PIEZAS", "CANTIDAD", "CANT", "PCS", "BULTOS", "CAJAS", "UNIDADES", "QTY"],
    LARGO: ["LARGO", "LONGITUD", "L", "LENGTH", "PROFUNDIDAD", "FONDO"],
    ANCHO: ["ANCHO", "A", "W", "WIDTH"],
    ALTO: ["ALTO", "H", "ALTURA", "HEIGHT", "ALT", "GROSOR", "ESPESOR"],
    PESO_VOLUMEN: ["PESO VOLUMEN", "PESO VOL", "VOLUMEN", "VOL", "P. VOL"],
    PESO_FISICO: ["PESO FISICO", "PESO", "KGS", "KG", "P. FISICO"]
};

const REQUIRED_COLUMNS = ["CLIENTE", "FECHA", "GUIA", "PIEZAS", "LARGO", "ANCHO", "ALTO"];

function normalizeHeader(header: string): string {
    const cleanHeader = String(header || "").trim().toUpperCase().replace(/[^A-Z0-9 ]/g, "");
    
    // 1. Try exact match first
    for (const [standardName, aliases] of Object.entries(COLUMN_ALIASES)) {
        if (aliases.includes(cleanHeader) || cleanHeader === standardName) {
            return standardName;
        }
    }

    // 2. Try partial match only for longer aliases (to avoid 'L' matching 'ALTO')
    for (const [standardName, aliases] of Object.entries(COLUMN_ALIASES)) {
        if (aliases.some(alias => alias.length > 2 && cleanHeader.includes(alias))) {
            return standardName;
        }
    }
    
    return cleanHeader;
}

const MONTH_NAMES = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];

export async function processExcel(file: File): Promise<{
    data: ParsedRow[];
    alerts: QualityAlert[];
}> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = (e) => {
            try {
                const data = e.target?.result;
                const workbook = XLSX.read(data, { type: "binary", cellDates: true });

                const parsedData: ParsedRow[] = [];
                const alerts: QualityAlert[] = [];
                let rowCount = 0;

                workbook.SheetNames.forEach((sheetName) => {
                    const worksheet = workbook.Sheets[sheetName];
                    const rawRows = XLSX.utils.sheet_to_json<any>(worksheet, { header: 1 });

                    if (rawRows.length === 0) return;

                    // 1. Find the header row (look in the first 15 rows)
                    let headerRowIdx = -1;
                    let bestHeaders: string[] = [];
                    let maxMatchCount = 0;

                    for (let r = 0; r < Math.min(20, rawRows.length); r++) {
                        const potentialHeaders = (rawRows[r] as any[]).map(h => normalizeHeader(String(h || "")));
                        const matchCount = REQUIRED_COLUMNS.filter(col => potentialHeaders.includes(col)).length;
                        
                        if (matchCount > maxMatchCount) {
                            maxMatchCount = matchCount;
                            bestHeaders = potentialHeaders;
                            headerRowIdx = r;
                        }
                    }

                    if (maxMatchCount < 2) { 
                        alerts.push({
                            id: `alert-${Date.now()}-${alerts.length}`,
                            type: "NO_HEADERS",
                            message: `La hoja "${sheetName}" no parece tener columnas de datos operacionales. Ignorando.`,
                            sheet: sheetName,
                            severity: "medium"
                        });
                        return;
                    }

                    const headers = bestHeaders;
                    
                    let clienteIdx = headers.indexOf("CLIENTE");
                    let destinatarioIdx = headers.lastIndexOf("CLIENTE");
                    if (clienteIdx === destinatarioIdx) destinatarioIdx = -1;

                    // Process rows
                    for (let i = headerRowIdx + 1; i < rawRows.length; i++) {
                        const row = rawRows[i] as any[];
                        if (!row || row.length === 0 || row.join("").trim() === "") continue;

                        const getValue = (colName: string): any => {
                            const idx = headers.indexOf(colName);
                            return idx !== -1 ? row[idx] : undefined;
                        };

                        const rawFecha = getValue("FECHA");
                        const rawGuia = getValue("GUIA") || `S/G-${i}`; 
                        const rawPiezas = getValue("PIEZAS");
                        const rawLargo = getValue("LARGO");
                        const rawAncho = getValue("ANCHO");
                        let rawAlto = getValue("ALTO");

                        // Fallback: If ALTO is missing, but ANCHO exists, try the column immediately after ANCHO
                        if (rawAlto === undefined) {
                            const anchoIdx = headers.indexOf("ANCHO");
                            if (anchoIdx !== -1 && anchoIdx + 1 < row.length) {
                                rawAlto = row[anchoIdx + 1];
                            }
                        }

                        const rawCliente = clienteIdx !== -1 ? row[clienteIdx] : "GÉNERICO";
                        const rawDestinatario = destinatarioIdx !== -1 ? row[destinatarioIdx] : "SIN DESTINATARIO";
                        const rawPesoVol = getValue("PESO_VOLUMEN") || 0;
                        const rawPesoFis = getValue("PESO_FISICO") || 0;

                        // Validations
                        let isRowValid = true;

                        // 1. Validate Piezas (Default to 1 if missing)
                        let piezas = Number(rawPiezas);
                        if (isNaN(piezas) || piezas <= 0) {
                            piezas = 1;
                            alerts.push({
                                id: `alert-${rowCount}-piezas`, type: "INVALID_PIEZAS", severity: "medium", sheet: sheetName, row: i + 1,
                                message: `Piezas no definidas, asumiendo 1 unidad.`
                            });
                        }

                        // 2. Validate Dimensions (Default to 0x0x0 if missing)
                        const parseDim = (val: any) => {
                            if (typeof val === "number") return val;
                            if (typeof val === "string") {
                                const num = parseFloat(val.replace(/,/g, '.').replace(/[^\d.]/g, ''));
                                return isNaN(num) ? 0 : num;
                            }
                            return 0;
                        };

                        let largo = parseDim(rawLargo);
                        let ancho = parseDim(rawAncho);
                        let alto = parseDim(rawAlto);
                        
                        if (largo <= 0 || ancho <= 0 || alto <= 0) {
                            largo = largo || 0;
                            ancho = ancho || 0;
                            alto = alto || 0;
                            alerts.push({
                                id: `alert-${rowCount}-dims`, type: "INVALID_DIMENSIONS", severity: "medium", sheet: sheetName, row: i + 1,
                                message: `Dimensiones inválidas o faltantes. Usando ${largo}x${ancho}x${alto}.`
                            });
                        }

                        // 3. Validate Fecha
                        let fechaParsed = new Date(NaN); // default to invalid
                        if (rawFecha instanceof Date) {
                            fechaParsed = rawFecha;
                        } else if (typeof rawFecha === "number") {
                           fechaParsed = new Date(Math.round((rawFecha - 25569) * 86400 * 1000));
                        } else if (typeof rawFecha === "string") {
                            const parsed = parse(String(rawFecha).trim(), "dd/MM/yyyy", new Date());
                            if (isValid(parsed)) {
                                fechaParsed = parsed;
                            } else {
                                const parsedIso = new Date(rawFecha);
                                if (isValid(parsedIso)) {
                                    fechaParsed = parsedIso;
                                } else {
                                    // Try Spanish long date formats "viernes, 30 de enero de 2026"
                                    const spanMatch = String(rawFecha).toLowerCase().match(/(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})/);
                                    if (spanMatch) {
                                        const day = parseInt(spanMatch[1], 10);
                                        const monthStr = spanMatch[2].toUpperCase();
                                        const year = parseInt(spanMatch[3], 10);
                                        const monthIdx = MONTH_NAMES.indexOf(monthStr);
                                        if (monthIdx !== -1) {
                                            fechaParsed = new Date(year, monthIdx, day);
                                        }
                                    }
                                }
                            }
                        }

                        let fallbackMonthIdx = -1;
                        const sheetNameUpper = sheetName.toUpperCase();
                        for (let m = 0; m < MONTH_NAMES.length; m++) {
                            if (sheetNameUpper.includes(MONTH_NAMES[m])) {
                                fallbackMonthIdx = m;
                                break;
                            }
                        }

                        if (!isValid(fechaParsed) || fechaParsed.getFullYear() < 2000) {
                            // If we still can't parse the date, fallback to current date or month from sheet
                            const currentYear = new Date().getFullYear();
                            const fallbackMonthToUse = fallbackMonthIdx !== -1 ? fallbackMonthIdx : new Date().getMonth();
                            fechaParsed = new Date(currentYear, fallbackMonthToUse, 1);
                        }

                        if (!isRowValid) continue; 

                        rowCount++;
                        
                        // Extracting month logically
                        const monthName = fallbackMonthIdx !== -1 ? MONTH_NAMES[fallbackMonthIdx] : MONTH_NAMES[getMonth(fechaParsed)];

                        const dims = [largo, ancho, alto];

                        parsedData.push({
                            id: `row-${rowCount}`,
                            originalSheet: sheetName,
                            cliente: String(rawCliente || "GÉNERICO").trim(),
                            fecha: fechaParsed,
                            fechaString: format(fechaParsed, "yyyy-MM-dd"),
                            mes: monthName,
                            dia: format(fechaParsed, "EEEE", { locale: es }).toUpperCase(), 
                            guia: String(rawGuia).trim(),
                            piezas,
                            largo,
                            ancho,
                            alto,
                            pesoVolumen: Number(rawPesoVol) || 0,
                            pesoFisico: Number(rawPesoFis) || 0,
                            destinatario: String(rawDestinatario || "SIN DESTINATARIO").trim(),
                            medidaCaja: `${dims[0]}x${dims[1]}x${dims[2]}`
                        });
                    }
                });

                resolve({ data: parsedData, alerts });

            } catch (error) {
                reject(error);
            }
        };

        reader.onerror = (error) => reject(error);
        reader.readAsBinaryString(file);
    });
}

