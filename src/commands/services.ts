import { ReadyDaysMcpClient } from '../mcp-client';
import { APPOINTMENT_LOCATIONS } from '../types';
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

function parseServiceLocations(raw?: string | string[]): string[] | undefined {
  const locs = parseCsv(raw);
  if (!locs) return undefined;
  for (const loc of locs) {
    if (!(APPOINTMENT_LOCATIONS as readonly string[]).includes(loc)) {
      throw new Error(
        `Invalid location "${loc}". Allowed values: ${APPOINTMENT_LOCATIONS.join(', ')}.`
      );
    }
  }
  return locs;
}

export async function listServices() {
  try {
    printJson(await client().callTool('services_list', {}));
  } catch (error) {
    handleCommandError('services:list', error);
  }
}

export async function createService(args: {
  json?: string;
  name?: string;
  description?: string;
  duration?: number;
  priceCents?: number;
  professionalIds?: string | string[];
  locations?: string | string[];
  locationIds?: string | string[];
  taxRateId?: string;
  serviceCategoryId?: string;
  addonOnly?: boolean;
  active?: boolean;
}) {
  try {
    let payload: Record<string, unknown>;
    if (args.json) {
      payload = readJsonFile<Record<string, unknown>>(args.json);
    } else {
      if (!args.name) throw new Error('--name is required unless --json is provided.');
      if (args.duration === undefined) {
        throw new Error('--duration (minutes, 0–480) is required unless --json is provided.');
      }

      const professionalIds = parseCsv(args.professionalIds);
      const locations = parseServiceLocations(args.locations);
      const locationIds = parseCsv(args.locationIds);

      payload = {
        name: args.name,
        durationMinutes: args.duration,
        ...(args.description !== undefined ? { description: args.description } : {}),
        ...(args.priceCents !== undefined ? { priceCents: args.priceCents } : {}),
        ...(professionalIds !== undefined ? { professionalIds } : {}),
        ...(locations !== undefined ? { locations } : {}),
        ...(locationIds !== undefined ? { locationIds } : {}),
        ...(args.taxRateId !== undefined ? { taxRateId: args.taxRateId } : {}),
        ...(args.serviceCategoryId !== undefined
          ? { serviceCategoryId: args.serviceCategoryId }
          : {}),
        ...(args.addonOnly !== undefined ? { addonOnly: args.addonOnly } : {}),
        ...(args.active !== undefined ? { active: args.active } : {}),
      };
    }

    printJson(await client().callTool('services_create', payload));
  } catch (error) {
    handleCommandError('services:create', error);
  }
}

export async function updateService(args: {
  id: string;
  json?: string;
  name?: string;
  description?: string;
  duration?: number;
  priceCents?: number;
  clearPrice?: boolean;
  professionalIds?: string | string[];
  locations?: string | string[];
  locationIds?: string | string[];
  taxRateId?: string;
  serviceCategoryId?: string;
  addonOnly?: boolean;
  active?: boolean;
}) {
  try {
    let payload: Record<string, unknown>;
    if (args.json) {
      payload = { id: args.id, ...readJsonFile<Record<string, unknown>>(args.json) };
    } else {
      const professionalIds = parseCsv(args.professionalIds);
      const locations = parseServiceLocations(args.locations);
      const locationIds = parseCsv(args.locationIds);

      payload = {
        id: args.id,
        ...(args.name !== undefined ? { name: args.name } : {}),
        ...(args.description !== undefined ? { description: args.description } : {}),
        ...(args.duration !== undefined ? { durationMinutes: args.duration } : {}),
        ...(args.clearPrice
          ? { priceCents: null }
          : args.priceCents !== undefined
            ? { priceCents: args.priceCents }
            : {}),
        ...(professionalIds !== undefined ? { professionalIds } : {}),
        ...(locations !== undefined ? { locations } : {}),
        ...(locationIds !== undefined ? { locationIds } : {}),
        ...(args.taxRateId !== undefined ? { taxRateId: args.taxRateId } : {}),
        ...(args.serviceCategoryId !== undefined
          ? { serviceCategoryId: args.serviceCategoryId }
          : {}),
        ...(args.addonOnly !== undefined ? { addonOnly: args.addonOnly } : {}),
        ...(args.active !== undefined ? { active: args.active } : {}),
      };

      if (Object.keys(payload).length <= 1) {
        throw new Error('Provide at least one field to update or pass --json.');
      }
    }

    printJson(await client().callTool('services_update', payload));
  } catch (error) {
    handleCommandError('services:update', error);
  }
}
