import { ReadyDaysAPI } from '../api';
import { getConfig } from '../config';
import type { CreateCustomerInput, UpdateCustomerInput } from '../types';
import { handleCommandError, printJson, readJsonFile } from '../utils';

export async function listCustomers(args: {
  search?: string;
  limit?: number;
  page?: number;
}) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.listCustomers({
      search: args.search,
      limit: args.limit,
      page: args.page,
    });
    printJson(result);
  } catch (error) {
    handleCommandError('customers:list', error);
  }
}

export async function getCustomer(args: { id: string }) {
  try {
    const api = new ReadyDaysAPI(getConfig());
    const result = await api.getCustomer(args.id);
    printJson(result);
  } catch (error) {
    handleCommandError('customers:get', error);
  }
}

export async function createCustomer(args: {
  json?: string;
  name?: string;
  email?: string;
  phone?: string;
  notes?: string;
}) {
  try {
    let payload: CreateCustomerInput;

    if (args.json) {
      payload = readJsonFile<CreateCustomerInput>(args.json);
    } else {
      if (!args.name) {
        throw new Error('--name is required unless --json is provided.');
      }
      payload = {
        name: args.name,
        ...(args.email ? { email: args.email } : {}),
        ...(args.phone ? { phone: args.phone } : {}),
        ...(args.notes ? { notes: args.notes } : {}),
      };
    }

    const api = new ReadyDaysAPI(getConfig());
    const result = await api.createCustomer(payload);
    printJson(result);
  } catch (error) {
    handleCommandError('customers:create', error);
  }
}

export async function updateCustomer(args: {
  id: string;
  json?: string;
  name?: string;
  email?: string;
  phone?: string;
  notes?: string;
}) {
  try {
    let payload: UpdateCustomerInput;

    if (args.json) {
      payload = readJsonFile<UpdateCustomerInput>(args.json);
    } else {
      payload = {
        ...(args.name !== undefined ? { name: args.name } : {}),
        ...(args.email !== undefined ? { email: args.email } : {}),
        ...(args.phone !== undefined ? { phone: args.phone } : {}),
        ...(args.notes !== undefined ? { notes: args.notes } : {}),
      };

      if (Object.keys(payload).length === 0) {
        throw new Error('Provide at least one field to update or pass --json.');
      }
    }

    const api = new ReadyDaysAPI(getConfig());
    const result = await api.updateCustomer(args.id, payload);
    printJson(result);
  } catch (error) {
    handleCommandError('customers:update', error);
  }
}
