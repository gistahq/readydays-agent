import { ReadyDaysMcpClient } from '../mcp-client';
import type { ExceptionAudience } from '../types';
import {
  getCliVersion,
  handleCommandError,
  parseMinutes,
  printJson,
} from '../utils';

function client(): ReadyDaysMcpClient {
  return new ReadyDaysMcpClient(getCliVersion());
}

// =========================================================================
// Schedules
// =========================================================================

export async function viewSchedules(args: {
  from?: string;
  days?: number;
  locationId?: string;
}) {
  try {
    printJson(
      await client().callTool('schedules_view', {
        from: args.from,
        days: args.days,
        locationId: args.locationId,
      })
    );
  } catch (error) {
    handleCommandError('schedules:view', error);
  }
}

// =========================================================================
// Shifts (draft -> publish workflow)
// =========================================================================

export async function listShifts(args: { weekStart: string; locationId?: string }) {
  try {
    printJson(
      await client().callTool('shifts_list', {
        weekStart: args.weekStart,
        locationId: args.locationId,
      })
    );
  } catch (error) {
    handleCommandError('shifts:list', error);
  }
}

export async function createShift(args: {
  date: string;
  start: string;
  end: string;
  professionalId?: string;
  open?: boolean;
  locationId?: string;
}) {
  try {
    const startMin = parseMinutes(args.start, '--start', 0, 1439);
    const endMin = parseMinutes(args.end, '--end', 1, 2160);
    printJson(
      await client().callTool('shifts_create', {
        date: args.date,
        start: startMin,
        end: endMin,
        professionalId: args.open ? null : args.professionalId ?? null,
        locationId: args.locationId ?? null,
      })
    );
  } catch (error) {
    handleCommandError('shifts:create', error);
  }
}

export async function updateShift(args: {
  id: string;
  professionalId?: string;
  open?: boolean;
  locationId?: string;
  date?: string;
  start?: string;
  end?: string;
}) {
  try {
    const startMin = parseMinutes(args.start, '--start', 0, 1439);
    const endMin = parseMinutes(args.end, '--end', 1, 2160);
    const payload: Record<string, unknown> = {
      id: args.id,
      ...(args.open
        ? { professionalId: null }
        : args.professionalId !== undefined
          ? { professionalId: args.professionalId }
          : {}),
      ...(args.locationId !== undefined ? { locationId: args.locationId } : {}),
      ...(args.date !== undefined ? { date: args.date } : {}),
      ...(startMin !== undefined ? { start: startMin } : {}),
      ...(endMin !== undefined ? { end: endMin } : {}),
    };

    if (Object.keys(payload).length <= 1) {
      throw new Error('Provide at least one field to update (--professional-id, --open, --location-id, --date, --start, --end).');
    }

    printJson(await client().callTool('shifts_update', payload));
  } catch (error) {
    handleCommandError('shifts:update', error);
  }
}

export async function removeShift(args: { id: string }) {
  try {
    printJson(await client().callTool('shifts_remove', { id: args.id }));
  } catch (error) {
    handleCommandError('shifts:remove', error);
  }
}

export async function publishShifts(args: { weekStart: string; locationId?: string }) {
  try {
    printJson(
      await client().callTool('shifts_publish', {
        weekStart: args.weekStart,
        locationId: args.locationId,
      })
    );
  } catch (error) {
    handleCommandError('shifts:publish', error);
  }
}

// =========================================================================
// Leave
// =========================================================================

export async function listLeave(args: {
  from?: string;
  to?: string;
  limit?: number;
}) {
  try {
    printJson(
      await client().callTool('leave_list', {
        from: args.from,
        to: args.to,
        limit: args.limit,
      })
    );
  } catch (error) {
    handleCommandError('leave:list', error);
  }
}

export async function getLeaveBalance(args: {
  professionalId?: string;
  year?: string;
}) {
  try {
    printJson(
      await client().callTool('leave_balance', {
        professionalId: args.professionalId,
        year: args.year,
      })
    );
  } catch (error) {
    handleCommandError('leave:balance', error);
  }
}

export async function listLeaveCategories() {
  try {
    printJson(await client().callTool('leave_categories', {}));
  } catch (error) {
    handleCommandError('leave:categories', error);
  }
}

export async function requestLeave(args: {
  professionalId: string;
  categoryId: string;
  from: string;
  to: string;
  allDay?: boolean;
  startMin?: string;
  endMin?: string;
}) {
  try {
    const startMin = parseMinutes(args.startMin, '--start-min', 0, 1440);
    const endMin = parseMinutes(args.endMin, '--end-min', 0, 1440);
    const allDay =
      args.allDay !== undefined
        ? args.allDay
        : startMin === undefined && endMin === undefined;

    printJson(
      await client().callTool('leave_request', {
        professionalId: args.professionalId,
        categoryId: args.categoryId,
        from: args.from,
        to: args.to,
        allDay,
        ...(startMin !== undefined ? { startMin } : {}),
        ...(endMin !== undefined ? { endMin } : {}),
      })
    );
  } catch (error) {
    handleCommandError('leave:request', error);
  }
}

export async function approveLeave(args: {
  id: string;
  approve: boolean;
  note?: string;
}) {
  try {
    printJson(
      await client().callTool('leave_approve', {
        id: args.id,
        approve: args.approve,
        note: args.note,
      })
    );
  } catch (error) {
    handleCommandError('leave:approve', error);
  }
}

export async function cancelLeave(args: { id: string }) {
  try {
    printJson(await client().callTool('leave_cancel', { id: args.id }));
  } catch (error) {
    handleCommandError('leave:cancel', error);
  }
}

// =========================================================================
// Time Off & Business Closures (Exceptions)
// =========================================================================

export async function listTimeOff(args: {
  from?: string;
  to?: string;
  limit?: number;
}) {
  try {
    printJson(
      await client().callTool('time_off_list', {
        from: args.from,
        to: args.to,
        limit: args.limit,
      })
    );
  } catch (error) {
    handleCommandError('time-off:list', error);
  }
}

export async function addTimeOff(args: {
  professionalId?: string;
  businessWide?: boolean;
  from: string;
  to: string;
  allDay?: boolean;
  startMin?: string;
  endMin?: string;
  reason?: string;
  audience?: ExceptionAudience;
}) {
  try {
    if (!args.businessWide && !args.professionalId) {
      throw new Error(
        'Pass either --professional-id <id> or --business-wide (to close the entire business).'
      );
    }

    const startMin = parseMinutes(args.startMin, '--start-min', 0, 1440);
    const endMin = parseMinutes(args.endMin, '--end-min', 0, 1440);
    const allDay =
      args.allDay !== undefined
        ? args.allDay
        : startMin === undefined && endMin === undefined;

    printJson(
      await client().callTool('time_off_add', {
        professionalId: args.businessWide ? null : args.professionalId!,
        from: args.from,
        to: args.to,
        allDay,
        ...(startMin !== undefined ? { startMin } : {}),
        ...(endMin !== undefined ? { endMin } : {}),
        reason: args.reason,
        audience: args.audience,
      })
    );
  } catch (error) {
    handleCommandError('time-off:add', error);
  }
}

export async function removeTimeOff(args: { id: string }) {
  try {
    printJson(await client().callTool('time_off_remove', { id: args.id }));
  } catch (error) {
    handleCommandError('time-off:remove', error);
  }
}
