import { DEFAULT_API_URL, normalizeApiUrl } from './config';
import type {
  AvailabilityQuery,
  CreateBookingInput,
  CreateCustomerInput,
  CreateTimeOffInput,
  HoursQuery,
  ListBookingsParams,
  ListCustomersParams,
  ListServicesParams,
  ListTimeOffParams,
  ReadyDaysConfig,
  RescheduleBookingInput,
  ServiceInput,
  ServiceUpdateInput,
  UpdateBookingStatusInput,
  UpdateCustomerInput,
  WorkingHoursSchedule,
} from './types';

/**
 * Centralized ReadyDays REST API endpoint paths.
 * Update these paths here to match your ReadyDays backend routes.
 */
export const API_PATHS = {
  me: '/v1/me',
  bookings: '/v1/bookings',
  booking: (id: string) => `/v1/bookings/${encodeURIComponent(id)}`,
  bookingReschedule: (id: string) => `/v1/bookings/${encodeURIComponent(id)}/reschedule`,
  bookingStatus: (id: string) => `/v1/bookings/${encodeURIComponent(id)}/status`,
  bookingCancel: (id: string) => `/v1/bookings/${encodeURIComponent(id)}/cancel`,
  availabilitySlots: '/v1/availability/slots',
  services: '/v1/services',
  service: (id: string) => `/v1/services/${encodeURIComponent(id)}`,
  customers: '/v1/customers',
  customer: (id: string) => `/v1/customers/${encodeURIComponent(id)}`,
  locations: '/v1/locations',
  team: '/v1/team',
  hours: '/v1/hours',
  timeOff: '/v1/time-off',
  timeOffEntry: (id: string) => `/v1/time-off/${encodeURIComponent(id)}`,
} as const;

export class ReadyDaysApiError extends Error {
  public readonly status: number;
  public readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(`API Error (${status}): ${message}`);
    this.name = 'ReadyDaysApiError';
    this.status = status;
    this.details = details;
  }
}

export class ReadyDaysAPI {
  private readonly apiKey: string;
  private readonly apiUrl: string;

  constructor(config: ReadyDaysConfig) {
    this.apiKey = config.apiKey;
    this.apiUrl = normalizeApiUrl(config.apiUrl || DEFAULT_API_URL);
  }

