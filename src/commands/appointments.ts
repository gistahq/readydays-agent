import { ReadyDaysMcpClient } from '../mcp-client';
import type {
  AppointmentLocation,
  AppointmentStatus,
  StaffCancelReason,
} from '../types';
import { APPOINTMENT_STATUSES } from '../types';
import {
  getCliVersion,
  handleCommandError,
  parseCsv,
  printJson,
  readJsonFile,
} from '../utils';

function client(): ReadyDaysMcpClient {
  return new ReadyDaysMcpClient(getCliVersion());
}

export async function listAppointments(args: {
  from?: string;
  to?: string;
  professionalId?: string;
  status?: string | string[];
  limit?: number;
  offset?: number;
}) {
  try {
    const statuses = parseCsv(args.status);
    if (statuses) {
      for (const s of statuses) {
        if (!(APPOINTMENT_STATUSES as readonly string[]).includes(s)) {
          throw new Error(
            `Invalid status "${s}". Allowed values: ${APPOINTMENT_STATUSES.join(', ')}.`
          );
        }
      }
    }

    printJson(
      await client().callTool('appointments_list', {
        from: args.from,
        to: args.to,
        professionalId: args.professionalId,
        status: statuses as AppointmentStatus[] | undefined,
        limit: args.limit,
        offset: args.offset,
      })
    );
  } catch (error) {
    handleCommandError('appointments:list', error);
  }
}

export async function getAppointmentSlots(args: {
  serviceId: string;
  professionalId: string;
  date: string;
  locationId?: string;
  excludeId?: string;
}) {
  try {
    printJson(
      await client().callTool('appointments_slots', {
        serviceId: args.serviceId,
        professionalId: args.professionalId,
        date: args.date,
        locationId: args.locationId,
        excludeId: args.excludeId,
      })
    );
  } catch (error) {
    handleCommandError('appointments:slots', error);
  }
}

export async function createAppointment(args: {
  json?: string;
  serviceId?: string;
  professionalId?: string;
  start?: string;
  location?: AppointmentLocation;
  locationId?: string;
  address?: string;
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  outsideHours?: boolean;
}) {
  try {
    let payload: Record<string, unknown>;

    if (args.json) {
      payload = readJsonFile<Record<string, unknown>>(args.json);
    } else {
      if (!args.serviceId) throw new Error('--service-id is required unless --json is provided.');
      if (!args.professionalId) {
        throw new Error('--professional-id (ID or "any") is required unless --json is provided.');
      }
      if (!args.start) {
        throw new Error('--start (ISO-8601 timestamp with offset) is required unless --json is provided.');
      }
      if (!args.customerId && !args.customerName) {
        throw new Error('Provide either --customer-id or --customer-name.');
      }

      payload = {
        serviceId: args.serviceId,
        professionalId: args.professionalId,
        start: args.start,
        location: args.location || 'in_person',
        ...(args.customerId ? { customerId: args.customerId } : {}),
        ...(!args.customerId
          ? {
              newCustomer: {
                name: args.customerName,
                ...(args.customerEmail ? { email: args.customerEmail } : {}),
                ...(args.customerPhone ? { phone: args.customerPhone } : {}),
              },
            }
          : {}),
        ...(args.locationId !== undefined ? { locationId: args.locationId } : {}),
        ...(args.address !== undefined ? { address: args.address } : {}),
        ...(args.outsideHours !== undefined ? { outsideHours: args.outsideHours } : {}),
      };
    }

    printJson(await client().callTool('appointments_create', payload));
  } catch (error) {
    handleCommandError('appointments:create', error);
  }
}

export async function confirmAppointment(args: { id: string }) {
  try {
    printJson(await client().callTool('appointments_confirm', { id: args.id }));
  } catch (error) {
    handleCommandError('appointments:confirm', error);
  }
}

export async function completeAppointment(args: { id: string }) {
  try {
    printJson(await client().callTool('appointments_complete', { id: args.id }));
  } catch (error) {
    handleCommandError('appointments:complete', error);
  }
}

export async function rescheduleAppointment(args: {
  id: string;
  start?: string;
  professionalId?: string;
  serviceId?: string;
  location?: AppointmentLocation;
  address?: string;
  outsideHours?: boolean;
}) {
  try {
    const payload: Record<string, unknown> = {
      id: args.id,
      ...(args.start !== undefined ? { start: args.start } : {}),
      ...(args.professionalId !== undefined ? { professionalId: args.professionalId } : {}),
      ...(args.serviceId !== undefined ? { serviceId: args.serviceId } : {}),
      ...(args.location !== undefined ? { location: args.location } : {}),
      ...(args.address !== undefined ? { address: args.address } : {}),
      ...(args.outsideHours !== undefined ? { outsideHours: args.outsideHours } : {}),
    };

    if (Object.keys(payload).length <= 1) {
      throw new Error('Provide at least one field to reschedule (--start, --professional-id, --service-id, --location, or --address).');
    }

    printJson(await client().callTool('appointments_reschedule', payload));
  } catch (error) {
    handleCommandError('appointments:reschedule', error);
  }
}

export async function cancelAppointment(args: {
  id: string;
  reason?: StaffCancelReason;
  note?: string;
}) {
  try {
    printJson(
      await client().callTool('appointments_cancel', {
        id: args.id,
        ...(args.reason !== undefined ? { reason: args.reason } : {}),
        ...(args.note !== undefined ? { note: args.note } : {}),
      })
    );
  } catch (error) {
    handleCommandError('appointments:cancel', error);
  }
}

export async function markAppointmentNoShow(args: { id: string; noShow: boolean }) {
  try {
    printJson(
      await client().callTool('appointments_no_show', {
        id: args.id,
        noShow: args.noShow,
      })
    );
  } catch (error) {
    handleCommandError('appointments:no-show', error);
  }
}
