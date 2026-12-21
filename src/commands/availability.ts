import { ReadyDaysAPI } from '../api';
import { getConfig } from '../config';
import { handleCommandError, printJson } from '../utils';

export async function getAvailabilitySlots(args: {
  serviceId: string;
  date?: string;
  from?: string;
  to?: string;
  staffId?: string;
  locationId?: string;
  timezone?: string;
}) {
  try {
    if (!args.date && (!args.from || !args.to)) {
      throw new Error('Provide either --date (YYYY-MM-DD) or both --from and --to.');
    }

    const api = new ReadyDaysAPI(getConfig());
    const result = await api.getAvailabilitySlots({
      serviceId: args.serviceId,
      date: args.date,
      from: args.from,
      to: args.to,
      staffId: args.staffId,
      locationId: args.locationId,
      timezone: args.timezone,
    });
    printJson(result);
  } catch (error) {
    handleCommandError('availability:slots', error);
  }
}