  private buildQuery(params: Record<string, string | number | boolean | undefined>): string {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.set(key, String(value));
      }
    }
    const qs = searchParams.toString();
    return qs ? `?${qs}` : '';
  }

  private async request<T = unknown>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.apiUrl}${endpoint}`;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${this.apiKey}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...((options.headers as Record<string, string>) || {}),
    };

    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        headers,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Network request failed for ${url}: ${message}`);
    }

    const contentType = response.headers.get('content-type') || '';
    const rawBody = await response.text();
    let parsedBody: unknown = undefined;

    if (rawBody) {
      if (contentType.includes('application/json')) {
        try {
          parsedBody = JSON.parse(rawBody);
        } catch {
          parsedBody = rawBody;
        }
      } else {
        try {
          parsedBody = JSON.parse(rawBody);
        } catch {
          parsedBody = rawBody;
        }
      }
    }

    if (!response.ok) {
      const errorMessage =
        typeof parsedBody === 'object' &&
        parsedBody !== null &&
        'message' in parsedBody &&
        typeof (parsedBody as { message: unknown }).message === 'string'
          ? (parsedBody as { message: string }).message
          : typeof parsedBody === 'string' && parsedBody.length > 0
            ? parsedBody
            : response.statusText || 'Request failed';

      throw new ReadyDaysApiError(
        response.status,
        errorMessage,
        typeof parsedBody === 'object' ? parsedBody : undefined
      );
    }

    if (response.status === 204 || !rawBody) {
      return { ok: true } as T;
    }

    return parsedBody as T;
  }

  // Account / Auth
  async getMe() {
    return this.request(API_PATHS.me, { method: 'GET' });
  }

  // Bookings
  async listBookings(params: ListBookingsParams = {}) {
    const qs = this.buildQuery({
      from: params.from,
      to: params.to,
      status: params.status,
      staff_id: params.staffId,
      service_id: params.serviceId,
      customer_id: params.customerId,
      location_id: params.locationId,
      limit: params.limit,
      page: params.page,
    });
    return this.request(`${API_PATHS.bookings}${qs}`, { method: 'GET' });
  }

  async getBooking(id: string) {
    return this.request(API_PATHS.booking(id), { method: 'GET' });
  }

  async createBooking(data: CreateBookingInput) {
    return this.request(API_PATHS.bookings, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async rescheduleBooking(id: string, data: RescheduleBookingInput) {
    return this.request(API_PATHS.bookingReschedule(id), {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async updateBookingStatus(id: string, data: UpdateBookingStatusInput) {
    return this.request(API_PATHS.bookingStatus(id), {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async cancelBooking(id: string, data: { reason?: string; notify?: boolean } = {}) {
    return this.request(API_PATHS.bookingCancel(id), {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Availability
  async getAvailabilitySlots(query: AvailabilityQuery) {
    const qs = this.buildQuery({
      service_id: query.serviceId,
      date: query.date,
      from: query.from,
      to: query.to,
      staff_id: query.staffId,
      location_id: query.locationId,
      timezone: query.timezone,
    });
    return this.request(`${API_PATHS.availabilitySlots}${qs}`, { method: 'GET' });
  }

  // Services
  async listServices(params: ListServicesParams = {}) {
    const qs = this.buildQuery({
      location_id: params.locationId,
      staff_id: params.staffId,
      active: params.active,
    });
    return this.request(`${API_PATHS.services}${qs}`, { method: 'GET' });
  }

  async getService(id: string) {
    return this.request(API_PATHS.service(id), { method: 'GET' });
  }

  async createService(data: ServiceInput) {
    return this.request(API_PATHS.services, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateService(id: string, data: ServiceUpdateInput) {
    return this.request(API_PATHS.service(id), {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async deleteService(id: string) {
    return this.request(API_PATHS.service(id), { method: 'DELETE' });
  }

  // Customers
  async listCustomers(params: ListCustomersParams = {}) {
    const qs = this.buildQuery({
      search: params.search,
      limit: params.limit,
      page: params.page,
    });
    return this.request(`${API_PATHS.customers}${qs}`, { method: 'GET' });
  }

  async getCustomer(id: string) {
    return this.request(API_PATHS.customer(id), { method: 'GET' });
  }

  async createCustomer(data: CreateCustomerInput) {
    return this.request(API_PATHS.customers, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateCustomer(id: string, data: UpdateCustomerInput) {
    return this.request(API_PATHS.customer(id), {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  // Locations, Team, Working Hours, and Time Off
  async listLocations() {
    return this.request(API_PATHS.locations, { method: 'GET' });
  }

  async listTeam(params: { locationId?: string } = {}) {
    const qs = this.buildQuery({
      location_id: params.locationId,
    });
    return this.request(`${API_PATHS.team}${qs}`, { method: 'GET' });
  }

  async getWorkingHours(query: HoursQuery = {}) {
    const qs = this.buildQuery({
      staff_id: query.staffId,
      location_id: query.locationId,
    });
    return this.request(`${API_PATHS.hours}${qs}`, { method: 'GET' });
  }

  async setWorkingHours(schedule: WorkingHoursSchedule, query: HoursQuery = {}) {
    const qs = this.buildQuery({
      staff_id: query.staffId,
      location_id: query.locationId,
    });
    return this.request(`${API_PATHS.hours}${qs}`, {
      method: 'PUT',
      body: JSON.stringify(schedule),
    });
  }

  async listTimeOff(params: ListTimeOffParams = {}) {
    const qs = this.buildQuery({
      staff_id: params.staffId,
      from: params.from,
      to: params.to,
    });
    return this.request(`${API_PATHS.timeOff}${qs}`, { method: 'GET' });
  }

  async createTimeOff(data: CreateTimeOffInput) {
    return this.request(API_PATHS.timeOff, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async deleteTimeOff(id: string) {
    return this.request(API_PATHS.timeOffEntry(id), { method: 'DELETE' });
  }
}
