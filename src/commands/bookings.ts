import { ReadyDaysAPI } from '../api';
import { getConfig } from '../config';
import type { BookingStatus, CreateBookingInput } from '../types';
import { handleCommandError, printJson, readJsonFile } from '../utils';

export async function listBookings(args: {
  from?: string;
  to?: string;
  status?: BookingStatus;
  staffId?: string;
  serviceId?: string;
  customerId?: string;
  locationId?: string;
  limit?: number;
  page?: number;
}) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.listBookings({
      from: args.from,
      to: args.to,
      status: args.status,
      staffId: args.staffId,
      serviceId: args.serviceId,
      customerId: args.customerId,
      locationId: args.locationId,
      limit: args.limit,
      page: args.page,
    });
    printJson(result);
  } catch (error) {
    handleCommandError('bookings:list', error);
  }
}

export async function getBooking(args: { id: string }) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.getBooking(args.id);
    printJson(result);
  } catch (error) {
    handleCommandError('bookings:get', error);
  }
}

export async function createBooking(args: {
  json?: string;
  serviceId?: string;
  start?: string;
  end?: string;
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  staffId?: string;
  locationId?: string;
  status?: BookingStatus;
  notes?: string;
  notify?: boolean;
}) {
  try {
    let payload: CreateBookingInput;

    if (args.json) {
      payload = readJsonFile<CreateBookingInput>(args.json);
    } else {
      if (!args.serviceId) {
        throw new Error('--service-id is required unless --json is provided.');
      }
      if (!args.start) {
        throw new Error('--start (ISO 8601 timestamp) is required unless --json is provided.');
      }
      if (!args.customerId && !args.customerName) {
        throw new Error(
          'Provide either --customer-id or --customer-name (with optional --customer-email / --customer-phone).'
        );
      }

      payload = {
        serviceId: args.serviceId,
        start: args.start,
        ...(args.end ? { end: args.end } : {}),
        ...(args.customerId ? { customerId: args.customerId } : {}),
        ...(!args.customerId
          ? {
              customer: {
                name: args.customerName,
                ...(args.customerEmail ? { email: args.customerEmail } : {}),
                ...(args.customerPhone ? { phone: args.customerPhone } : {}),
              },
            }
          : {}),
        ...(args.staffId ? { staffId: args.staffId } : {}),
        ...(args.locationId ? { locationId: args.locationId } : {}),
        ...(args.status ? { status: args.status } : {}),
        ...(args.notes ? { notes: args.notes } : {}),
        ...(args.notify !== undefined ? { notify: args.notify } : {}),
      };
    }

    const api = new ReadyDaysAPI(getConfig());
    const result = await api.createBooking(payload);
    printJson(result);
  } catch (error) {
    handleCommandError('bookings:create', error);
  }
}

export async function rescheduleBooking(args: {
  id: string;
  start: string;
  end?: string;
  staffId?: string;
  notify?: boolean;
}) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.rescheduleBooking(args.id, {
      start: args.start,
      ...(args.end ? { end: args.end } : {}),
      ...(args.staffId ? { staffId: args.staffId } : {}),
      ...(args.notify !== undefined ? { notify: args.notify } : {}),
    });
    printJson(result);
  } catch (error) {
    handleCommandError('bookings:reschedule', error);
  }
}

export async function updateBookingStatus(args: {
  id: string;
  status: BookingStatus;
  reason?: string;
  notify?: boolean;
}) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.updateBookingStatus(args.id, {
      status: args.status,
      ...(args.reason ? { reason: args.reason } : {}),
      ...(args.notify !== undefined ? { notify: args.notify } : {}),
    });
    printJson(result);
  } catch (error) {
    handleCommandError('bookings:status', error);
  }
}

export async function cancelBooking(args: {
  id: string;
  reason?: string;
  notify?: boolean;
}) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.cancelBooking(args.id, {
      ...(args.reason ? { reason: args.reason } : {}),
      ...(args.notify !== undefined ? { notify: args.notify } : {}),
    });
    printJson(result);
  } catch (error) {
    handleCommandError('bookings:cancel', error);
  }
}
