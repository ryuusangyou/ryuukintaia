export enum Role {
  ADMIN = 'ADMIN',
  EMPLOYEE = 'EMPLOYEE'
}

export interface User {
  id: string;
  name: string;
  loginId: string;
  password: string; // In a real app, hash this!
  role: Role;
}

export interface GeoLocation {
  lat: number;
  lng: number;
  timestamp: number;
}

export interface BreakTime {
  start: string; // ISO string
  end: string | null; // ISO string
}

export interface TimeRecord {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  clockIn: string | null; // ISO string
  clockOut: string | null; // ISO string
  breaks: BreakTime[];
  locationIn?: GeoLocation;
  locationOut?: GeoLocation;
}

export interface AppState {
  users: User[];
  records: TimeRecord[];
  currentUser: User | null;
}
