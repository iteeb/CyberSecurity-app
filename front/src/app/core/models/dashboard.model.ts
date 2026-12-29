import { Severity } from "./vulnerability.model";

export interface ChartPoint {
  label: string;
  value: number;
}

export interface DashboardStats {
  totalVulnerabilities: number;
  criticalCount: number;
  endOfLifeCount: number;
  averageCvss: number;
  bySeverity: ChartPoint[];
  byVendor: ChartPoint[];
  byMonth: ChartPoint[];
}


export interface DashboardFilter {
  severity?: string; 
  vendor?: string;
  monthFrom?: string; 
  monthTo?: string;
}