import { readFileSync } from 'fs';
import { join } from 'path';
import yargs from 'yargs';
import type { Argv } from 'yargs';
import { hideBin } from 'yargs/helpers';
import { authLogin, authLogout, authStatus } from './commands/auth';
import { getAvailabilitySlots } from './commands/availability';
import {
  cancelBooking,
  createBooking,
  getBooking,
  listBookings,
  rescheduleBooking,
  updateBookingStatus,
} from './commands/bookings';
import {
  createCustomer,
  getCustomer,
  listCustomers,
  updateCustomer,
} from './commands/customers';
import {
  createService,
  deleteService,
  getService,
  listServices,
  updateService,
} from './commands/services';
import {
  createTimeOff,
  deleteTimeOff,
  getWorkingHours,
  listLocations,
  listTeam,
  listTimeOff,
  setWorkingHours,
} from './commands/team';
import type { BookingStatus } from './types';

function getCliVersion(): string {
  try {
    const pkgPath = join(__dirname, '..', 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as { version?: string };
    return pkg.version || '0.1.0';
  } catch {
    return '0.1.0';
  }
}

const BOOKING_STATUSES: readonly BookingStatus[] = [
  'pending',
  'confirmed',
  'cancelled',
  'completed',
  'no_show',
];

yargs(hideBin(process.argv))
  .scriptName('readydays')
  .usage('$0 <command> [options]')
  // =========================================================================
  // Auth
  // =========================================================================
  .command(
    'auth:status',
    'Check authentication status and configured ReadyDays API endpoint',
    (y: Argv) =>
      y
        .option('verify', {
          describe: 'Verify the API key against GET /v1/me',
          type: 'boolean',
          default: false,
        })
        .example('$0 auth:status', 'Check local credentials or READYDAYS_API_KEY')
        .example('$0 auth:status --verify', 'Verify credentials against ReadyDays API'),
    async (argv) => {
      await authStatus({ verify: argv.verify });
    }
  )
  .command(
    'auth:login',
    'Save your ReadyDays API key locally (~/.readydays/credentials.json)',
    (y: Argv) =>
      y
        .option('api-key', {
          alias: 'k',
          describe: 'ReadyDays API key (or set READYDAYS_API_KEY)',
          type: 'string',
        })
        .option('api-url', {
          alias: 'u',
          describe: 'ReadyDays API base URL (default: https://api.readydays.com)',
          type: 'string',
        })
        .option('business-id', {
          describe: 'Optional default business identifier to store alongside credentials',
          type: 'string',
        })
        .option('verify', {
          describe: 'Verify the API key against the ReadyDays API before saving',
          type: 'boolean',
          default: false,
        })
        .example('$0 auth:login --api-key rd_live_xxx', 'Save API key locally')
        .example(
          '$0 auth:login --api-key rd_live_xxx --verify',
          'Validate API key against the API and save locally'
        ),
    async (argv) => {
      await authLogin({
        apiKey: argv.apiKey,
        apiUrl: argv.apiUrl,
        businessId: argv.businessId,
        verify: argv.verify,
      });
    }
  )
  .command(
    'auth:logout',
    'Remove saved local credentials (~/.readydays/credentials.json)',
    {},
    async () => {
      await authLogout();
    }
  )
  // =========================================================================
  // Bookings
  // =========================================================================
  .command(
    'bookings:list',
    'List bookings from the ReadyDays diary',
    (y: Argv) =>
      y
        .option('from', {
          describe: 'Start date/time filter (YYYY-MM-DD or ISO 8601)',
          type: 'string',
        })
        .option('to', {
          describe: 'End date/time filter (YYYY-MM-DD or ISO 8601)',
          type: 'string',
        })
        .option('status', {
          alias: 's',
          describe: 'Filter by booking status',
          type: 'string',
          choices: BOOKING_STATUSES,
        })
        .option('staff-id', {
          describe: 'Filter by team/staff member ID',
          type: 'string',
        })
        .option('service-id', {
          describe: 'Filter by service ID',
          type: 'string',
        })
        .option('customer-id', {
          describe: 'Filter by customer ID',
          type: 'string',
        })
        .option('location-id', {
          describe: 'Filter by location ID',
          type: 'string',
        })
        .option('limit', {
          alias: 'l',
          describe: 'Maximum number of bookings to return',
          type: 'number',
        })
        .option('page', {
          alias: 'p',
          describe: 'Page number for pagination',
          type: 'number',
        })
        .example(
          '$0 bookings:list --from 2026-12-21 --to 2026-12-28',
          'List bookings for a week'
        )
        .example(
          '$0 bookings:list --status confirmed --limit 20',
          'List upcoming confirmed bookings'
        ),
    async (argv) => {
      await listBookings({
        from: argv.from,
        to: argv.to,
        status: argv.status as BookingStatus | undefined,
        staffId: argv.staffId,
        serviceId: argv.serviceId,
        customerId: argv.customerId,
        locationId: argv.locationId,
        limit: argv.limit,
        page: argv.page,
      });
    }
  )
  .command(
    'bookings:get <id>',
    'Get details for a specific booking',
    (y: Argv) =>
      y
        .positional('id', {
          describe: 'Booking ID',
          type: 'string',
          demandOption: true,
        })
        .example('$0 bookings:get bkg_123', 'Fetch booking details'),
    async (argv) => {
      await getBooking({ id: argv.id });
    }
  )
  .command(
    'bookings:create',
    'Create a new booking',
    (y: Argv) =>
      y
        .option('json', {
          alias: 'j',
          describe: 'Path to JSON file containing the full booking payload',
          type: 'string',
        })
        .option('service-id', {
          describe: 'Service ID to book',
          type: 'string',
        })
        .option('start', {
          describe: 'Booking start timestamp in ISO 8601 format (e.g. 2026-12-22T10:30:00Z)',
          type: 'string',
        })
        .option('end', {
          describe: 'Optional booking end timestamp in ISO 8601 format',
          type: 'string',
        })
        .option('customer-id', {
          describe: 'Existing customer ID',
          type: 'string',
        })
        .option('customer-name', {
          describe: 'Customer full name (when booking without an existing customer ID)',
          type: 'string',
        })
        .option('customer-email', {
          describe: 'Customer email address',
          type: 'string',
        })
        .option('customer-phone', {
          describe: 'Customer phone number',
          type: 'string',
        })
        .option('staff-id', {
          describe: 'Assign booking to a specific team/staff member ID',
          type: 'string',
        })
        .option('location-id', {
          describe: 'Location ID (for multi-location businesses)',
          type: 'string',
        })
        .option('status', {
          describe: 'Initial booking status',
          type: 'string',
          choices: BOOKING_STATUSES,
        })
        .option('notes', {
          describe: 'Internal or customer booking notes',
          type: 'string',
        })
        .option('notify', {
          describe: 'Send confirmation notification to customer',
          type: 'boolean',
          default: true,
        })
        .example(
          '$0 bookings:create --service-id srv_123 --start 2026-12-22T10:30:00Z --customer-name "Ana Silva" --customer-email ana@example.com',
          'Book a service for a customer'
        )
        .example(
          '$0 bookings:create --json ./examples/create-booking.json',
          'Create a booking from a JSON payload'
        ),
    async (argv) => {
      await createBooking({
        json: argv.json,
        serviceId: argv.serviceId,
        start: argv.start,
        end: argv.end,
        customerId: argv.customerId,
        customerName: argv.customerName,
        customerEmail: argv.customerEmail,
        customerPhone: argv.customerPhone,
        staffId: argv.staffId,
        locationId: argv.locationId,
        status: argv.status as BookingStatus | undefined,
        notes: argv.notes,
        notify: argv.notify,
      });
    }
  )
  .command(
    'bookings:reschedule <id>',
    'Move an existing booking to a new time or staff member',
    (y: Argv) =>
      y
        .positional('id', {
          describe: 'Booking ID',
          type: 'string',
          demandOption: true,
        })
        .option('start', {
          describe: 'New start timestamp in ISO 8601 format',
          type: 'string',
          demandOption: true,
        })
        .option('end', {
          describe: 'Optional new end timestamp in ISO 8601 format',
          type: 'string',
        })
        .option('staff-id', {
          describe: 'Optionally reassign to another staff member ID',
          type: 'string',
        })
        .option('notify', {
          describe: 'Notify the customer of the rescheduled time',
          type: 'boolean',
          default: true,
        })
        .example(
          '$0 bookings:reschedule bkg_123 --start 2026-12-23T14:00:00Z',
          'Reschedule a booking'
        ),
    async (argv) => {
      await rescheduleBooking({
        id: argv.id,
        start: argv.start,
        end: argv.end,
        staffId: argv.staffId,
        notify: argv.notify,
      });
    }
  )
  .command(
    'bookings:status <id>',
    'Update the status of a booking',
    (y: Argv) =>
      y
        .positional('id', {
          describe: 'Booking ID',
          type: 'string',
          demandOption: true,
        })
        .option('status', {
          alias: 's',
          describe: 'New booking status',
          type: 'string',
          choices: BOOKING_STATUSES,
          demandOption: true,
        })
        .option('reason', {
          describe: 'Optional reason for the status change',
          type: 'string',
        })
        .option('notify', {
          describe: 'Notify the customer of the status update',
          type: 'boolean',
          default: true,
        })
        .example(
          '$0 bookings:status bkg_123 --status confirmed',
          'Confirm a pending booking'
        ),
    async (argv) => {
      await updateBookingStatus({
        id: argv.id,
        status: argv.status as BookingStatus,
        reason: argv.reason,
        notify: argv.notify,
      });
    }
  )
  .command(
    'bookings:cancel <id>',
    'Cancel a booking',
    (y: Argv) =>
      y
        .positional('id', {
          describe: 'Booking ID',
          type: 'string',
          demandOption: true,
        })
        .option('reason', {
          describe: 'Cancellation reason',
          type: 'string',
        })
        .option('notify', {
          describe: 'Send cancellation notice to the customer',
          type: 'boolean',
          default: true,
        })
        .example(
          '$0 bookings:cancel bkg_123 --reason "Customer requested cancellation"',
          'Cancel a booking with a reason'
        ),
    async (argv) => {
      await cancelBooking({
        id: argv.id,
        reason: argv.reason,
        notify: argv.notify,
      });
    }
  )
  // =========================================================================
  // Availability
  // =========================================================================
  .command(
    'availability:slots',
    'List available bookable time slots for a service',
    (y: Argv) =>
      y
        .option('service-id', {
          describe: 'Service ID to check availability for',
          type: 'string',
          demandOption: true,
        })
        .option('date', {
          alias: 'd',
          describe: 'Single date to check (YYYY-MM-DD)',
          type: 'string',
        })
        .option('from', {
          describe: 'Range start date (YYYY-MM-DD)',
          type: 'string',
        })
        .option('to', {
          describe: 'Range end date (YYYY-MM-DD)',
          type: 'string',
        })
        .option('staff-id', {
          describe: 'Filter availability by team/staff member ID',
          type: 'string',
        })
        .option('location-id', {
          describe: 'Filter availability by location ID',
          type: 'string',
        })
        .option('timezone', {
          alias: 'tz',
          describe: 'IANA timezone (e.g. Europe/Lisbon)',
          type: 'string',
        })
        .example(
          '$0 availability:slots --service-id srv_123 --date 2026-12-22',
          'Check open slots on a single day'
        )
        .example(
          '$0 availability:slots --service-id srv_123 --from 2026-12-22 --to 2026-12-26 --timezone Europe/Lisbon',
          'Check open slots across a week'
        ),
    async (argv) => {
      await getAvailabilitySlots({
        serviceId: argv.serviceId,
        date: argv.date,
        from: argv.from,
        to: argv.to,
        staffId: argv.staffId,
        locationId: argv.locationId,
        timezone: argv.timezone,
      });
    }
  )
  // =========================================================================
  // Services
  // =========================================================================
  .command(
    'services:list',
    'List bookable services',
    (y: Argv) =>
      y
        .option('location-id', {
          describe: 'Filter by location ID',
          type: 'string',
        })
        .option('staff-id', {
          describe: 'Filter by assigned team/staff member ID',
          type: 'string',
        })
        .option('active', {
          describe: 'Filter by active status (true/false)',
          type: 'boolean',
        })
        .example('$0 services:list', 'List all services')
        .example('$0 services:list --active', 'List only active services'),
    async (argv) => {
      await listServices({
        locationId: argv.locationId,
        staffId: argv.staffId,
        active: argv.active,
      });
    }
  )
  .command(
    'services:get <id>',
    'Get details for a specific service',
    (y: Argv) =>
      y.positional('id', {
        describe: 'Service ID',
        type: 'string',
        demandOption: true,
      }),
    async (argv) => {
      await getService({ id: argv.id });
    }
  )
  .command(
    'services:create',
    'Create a new bookable service',
    (y: Argv) =>
      y
        .option('json', {
          alias: 'j',
          describe: 'Path to JSON file containing service payload',
          type: 'string',
        })
        .option('name', {
          alias: 'n',
          describe: 'Service name (e.g. "Haircut")',
          type: 'string',
        })
        .option('duration', {
          alias: 'd',
          describe: 'Service duration in minutes',
          type: 'number',
        })
        .option('price', {
          alias: 'p',
          describe: 'Price amount',
          type: 'number',
        })
        .option('currency', {
          describe: 'ISO 4217 currency code (e.g. EUR, USD)',
          type: 'string',
        })
        .option('description', {
          describe: 'Service description',
          type: 'string',
        })
        .option('location-id', {
          describe: 'Location ID',
          type: 'string',
        })
        .option('active', {
          describe: 'Whether the service is bookable',
          type: 'boolean',
          default: true,
        })
        .example(
          '$0 services:create --name "Haircut" --duration 30 --price 15 --currency EUR',
          'Create a 30-minute Haircut service'
        ),
    async (argv) => {
      await createService({
        json: argv.json,
        name: argv.name,
        duration: argv.duration,
        price: argv.price,
        currency: argv.currency,
        description: argv.description,
        locationId: argv.locationId,
        active: argv.active,
      });
    }
  )
  .command(
    'services:update <id>',
    'Update an existing service',
    (y: Argv) =>
      y
        .positional('id', {
          describe: 'Service ID',
          type: 'string',
          demandOption: true,
        })
        .option('json', {
          alias: 'j',
          describe: 'Path to JSON file containing updated service fields',
          type: 'string',
        })
        .option('name', {
          alias: 'n',
          describe: 'Updated service name',
          type: 'string',
        })
        .option('duration', {
          alias: 'd',
          describe: 'Updated duration in minutes',
          type: 'number',
        })
        .option('price', {
          alias: 'p',
          describe: 'Updated price amount',
          type: 'number',
        })
        .option('currency', {
          describe: 'Updated ISO 4217 currency code',
          type: 'string',
        })
        .option('description', {
          describe: 'Updated service description',
          type: 'string',
        })
        .option('location-id', {
          describe: 'Updated location ID',
          type: 'string',
        })
        .option('active', {
          describe: 'Enable or disable the service',
          type: 'boolean',
        }),
    async (argv) => {
      await updateService({
        id: argv.id,
        json: argv.json,
        name: argv.name,
        duration: argv.duration,
        price: argv.price,
        currency: argv.currency,
        description: argv.description,
        locationId: argv.locationId,
        active: argv.active,
      });
    }
  )
  .command(
    'services:delete <id>',
    'Delete or archive a service',
    (y: Argv) =>
      y.positional('id', {
        describe: 'Service ID',
        type: 'string',
        demandOption: true,
      }),
    async (argv) => {
      await deleteService({ id: argv.id });
    }
  )
  // =========================================================================
  // Customers
  // =========================================================================
  .command(
    'customers:list',
    'List or search customers',
    (y: Argv) =>
      y
        .option('search', {
          alias: 's',
          describe: 'Search by customer name, email, or phone',
          type: 'string',
        })
        .option('limit', {
          alias: 'l',
          describe: 'Maximum number of customers to return',
          type: 'number',
        })
        .option('page', {
          alias: 'p',
          describe: 'Page number',
          type: 'number',
        })
        .example('$0 customers:list --search "Tiago"', 'Search customers by name'),
    async (argv) => {
      await listCustomers({
        search: argv.search,
        limit: argv.limit,
        page: argv.page,
      });
    }
  )
  .command(
    'customers:get <id>',
    'Get details for a specific customer',
    (y: Argv) =>
      y.positional('id', {
        describe: 'Customer ID',
        type: 'string',
        demandOption: true,
      }),
    async (argv) => {
      await getCustomer({ id: argv.id });
    }
  )
  .command(
    'customers:create',
    'Create a new customer',
    (y: Argv) =>
      y
        .option('json', {
          alias: 'j',
          describe: 'Path to JSON file containing customer payload',
          type: 'string',
        })
        .option('name', {
          alias: 'n',
          describe: 'Customer full name',
          type: 'string',
        })
        .option('email', {
          alias: 'e',
          describe: 'Customer email address',
          type: 'string',
        })
        .option('phone', {
          describe: 'Customer phone number',
          type: 'string',
        })
        .option('notes', {
          describe: 'Customer notes',
          type: 'string',
        })
        .example(
          '$0 customers:create --name "Inês P." --email ines@example.com --phone "+351912345678"',
          'Create a customer'
        ),
    async (argv) => {
      await createCustomer({
        json: argv.json,
        name: argv.name,
        email: argv.email,
        phone: argv.phone,
        notes: argv.notes,
      });
    }
  )
  .command(
    'customers:update <id>',
    'Update an existing customer',
    (y: Argv) =>
      y
        .positional('id', {
          describe: 'Customer ID',
          type: 'string',
          demandOption: true,
        })
        .option('json', {
          alias: 'j',
          describe: 'Path to JSON file containing updated customer fields',
          type: 'string',
        })
        .option('name', {
          alias: 'n',
          describe: 'Updated customer name',
          type: 'string',
        })
        .option('email', {
          alias: 'e',
          describe: 'Updated customer email',
          type: 'string',
        })
        .option('phone', {
          describe: 'Updated customer phone',
          type: 'string',
        })
        .option('notes', {
          describe: 'Updated customer notes',
          type: 'string',
        }),
    async (argv) => {
      await updateCustomer({
        id: argv.id,
        json: argv.json,
        name: argv.name,
        email: argv.email,
        phone: argv.phone,
        notes: argv.notes,
      });
    }
  )
  // =========================================================================
  // Locations, Team, Working Hours & Time Off
  // =========================================================================
  .command('locations:list', 'List business locations', {}, async () => {
    await listLocations();
  })
  .command(
    'team:list',
    'List team/staff members',
    (y: Argv) =>
      y.option('location-id', {
        describe: 'Filter team members by location ID',
        type: 'string',
      }),
    async (argv) => {
      await listTeam({ locationId: argv.locationId });
    }
  )
  .command(
    'hours:get',
    'Get working hours and shift schedules',
    (y: Argv) =>
      y
        .option('staff-id', {
          describe: 'Get hours for a specific team/staff member ID',
          type: 'string',
        })
        .option('location-id', {
          describe: 'Get hours for a specific location ID',
          type: 'string',
        }),
    async (argv) => {
      await getWorkingHours({
        staffId: argv.staffId,
        locationId: argv.locationId,
      });
    }
  )
  .command(
    'hours:set',
    'Update working hours and shift schedules',
    (y: Argv) =>
      y
        .option('json', {
          alias: 'j',
          describe: 'Path to JSON file containing the working hours schedule',
          type: 'string',
        })
        .option('schedule', {
          describe: 'Inline JSON string for the working hours schedule',
          type: 'string',
        })
        .option('staff-id', {
          describe: 'Set hours for a specific team/staff member ID',
          type: 'string',
        })
        .option('location-id', {
          describe: 'Set hours for a specific location ID',
          type: 'string',
        })
        .example(
          '$0 hours:set --json ./examples/working-hours.json',
          'Update business working hours from a JSON file'
        ),
    async (argv) => {
      await setWorkingHours({
        json: argv.json,
        schedule: argv.schedule,
        staffId: argv.staffId,
        locationId: argv.locationId,
      });
    }
  )
  .command(
    'timeoff:list',
    'List time off and blocked calendar periods',
    (y: Argv) =>
      y
        .option('staff-id', {
          describe: 'Filter by team/staff member ID',
          type: 'string',
        })
        .option('from', {
          describe: 'Range start (YYYY-MM-DD or ISO 8601)',
          type: 'string',
        })
        .option('to', {
          describe: 'Range end (YYYY-MM-DD or ISO 8601)',
          type: 'string',
        }),
    async (argv) => {
      await listTimeOff({
        staffId: argv.staffId,
        from: argv.from,
        to: argv.to,
      });
    }
  )
  .command(
    'timeoff:create',
    'Create a time-off or blocked calendar entry',
    (y: Argv) =>
      y
        .option('start', {
          describe: 'Start timestamp in ISO 8601 format',
          type: 'string',
          demandOption: true,
        })
        .option('end', {
          describe: 'End timestamp in ISO 8601 format',
          type: 'string',
          demandOption: true,
        })
        .option('staff-id', {
          describe: 'Team/staff member ID',
          type: 'string',
        })
        .option('location-id', {
          describe: 'Location ID',
          type: 'string',
        })
        .option('reason', {
          describe: 'Optional reason or label (e.g. "Holiday")',
          type: 'string',
        })
        .example(
          '$0 timeoff:create --start 2026-12-24T00:00:00Z --end 2026-12-26T23:59:59Z --reason "Christmas break"',
          'Block out holiday dates'
        ),
    async (argv) => {
      await createTimeOff({
        start: argv.start,
        end: argv.end,
        staffId: argv.staffId,
        locationId: argv.locationId,
        reason: argv.reason,
      });
    }
  )
  .command(
    'timeoff:delete <id>',
    'Delete a time-off entry',
    (y: Argv) =>
      y.positional('id', {
        describe: 'Time-off entry ID',
        type: 'string',
        demandOption: true,
      }),
    async (argv) => {
      await deleteTimeOff({ id: argv.id });
    }
  )
  .demandCommand(1, 'You need to specify a command. Run `readydays --help` to see available commands.')
  .strict()
  .help()
  .alias('help', 'h')
  .version(getCliVersion())
  .alias('version', 'v')
  .epilogue('For documentation and agent skill usage, visit https://github.com/gistahq/readydays-agent')
  .parse();
