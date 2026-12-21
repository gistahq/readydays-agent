import { ReadyDaysAPI } from '../api';
import { getConfig } from '../config';
import type { ServiceInput, ServiceUpdateInput } from '../types';
import { handleCommandError, printJson, readJsonFile } from '../utils';

export async function listServices(args: {
  locationId?: string;
  staffId?: string;
  active?: boolean;
}) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.listServices({
      locationId: args.locationId,
      staffId: args.staffId,
      active: args.active,
    });
    printJson(result);
  } catch (error) {
    handleCommandError('services:list', error);
  }
}

export async function getService(args: { id: string }) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.getService(args.id);
    printJson(result);
  } catch (error) {
    handleCommandError('services:get', error);
  }
}

export async function createService(args: {
  json?: string;
  name?: string;
  duration?: number;
  price?: number;
  currency?: string;
  description?: string;
  locationId?: string;
  active?: boolean;
}) {
  try {
    let payload: ServiceInput;

    if (args.json) {
      payload = readJsonFile<ServiceInput>(args.json);
    } else {
      if (!args.name) {
        throw new Error('--name is required unless --json is provided.');
      }
      if (args.duration === undefined) {
        throw new Error('--duration (minutes) is required unless --json is provided.');
      }

      payload = {
        name: args.name,
        durationMinutes: args.duration,
        ...(args.price !== undefined ? { price: args.price } : {}),
        ...(args.currency ? { currency: args.currency } : {}),
        ...(args.description ? { description: args.description } : {}),
        ...(args.locationId ? { locationId: args.locationId } : {}),
        ...(args.active !== undefined ? { active: args.active } : {}),
      };
    }

    const api = new ReadyDaysAPI(getConfig());
    const result = await api.createService(payload);
    printJson(result);
  } catch (error) {
    handleCommandError('services:create', error);
  }
}

export async function updateService(args: {
  id: string;
  json?: string;
  name?: string;
  duration?: number;
  price?: number;
  currency?: string;
  description?: string;
  locationId?: string;
  active?: boolean;
}) {
  try {
    let payload: ServiceUpdateInput;

    if (args.json) {
      payload = readJsonFile<ServiceUpdateInput>(args.json);
    } else {
      payload = {
        ...(args.name !== undefined ? { name: args.name } : {}),
        ...(args.duration !== undefined ? { durationMinutes: args.duration } : {}),
        ...(args.price !== undefined ? { price: args.price } : {}),
        ...(args.currency !== undefined ? { currency: args.currency } : {}),
        ...(args.description !== undefined ? { description: args.description } : {}),
        ...(args.locationId !== undefined ? { locationId: args.locationId } : {}),
        ...(args.active !== undefined ? { active: args.active } : {}),
      };

      if (Object.keys(payload).length === 0) {
        throw new Error('Provide at least one field to update or pass --json.');
      }
    }

    const api = new ReadyDaysAPI(getConfig());
    const result = await api.updateService(args.id, payload);
    printJson(result);
  } catch (error) {
    handleCommandError('services:update', error);
  }
}

export async function deleteService(args: { id: string }) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.deleteService(args.id);
    printJson(result);
  } catch (error) {
    handleCommandError('services:delete', error);
  }
}
