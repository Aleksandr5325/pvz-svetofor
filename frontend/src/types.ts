export interface Pvz {
  id: string;
  name: string;
  address: string;
  region: string;
  regionId?: string;
  loadPercent?: number | null;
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
