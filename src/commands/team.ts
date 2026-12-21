import { ReadyDaysAPI } from '../api';
import { getConfig } from '../config';
import type { WorkingHoursSchedule } from '../types';
import { handleCommandError, parseJsonString, printJson, readJsonFile } from '../utils';

export async function listLocations() {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.listLocations();
    printJson(result);
  } catch (error) {
    handleCommandError('locations:list', error);
  }
}

export async function listTeam(args: { locationId?: string }) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.listTeam({ locationId: args.locationId });
    printJson(result);
  } catch (error) {
    handleCommandError('team:list', error);
  }
}

export async function getWorkingHours(args: {
  staffId?: string;
  locationId?: string;
}) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.getWorkingHours({
      staffId: args.staffId,
      locationId: args.locationId,
    });
    printJson(result);
  } catch (error) {
    handleCommandError('hours:get', error);
  }
}

export async function setWorkingHours(args: {
  json?: string;
  schedule?: string;
  staffId?: string;
  locationId?: string;
}) {
  try {
    let payload: WorkingHoursSchedule;

    if (args.json) {
      payload = readJsonFile<WorkingHoursSchedule>(args.json);
    } else if (args.schedule) {
      payload = parseJsonString<WorkingHoursSchedule>(args.schedule, '--schedule');
    } else {
      throw new Error('Provide either --json <file> or --schedule <json-string>.');
    }

    const api = new ReadyDaysAPI(getConfig());
    const result = await api.setWorkingHours(payload, {
      staffId: args.staffId,
      locationId: args.locationId,
    });
    printJson(result);
  } catch (error) {
    handleCommandError('hours:set', error);
  }
}

export async function listTimeOff(args: {
  staffId?: string;
  from?: string;
  to?: string;
}) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.listTimeOff({
      staffId: args.staffId,
      from: args.from,
      to: args.to,
    });
    printJson(result);
  } catch (error) {
    handleCommandError('timeoff:list', error);
  }
}

export async function createTimeOff(args: {
  start: string;
  end: string;
  staffId?: string;
  locationId?: string;
  reason?: string;
}) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.createTimeOff({
      start: args.start,
      end: args.end,
      ...(args.staffId ? { staffId: args.staffId } : {}),
      ...(args.locationId ? { locationId: args.locationId } : {}),
      ...(args.reason ? { reason: args.reason } : {}),
    });
    printJson(result);
  } catch (error) {
    handleCommandError('timeoff:create', error);
  }
}

export async function deleteTimeOff(args: { id: string }) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.deleteTimeOff(args.id);
    printJson(result);
  } catch (error) {
    handleCommandError('timeoff:delete', error);
  }
}
