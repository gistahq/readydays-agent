import { ReadyDaysMcpClient } from '../mcp-client';
import {
  getCliVersion,
  handleCommandError,
  printJson,
  readJsonFile,
} from '../utils';

function client(): ReadyDaysMcpClient {
  return new ReadyDaysMcpClient(getCliVersion());
}

// =========================================================================
// Properties
// =========================================================================

export async function listProperties() {
  try {
    printJson(await client().callTool('properties_list', {}));
  } catch (error) {
    handleCommandError('properties:list', error);
  }
}

export async function getPropertyCalendar(args: {
  propertyId: string;
  from?: string;
  days?: number;
}) {
  try {
    printJson(
      await client().callTool('properties_calendar', {
        propertyId: args.propertyId,
        from: args.from,
        days: args.days,
      })
    );
  } catch (error) {
    handleCommandError('properties:calendar', error);
  }
}

export async function blockProperty(args: {
  unitId: string;
  from: string;
  to: string;
  slot?: number;
}) {
  try {
    printJson(
      await client().callTool('properties_block', {
        unitId: args.unitId,
        from: args.from,
        to: args.to,
        ...(args.slot !== undefined ? { slot: args.slot } : {}),
      })
    );
  } catch (error) {
    handleCommandError('properties:block', error);
  }
}

export async function unblockProperty(args: { id: string }) {
  try {
    printJson(await client().callTool('properties_unblock', { id: args.id }));
  } catch (error) {
    handleCommandError('properties:unblock', error);
  }
}

// =========================================================================
// Reservations (Holiday Stays)
// =========================================================================

export async function listReservations(args: {
  from?: string;
  to?: string;
  propertyId?: string;
  limit?: number;
  offset?: number;
}) {
  try {
    printJson(
      await client().callTool('reservations_list', {
        from: args.from,
        to: args.to,
        propertyId: args.propertyId,
        limit: args.limit,
        offset: args.offset,
      })
    );
  } catch (error) {
    handleCommandError('reservations:list', error);
  }
}

export async function searchReservations(args: {
  checkIn: string;
  checkOut: string;
  guests: number;
  pets?: number;
  propertyId?: string;
}) {
  try {
    printJson(
      await client().callTool('reservations_search', {
        checkIn: args.checkIn,
        checkOut: args.checkOut,
        guests: args.guests,
        pets: args.pets,
        propertyId: args.propertyId,
      })
    );
  } catch (error) {
    handleCommandError('reservations:search', error);
  }
}

export async function createReservation(args: {
  json?: string;
  unitId?: string;
  checkIn?: string;
  checkOut?: string;
  guests?: number;
  pets?: number;
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
}) {
  try {
    let payload: Record<string, unknown>;
    if (args.json) {
      payload = readJsonFile<Record<string, unknown>>(args.json);
    } else {
      if (!args.unitId) throw new Error('--unit-id is required unless --json is provided.');
      if (!args.checkIn) throw new Error('--check-in (YYYY-MM-DD) is required unless --json is provided.');
      if (!args.checkOut) throw new Error('--check-out (YYYY-MM-DD) is required unless --json is provided.');
      if (args.guests === undefined) throw new Error('--guests is required unless --json is provided.');
      if (!args.customerId && !args.customerName) {
        throw new Error('Provide either --customer-id or --customer-name.');
      }

      payload = {
        unitId: args.unitId,
        checkIn: args.checkIn,
        checkOut: args.checkOut,
        guests: args.guests,
        ...(args.pets !== undefined ? { pets: args.pets } : {}),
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
      };
    }

    printJson(await client().callTool('reservations_create', payload));
  } catch (error) {
    handleCommandError('reservations:create', error);
  }
}

export async function quoteReservationChange(args: {
  id: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  pets?: number;
  unitId?: string;
}) {
  try {
    printJson(
      await client().callTool('reservations_quote_change', {
        id: args.id,
        unitId: args.unitId,
        checkIn: args.checkIn,
        checkOut: args.checkOut,
        guests: args.guests,
        pets: args.pets,
      })
    );
  } catch (error) {
    handleCommandError('reservations:quote-change', error);
  }
}

export async function updateReservation(args: {
  id: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  expectedTotalCents: number;
  pets?: number;
  unitId?: string;
}) {
  try {
    printJson(
      await client().callTool('reservations_update', {
        id: args.id,
        unitId: args.unitId,
        checkIn: args.checkIn,
        checkOut: args.checkOut,
        guests: args.guests,
        pets: args.pets,
        expectedTotalCents: args.expectedTotalCents,
      })
    );
  } catch (error) {
    handleCommandError('reservations:update', error);
  }
}

export async function confirmReservation(args: { id: string }) {
  try {
    printJson(await client().callTool('reservations_confirm', { id: args.id }));
  } catch (error) {
    handleCommandError('reservations:confirm', error);
  }
}

export async function completeReservation(args: { id: string }) {
  try {
    printJson(await client().callTool('reservations_complete', { id: args.id }));
  } catch (error) {
    handleCommandError('reservations:complete', error);
  }
}

export async function cancelReservation(args: { id: string }) {
  try {
    printJson(await client().callTool('reservations_cancel', { id: args.id }));
  } catch (error) {
    handleCommandError('reservations:cancel', error);
  }
}
