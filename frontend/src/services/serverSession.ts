import type { User } from '../types';
import { request } from '../adminApi';

export async function currentUser(): Promise<User> {
  const u = await request<{
    id: number;
    full_name: string;
    email: string;
    role: User['role'];
    region_code: string | null;
    pvz_code: string | null;
  }>('/auth/me');
  return {
    id: String(u.id),
    name: u.full_name,
    email: u.email,
    role: u.role,
    region: u.region_code,
    pvzIds: u.pvz_code ? [u.pvz_code] : [],
  };
}
