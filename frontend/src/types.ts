export interface Pvz {
  id: string;
  name: string;
  address: string;
  region: string;
  coordinates: [number, number] | null; // Долгота, широта — порядок Яндекс Карт.
  operations: number | null;
  capacity: number | null;
  isOpen: boolean;
}
export type LoadStatus = 'normal' | 'busy' | 'overloaded' | 'closed' | 'unknown';

export interface PvzFiltersState {
  query: string;
  region: string;
  status: LoadStatus | '';
  sort: 'id' | 'load';
}

export type Role = 'operator' | 'supervisor' | 'analyst' | 'admin';
export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  region: string | null;
  pvzIds: string[];
}
export type OperationType = 'receipt' | 'issuance' | 'return';
export interface OperationInput {
  pvzId: string;
  type: OperationType;
  identifier: string;
  at: string; // ISO или 'YYYY-MM-DDTHH'
}
export type SubmitResult =
  | { ok: true; message: string; duplicate?: false }
  | {
      ok: false;
      message: string;
      reason: 'duplicate' | 'closed' | 'forbidden' | 'invalid';
    };
export interface HourLoad {
  date: string;
  hour: number;
  operations: number;
  capacity: number;
  load: number | null;
  closed: boolean;
  hasData: boolean;
}
export interface DashboardData {
  cells: HourLoad[];
  k1: number | null;
  k2: number | null;
}
export interface ReportRow {
  date: string;
  hour: number;
  operations: number;
  capacity: number;
  loadPercent: number | null;
  closed?: boolean;
}
export interface ReportQuery {
  pvzId: string;
  from: string;
  to: string;
  region: string;
  operationType: OperationType | '';
}
export interface NotificationItem {
  id: string;
  pvzId: string;
  severity: 'warning' | 'danger';
  message: string;
  candidate?: boolean;
  created: string;
  takenMeasures: boolean;
}
