export interface ReadyDaysConfig {
  apiKey: string;
  apiUrl: string;
}

export interface StoredCredentials {
  apiKey: string;
  apiUrl: string;
  businessId?: string;
  updatedAt: string;
}

export type AuthSource = 'env' | 'credentials' | 'none';

export interface AuthStatusResult {
  authenticated: boolean;
  source: AuthSource;
  apiUrl: string;
  apiKeyPreview?: string;
  credentialsFile?: string;
  businessId?: string;
}

export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'cancelled'
  | 'completed'
  | 'no_show';

export interface CustomerInput {
  id?: string;
  name?: string;
  email?: string;
  phone?: string;
  notes?: string;
}

export interface Booking {
  id: string;
  serviceId: string;
  customerId?: string;
  customer?: CustomerInput;
  staffId?: string;
  locationId?: string;
  start: string;
  end?: string;
  status: BookingStatus;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface ListBookingsParams {
  from?: string;
  to?: string;
  status?: BookingStatus;
  staffId?: string;
  serviceId?: string;
  customerId?: string;
  locationId?: string;
  limit?: number;
  page?: number;
}

export interface CreateBookingInput {
  serviceId: string;
  start: string;
  end?: string;
  customerId?: string;
  customer?: Omit<CustomerInput, 'id'>;
  staffId?: string;
  locationId?: string;
  status?: BookingStatus;
  notes?: string;
  notify?: boolean;
  [key: string]: unknown;
}

export interface RescheduleBookingInput {
  start: string;
  end?: string;
  staffId?: string;
  notify?: boolean;
}

export interface UpdateBookingStatusInput {
  status: BookingStatus;
  reason?: string;
  notify?: boolean;
}

export interface AvailabilityQuery {
  serviceId: string;
  date?: string;
  from?: string;
  to?: string;
  staffId?: string;
  locationId?: string;
  timezone?: string;
}

export interface AvailabilitySlot {
  start: string;
  end: string;
  staffId?: string;
  locationId?: string;
  [key: string]: unknown;
}

export interface ListServicesParams {
  locationId?: string;
  staffId?: string;
  active?: boolean;
}

export interface ServiceInput {
  name: string;
  durationMinutes: number;
  price?: number;
  currency?: string;
  description?: string;
  locationId?: string;
  active?: boolean;
  [key: string]: unknown;
}

export interface ServiceUpdateInput {
  name?: string;
  durationMinutes?: number;
  price?: number;
  currency?: string;
  description?: string;
  locationId?: string;
  active?: boolean;
  [key: string]: unknown;
}

export interface ListCustomersParams {
  search?: string;
  limit?: number;
  page?: number;
}

export interface CreateCustomerInput {
  name: string;
  email?: string;
  phone?: string;
  notes?: string;
  [key: string]: unknown;
}

export interface UpdateCustomerInput {
  name?: string;
  email?: string;
  phone?: string;
  notes?: string;
  [key: string]: unknown;
}

export interface WorkingHoursRange {
  start: string;
  end: string;
}

export interface WorkingHoursSchedule {
  monday?: WorkingHoursRange[];
  tuesday?: WorkingHoursRange[];
  wednesday?: WorkingHoursRange[];
  thursday?: WorkingHoursRange[];
  friday?: WorkingHoursRange[];
  saturday?: WorkingHoursRange[];
  sunday?: WorkingHoursRange[];
  timezone?: string;
  [key: string]: unknown;
}

export interface HoursQuery {
  staffId?: string;
  locationId?: string;
}

export interface ListTimeOffParams {
  staffId?: string;
  from?: string;
  to?: string;
}

export interface CreateTimeOffInput {
  start: string;
  end: string;
  staffId?: string;
  locationId?: string;
  reason?: string;
}
