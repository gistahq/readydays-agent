import yargs from 'yargs';
import type { Argv } from 'yargs';
import { hideBin } from 'yargs/helpers';
import {
  cancelAppointment,
  completeAppointment,
  confirmAppointment,
  createAppointment,
  getAppointmentSlots,
  listAppointments,
  markAppointmentNoShow,
  rescheduleAppointment,
} from './commands/appointments';
import { authLogin, authLogout, authStatus } from './commands/auth';
import {
  callTool,
  getContext,
  getReportsSummary,
  listLocations,
  listProfessionals,
  listTools,
} from './commands/core';
import {
  createCustomer,
  getCustomerHistory,
  listCustomers,
  updateCustomer,
} from './commands/customers';
import { createService, listServices, updateService } from './commands/services';
import {
  blockProperty,
  cancelReservation,
  completeReservation,
  confirmReservation,
  createReservation,
  getPropertyCalendar,
  listProperties,
  listReservations,
  quoteReservationChange,
  searchReservations,
  unblockProperty,
  updateReservation,
} from './commands/stays';
import {
  addTimeOff,
  approveLeave,
  cancelLeave,
  createShift,
  getLeaveBalance,
  listLeave,
  listLeaveCategories,
  listShifts,
  listTimeOff,
  publishShifts,
  removeShift,
  removeTimeOff,
  requestLeave,
  updateShift,
  viewSchedules,
} from './commands/workforce';
import {
  APPOINTMENT_LOCATIONS,
  BRAND_IDS,
  EXCEPTION_AUDIENCES,
  STAFF_CANCEL_REASONS,
  type AppointmentLocation,
  type BrandId,
  type ExceptionAudience,
  type StaffCancelReason,
} from './types';
import { getCliVersion } from './utils';

yargs(hideBin(process.argv))
  .scriptName('readydays')
  .usage('$0 <command> [options]')
  // =========================================================================
  // Auth (OAuth 2.1 + PKCE S256)
  // =========================================================================
  .command(
    'auth:status',
    'Check OAuth 2.1 authentication status and configured MCP endpoint',
    (y: Argv) =>
      y
        .option('verify', {
          describe: 'Call get_context on the ReadyDays MCP server to verify live access',
          type: 'boolean',
          default: false,
        })
        .example('$0 auth:status', 'Check saved OAuth credentials or READYDAYS_ACCESS_TOKEN')
        .example('$0 auth:status --verify', 'Verify access against ReadyDays and print context'),
    async (argv) => {
      await authStatus({ verify: argv.verify });
    }
  )
  .command(
    'auth:login',
    'Authenticate with ReadyDays over OAuth 2.1 + PKCE (requires MCP enabled in Settings -> Privacy)',
    (y: Argv) =>
      y
        .option('brand', {
          alias: 'b',
          describe: 'Brand host to connect to: readydays (www.readydays.com) or calendario (www.calendariovirtual.com)',
          type: 'string',
          choices: BRAND_IDS,
        })
        .option('origin', {
          alias: 'o',
          describe: 'Custom origin URL (e.g. http://readydays.localhost:3000)',
          type: 'string',
        })
        .option('read-only', {
          describe: 'Request only mcp:read scope instead of mcp:read + mcp:write',
          type: 'boolean',
          default: false,
        })
        .option('open', {
          describe: 'Open the browser automatically (pass --no-open to only print the URL)',
          type: 'boolean',
          default: true,
        })
        .option('timeout', {
          describe: 'Seconds to wait for OAuth callback (default: 300)',
          type: 'number',
          default: 300,
        })
        .example('$0 auth:login', 'Connect to ReadyDays (www.readydays.com) via OAuth 2.1')
        .example('$0 auth:login --brand calendario', 'Connect to Calendário Virtual')
        .example('$0 auth:login --read-only', 'Request read-only mcp:read access'),
    async (argv) => {
      await authLogin({
        brand: argv.brand as BrandId | undefined,
        origin: argv.origin,
        readOnly: argv.readOnly,
        noOpen: !argv.open,
        timeout: argv.timeout,
      });
    }
  )
  .command(
    'auth:logout',
    'Revoke the OAuth grant on ReadyDays and remove local credentials',
    (y: Argv) =>
      y.option('revoke', {
        describe: 'Call /api/oauth/revoke before deleting local credentials (pass --no-revoke to skip)',
        type: 'boolean',
        default: true,
      }),
    async (argv) => {
      await authLogout({ revoke: argv.revoke });
    }
  )
  // =========================================================================
  // Context, Directory, Reports & Generic MCP Tools
  // =========================================================================
  .command(
    'context',
    'Get business context (timezone, current local time, locations, role, granted scopes) — call first',
    {},
    async () => {
      await getContext();
    }
  )
  .command('locations:list', 'List business locations with timezones and opening hours', {}, async () => {
    await listLocations();
  })
  .command('professionals:list', 'List active team professionals who can be booked or scheduled', {}, async () => {
    await listProfessionals();
  })
  .command(
    'reports:summary',
    'Get monthly appointment counts, estimated value, and breakdowns',
    (y: Argv) =>
      y
        .option('month', {
          alias: 'm',
          describe: 'Month in YYYY-MM format (defaults to current month)',
          type: 'string',
        })
        .example('$0 reports:summary --month 2026-12', 'Get December 2026 report'),
    async (argv) => {
      await getReportsSummary({ month: argv.month });
    }
  )
  .command(
    'tools:list',
    'List MCP tools currently exposed for your account, modules, role, and granted OAuth scopes',
    {},
    async () => {
      await listTools();
    }
  )
  .command(
    'tools:call <name>',
    'Invoke any ReadyDays MCP tool directly by name',
    (y: Argv) =>
      y
        .positional('name', {
          describe: 'MCP tool name (e.g. get_context, appointments_list)',
          type: 'string',
          demandOption: true,
        })
        .option('args', {
          alias: 'a',
          describe: 'Tool arguments as an inline JSON string',
          type: 'string',
        })
        .option('json', {
          alias: 'j',
          describe: 'Path to a JSON file containing tool arguments',
          type: 'string',
        })
        .example('$0 tools:call services_list', 'Invoke services_list directly')
        .example('$0 tools:call reports_summary --args \'{"month":"2026-12"}\'', 'Invoke tool with JSON args'),
    async (argv) => {
      await callTool({
        name: argv.name,
        args: argv.args,
        json: argv.json,
      });
    }
  )
  // =========================================================================
  // Appointments
  // =========================================================================
  .command(
    'appointments:list',
    'List appointments in a date/time window (max 90 days per call; notes are stripped)',
    (y: Argv) =>
      y
        .option('from', {
          describe: 'Window start (ISO-8601 timestamp with offset, e.g. 2026-12-21T00:00:00+00:00)',
          type: 'string',
        })
        .option('to', {
          describe: 'Window end (ISO-8601 timestamp with offset, max 90 days after --from)',
          type: 'string',
        })
        .option('professional-id', {
          describe: 'Filter by professional ID',
          type: 'string',
        })
        .option('status', {
          alias: 's',
          describe: 'Comma-separated statuses: pending,confirmed,cancelled,completed',
          type: 'string',
        })
        .option('limit', {
          alias: 'l',
          describe: 'Page size (1–50, default 25)',
          type: 'number',
        })
        .option('offset', {
          describe: 'Pagination offset (default 0)',
          type: 'number',
        })
        .example(
          '$0 appointments:list --from 2026-12-21T00:00:00+00:00 --to 2026-12-28T00:00:00+00:00',
          'List appointments for one week'
        ),
    async (argv) => {
      await listAppointments({
        from: argv.from,
        to: argv.to,
        professionalId: argv.professionalId,
        status: argv.status,
        limit: argv.limit,
        offset: argv.offset,
      });
    }
  )
  .command(
    'appointments:slots',
    'Find available appointment start times for a service and professional on a date',
    (y: Argv) =>
      y
        .option('service-id', {
          describe: 'Service ID from services:list',
          type: 'string',
          demandOption: true,
        })
        .option('professional-id', {
          describe: 'Professional ID from professionals:list, or "any" (managers/admins)',
          type: 'string',
          demandOption: true,
        })
        .option('date', {
          alias: 'd',
          describe: 'Calendar date in business timezone (YYYY-MM-DD)',
          type: 'string',
          demandOption: true,
        })
        .option('location-id', {
          describe: 'Location ID (required when the business has multiple locations)',
          type: 'string',
        })
        .option('exclude-id', {
          describe: 'Existing appointment ID to ignore when checking reschedule slots',
          type: 'string',
        })
        .example(
          '$0 appointments:slots --service-id srv_1 --professional-id any --date 2026-12-22',
          'Check free slots on a date'
        ),
    async (argv) => {
      await getAppointmentSlots({
        serviceId: argv.serviceId,
        professionalId: argv.professionalId,
        date: argv.date,
        locationId: argv.locationId,
        excludeId: argv.excludeId,
      });
    }
  )
  .command(
    'appointments:create',
    'Book a new appointment (side effect: emails/SMSes confirmation to customer)',
    (y: Argv) =>
      y
        .option('json', {
          alias: 'j',
          describe: 'Path to JSON file with full appointments_create payload',
          type: 'string',
        })
        .option('service-id', {
          describe: 'Service ID',
          type: 'string',
        })
        .option('professional-id', {
          describe: 'Professional ID, or "any" (managers/admins)',
          type: 'string',
        })
        .option('start', {
          describe: 'Start timestamp in ISO-8601 format with offset (e.g. 2026-12-22T10:30:00+00:00)',
          type: 'string',
        })
        .option('location', {
          describe: 'Delivery mode: in_person, online, or at_customer',
          type: 'string',
          choices: APPOINTMENT_LOCATIONS,
          default: 'in_person',
        })
        .option('location-id', {
          describe: 'Business location ID (for multi-location accounts)',
          type: 'string',
        })
        .option('address', {
          describe: 'Customer address (when --location at_customer)',
          type: 'string',
        })
        .option('customer-id', {
          describe: 'Existing customer ID from customers:list',
          type: 'string',
        })
        .option('customer-name', {
          describe: 'New customer name (when --customer-id is not provided)',
          type: 'string',
        })
        .option('customer-email', {
          describe: 'New customer email',
          type: 'string',
        })
        .option('customer-phone', {
          describe: 'New customer phone',
          type: 'string',
        })
        .option('outside-hours', {
          describe: 'Allow booking outside standard working hours',
          type: 'boolean',
        })
        .example(
          '$0 appointments:create --service-id srv_1 --professional-id pro_1 --start 2026-12-22T10:30:00+00:00 --location in_person --customer-name "Ana Silva" --customer-email ana@example.com',
          'Create an appointment'
        )
        .example(
          '$0 appointments:create --json ./examples/create-appointment.json',
          'Create an appointment from JSON'
        ),
    async (argv) => {
      await createAppointment({
        json: argv.json,
        serviceId: argv.serviceId,
        professionalId: argv.professionalId,
        start: argv.start,
        location: argv.location as AppointmentLocation | undefined,
        locationId: argv.locationId,
        address: argv.address,
        customerId: argv.customerId,
        customerName: argv.customerName,
        customerEmail: argv.customerEmail,
        customerPhone: argv.customerPhone,
        outsideHours: argv.outsideHours,
      });
    }
  )
  .command(
    'appointments:confirm <id>',
    'Approve a pending appointment request (emails/SMSes confirmation to customer)',
    (y: Argv) =>
      y.positional('id', { describe: 'Appointment ID', type: 'string', demandOption: true }),
    async (argv) => {
      await confirmAppointment({ id: argv.id });
    }
  )
  .command(
    'appointments:complete <id>',
    'Mark a confirmed appointment as completed',
    (y: Argv) =>
      y.positional('id', { describe: 'Appointment ID', type: 'string', demandOption: true }),
    async (argv) => {
      await completeAppointment({ id: argv.id });
    }
  )
  .command(
    'appointments:reschedule <id>',
    'Reschedule an appointment (emails/SMSes customer about the change)',
    (y: Argv) =>
      y
        .positional('id', { describe: 'Appointment ID', type: 'string', demandOption: true })
        .option('start', {
          describe: 'New start timestamp in ISO-8601 format with offset',
          type: 'string',
        })
        .option('professional-id', {
          describe: 'New professional ID',
          type: 'string',
        })
        .option('service-id', {
          describe: 'New service ID',
          type: 'string',
        })
        .option('location', {
          describe: 'Updated delivery mode: in_person, online, or at_customer',
          type: 'string',
          choices: APPOINTMENT_LOCATIONS,
        })
        .option('address', {
          describe: 'Updated address',
          type: 'string',
        })
        .option('outside-hours', {
          describe: 'Allow moving outside standard working hours',
          type: 'boolean',
        }),
    async (argv) => {
      await rescheduleAppointment({
        id: argv.id,
        start: argv.start,
        professionalId: argv.professionalId,
        serviceId: argv.serviceId,
        location: argv.location as AppointmentLocation | undefined,
        address: argv.address,
        outsideHours: argv.outsideHours,
      });
    }
  )
  .command(
    'appointments:cancel <id>',
    'Cancel an appointment or reject a pending request (emails/SMSes cancellation notice)',
    (y: Argv) =>
      y
        .positional('id', { describe: 'Appointment ID', type: 'string', demandOption: true })
        .option('reason', {
          describe: 'Staff cancellation reason key',
          type: 'string',
          choices: STAFF_CANCEL_REASONS,
        })
        .option('note', {
          describe: 'Optional cancellation note (max 300 chars)',
          type: 'string',
        }),
    async (argv) => {
      await cancelAppointment({
        id: argv.id,
        reason: argv.reason as StaffCancelReason | undefined,
        note: argv.note,
      });
    }
  )
  .command(
    'appointments:no-show <id>',
    'Mark or unmark an appointment as no-show',
    (y: Argv) =>
      y
        .positional('id', { describe: 'Appointment ID', type: 'string', demandOption: true })
        .option('no-show', {
          describe: 'Set true to mark no-show, or pass --no-no-show to clear',
          type: 'boolean',
          default: true,
        }),
    async (argv) => {
      await markAppointmentNoShow({ id: argv.id, noShow: argv.noShow });
    }
  )
  // =========================================================================
  // Customers
  // =========================================================================
  .command(
    'customers:list',
    'Search the customer directory by name, email, phone, or tag (notes stripped)',
    (y: Argv) =>
      y
        .option('q', {
          alias: 'search',
          describe: 'Search query matching name, email, or phone',
          type: 'string',
        })
        .option('tag', {
          describe: 'Filter by customer tag',
          type: 'string',
        })
        .option('limit', {
          alias: 'l',
          describe: 'Max results (1–50, default 20)',
          type: 'number',
        })
        .option('cursor', {
          describe: 'Pagination cursor from previous response',
          type: 'string',
        }),
    async (argv) => {
      await listCustomers({
        q: argv.q,
        tag: argv.tag,
        limit: argv.limit,
        cursor: argv.cursor,
      });
    }
  )
  .command(
    'customers:history <id>',
    'List past and upcoming appointments for a customer ID',
    (y: Argv) =>
      y.positional('id', { describe: 'Customer ID', type: 'string', demandOption: true }),
    async (argv) => {
      await getCustomerHistory({ id: argv.id });
    }
  )
  .command(
    'customers:create',
    'Create a new customer in the business directory',
    (y: Argv) =>
      y
        .option('json', { alias: 'j', describe: 'Path to JSON payload', type: 'string' })
        .option('name', { alias: 'n', describe: 'Customer name', type: 'string' })
        .option('email', { alias: 'e', describe: 'Customer email', type: 'string' })
        .option('phone', { describe: 'Customer phone', type: 'string' })
        .option('tags', { describe: 'Comma-separated customer tags (up to 12)', type: 'string' })
        .option('birthday', { describe: 'Birthday (YYYY-MM-DD or MM-DD)', type: 'string' }),
    async (argv) => {
      await createCustomer({
        json: argv.json,
        name: argv.name,
        email: argv.email,
        phone: argv.phone,
        tags: argv.tags,
        birthday: argv.birthday,
      });
    }
  )
  .command(
    'customers:update <id>',
    'Update an existing customer (omitted fields and staff notes are preserved)',
    (y: Argv) =>
      y
        .positional('id', { describe: 'Customer ID', type: 'string', demandOption: true })
        .option('json', { alias: 'j', describe: 'Path to JSON payload', type: 'string' })
        .option('name', { alias: 'n', describe: 'Updated name', type: 'string' })
        .option('email', { alias: 'e', describe: 'Updated email', type: 'string' })
        .option('phone', { describe: 'Updated phone', type: 'string' })
        .option('tags', { describe: 'Comma-separated tags', type: 'string' })
        .option('birthday', { describe: 'Birthday (YYYY-MM-DD or MM-DD)', type: 'string' }),
    async (argv) => {
      await updateCustomer({
        id: argv.id,
        json: argv.json,
        name: argv.name,
        email: argv.email,
        phone: argv.phone,
        tags: argv.tags,
        birthday: argv.birthday,
      });
    }
  )
  // =========================================================================
  // Services
  // =========================================================================
  .command('services:list', 'List bookable services with durations and prices (in minor units)', {}, async () => {
    await listServices();
  })
  .command(
    'services:create',
    'Create a new bookable service',
    (y: Argv) =>
      y
        .option('json', { alias: 'j', describe: 'Path to JSON payload', type: 'string' })
        .option('name', { alias: 'n', describe: 'Service name', type: 'string' })
        .option('description', { describe: 'Service description (max 400 chars)', type: 'string' })
        .option('duration', { alias: 'd', describe: 'Duration in minutes (0–480)', type: 'number' })
        .option('price-cents', {
          describe: 'Price in minor currency units (e.g. 2500 for 25.00)',
          type: 'number',
        })
        .option('professional-ids', {
          describe: 'Comma-separated professional IDs who offer this service',
          type: 'string',
        })
        .option('locations', {
          describe: 'Comma-separated delivery modes: in_person,online,at_customer (default: in_person)',
          type: 'string',
        })
        .option('location-ids', {
          describe: 'Comma-separated business location IDs',
          type: 'string',
        })
        .option('tax-rate-id', { describe: 'Tax rate ID', type: 'string' })
        .option('category-id', { describe: 'Service category ID', type: 'string' })
        .option('addon-only', { describe: 'Whether service is add-on only', type: 'boolean' })
        .option('active', { describe: 'Whether service is active (default: true)', type: 'boolean' })
        .example(
          '$0 services:create --name "Haircut" --duration 30 --price-cents 1500 --locations in_person',
          'Create a €15.00, 30-minute Haircut service'
        ),
    async (argv) => {
      await createService({
        json: argv.json,
        name: argv.name,
        description: argv.description,
        duration: argv.duration,
        priceCents: argv.priceCents,
        professionalIds: argv.professionalIds,
        locations: argv.locations,
        locationIds: argv.locationIds,
        taxRateId: argv.taxRateId,
        serviceCategoryId: argv.categoryId,
        addonOnly: argv.addonOnly,
        active: argv.active,
      });
    }
  )
  .command(
    'services:update <id>',
    'Update an existing service (pass --no-active to deactivate)',
    (y: Argv) =>
      y
        .positional('id', { describe: 'Service ID', type: 'string', demandOption: true })
        .option('json', { alias: 'j', describe: 'Path to JSON payload', type: 'string' })
        .option('name', { alias: 'n', describe: 'Updated name', type: 'string' })
        .option('description', { describe: 'Updated description', type: 'string' })
        .option('duration', { alias: 'd', describe: 'Updated duration in minutes', type: 'number' })
        .option('price-cents', { describe: 'Updated price in minor currency units', type: 'number' })
        .option('clear-price', { describe: 'Clear price (sets priceCents to null)', type: 'boolean' })
        .option('professional-ids', { describe: 'Comma-separated professional IDs', type: 'string' })
        .option('locations', { describe: 'Comma-separated delivery modes', type: 'string' })
        .option('location-ids', { describe: 'Comma-separated business location IDs', type: 'string' })
        .option('tax-rate-id', { describe: 'Tax rate ID', type: 'string' })
        .option('category-id', { describe: 'Service category ID', type: 'string' })
        .option('addon-only', { describe: 'Whether service is add-on only', type: 'boolean' })
        .option('active', { describe: 'Enable (--active) or deactivate (--no-active)', type: 'boolean' }),
    async (argv) => {
      await updateService({
        id: argv.id,
        json: argv.json,
        name: argv.name,
        description: argv.description,
        duration: argv.duration,
        priceCents: argv.priceCents,
        clearPrice: argv.clearPrice,
        professionalIds: argv.professionalIds,
        locations: argv.locations,
        locationIds: argv.locationIds,
        taxRateId: argv.taxRateId,
        serviceCategoryId: argv.categoryId,
        addonOnly: argv.addonOnly,
        active: argv.active,
      });
    }
  )
  // =========================================================================
  // Workforce: Schedules, Shifts, Leave & Time Off
  // =========================================================================
  .command(
    'schedules:view',
    'View team working intervals and absences over 1–42 days (default 7 days from today)',
    (y: Argv) =>
      y
        .option('from', { describe: 'Start date (YYYY-MM-DD)', type: 'string' })
        .option('days', { describe: 'Number of days (1–42, default 7)', type: 'number' })
        .option('location-id', { describe: 'Filter by location ID', type: 'string' }),
    async (argv) => {
      await viewSchedules({
        from: argv.from,
        days: argv.days,
        locationId: argv.locationId,
      });
    }
  )
  .command(
    'shifts:list',
    'Get one week of the shift rota starting on --week-start',
    (y: Argv) =>
      y
        .option('week-start', {
          describe: 'Start date of the week (YYYY-MM-DD)',
          type: 'string',
          demandOption: true,
        })
        .option('location-id', { describe: 'Filter by location ID', type: 'string' }),
    async (argv) => {
      await listShifts({ weekStart: argv.weekStart, locationId: argv.locationId });
    }
  )
  .command(
    'shifts:create',
    'Add a draft work shift (not sent to staff until shifts:publish is called)',
    (y: Argv) =>
      y
        .option('date', { describe: 'Shift date (YYYY-MM-DD)', type: 'string', demandOption: true })
        .option('start', {
          describe: 'Start time as HH:MM (e.g. 09:00) or minutes from midnight (0–1439)',
          type: 'string',
          demandOption: true,
        })
        .option('end', {
          describe: 'End time as HH:MM (e.g. 17:00, or 25:00 overnight) or minutes (1–2160)',
          type: 'string',
          demandOption: true,
        })
        .option('professional-id', { describe: 'Assigned professional ID', type: 'string' })
        .option('open', { describe: 'Create as an unassigned open shift', type: 'boolean' })
        .option('location-id', { describe: 'Location ID', type: 'string' })
        .example(
          '$0 shifts:create --date 2026-12-22 --start 09:00 --end 17:00 --professional-id pro_1',
          'Create a draft shift 09:00–17:00'
        ),
    async (argv) => {
      await createShift({
        date: argv.date,
        start: argv.start,
        end: argv.end,
        professionalId: argv.professionalId,
        open: argv.open,
        locationId: argv.locationId,
      });
    }
  )
  .command(
    'shifts:update <id>',
    'Update an existing shift (published shifts become modified until shifts:publish)',
    (y: Argv) =>
      y
        .positional('id', { describe: 'Shift ID', type: 'string', demandOption: true })
        .option('professional-id', { describe: 'Reassign professional ID', type: 'string' })
        .option('open', { describe: 'Convert to an unassigned open shift', type: 'boolean' })
        .option('location-id', { describe: 'Location ID', type: 'string' })
        .option('date', { describe: 'Shift date (YYYY-MM-DD)', type: 'string' })
        .option('start', { describe: 'Start time (HH:MM or 0–1439)', type: 'string' })
        .option('end', { describe: 'End time (HH:MM or 1–2160)', type: 'string' }),
    async (argv) => {
      await updateShift({
        id: argv.id,
        professionalId: argv.professionalId,
        open: argv.open,
        locationId: argv.locationId,
        date: argv.date,
        start: argv.start,
        end: argv.end,
      });
    }
  )
  .command(
    'shifts:remove <id>',
    'Delete a shift (emails assigned staff member if already published)',
    (y: Argv) =>
      y.positional('id', { describe: 'Shift ID', type: 'string', demandOption: true }),
    async (argv) => {
      await removeShift({ id: argv.id });
    }
  )
  .command(
    'shifts:publish',
    'Publish draft and modified shifts for a week (emails every affected staff member)',
    (y: Argv) =>
      y
        .option('week-start', {
          describe: 'Any date in the week to publish (YYYY-MM-DD)',
          type: 'string',
          demandOption: true,
        })
        .option('location-id', { describe: 'Location ID', type: 'string' }),
    async (argv) => {
      await publishShifts({ weekStart: argv.weekStart, locationId: argv.locationId });
    }
  )
  .command(
    'leave:list',
    'List leave requests and approved absences (max 180-day span)',
    (y: Argv) =>
      y
        .option('from', { describe: 'Start date (YYYY-MM-DD)', type: 'string' })
        .option('to', { describe: 'End date (YYYY-MM-DD)', type: 'string' })
        .option('limit', { alias: 'l', describe: 'Max items (1–50, default 25)', type: 'number' }),
    async (argv) => {
      await listLeave({ from: argv.from, to: argv.to, limit: argv.limit });
    }
  )
  .command(
    'leave:balance',
    'Check days of leave used and remaining for a calendar year',
    (y: Argv) =>
      y
        .option('professional-id', { describe: 'Professional ID', type: 'string' })
        .option('year', { describe: 'Calendar year (YYYY)', type: 'string' }),
    async (argv) => {
      await getLeaveBalance({ professionalId: argv.professionalId, year: argv.year });
    }
  )
  .command(
    'leave:categories',
    'List leave categories with IDs, approval rules, and yearly limits',
    {},
    async () => {
      await listLeaveCategories();
    }
  )
  .command(
    'leave:request',
    'Submit a leave request or record an absence (emails approvers/staff)',
    (y: Argv) =>
      y
        .option('professional-id', {
          describe: 'Professional ID',
          type: 'string',
          demandOption: true,
        })
        .option('category-id', {
          describe: 'Category ID from leave:categories',
          type: 'string',
          demandOption: true,
        })
        .option('from', { describe: 'Start date (YYYY-MM-DD)', type: 'string', demandOption: true })
        .option('to', { describe: 'End date (YYYY-MM-DD)', type: 'string', demandOption: true })
        .option('all-day', { describe: 'All-day absence (default true unless start/end given)', type: 'boolean' })
        .option('start-min', { describe: 'Partial-day start (HH:MM or 0–1440)', type: 'string' })
        .option('end-min', { describe: 'Partial-day end (HH:MM or 0–1440)', type: 'string' }),
    async (argv) => {
      await requestLeave({
        professionalId: argv.professionalId,
        categoryId: argv.categoryId,
        from: argv.from,
        to: argv.to,
        allDay: argv.allDay,
        startMin: argv.startMin,
        endMin: argv.endMin,
      });
    }
  )
  .command(
    'leave:approve <id>',
    'Approve or reject a pending leave request (emails staff member)',
    (y: Argv) =>
      y
        .positional('id', { describe: 'Leave request ID', type: 'string', demandOption: true })
        .option('approve', {
          describe: 'Pass --approve to approve or --no-approve to reject',
          type: 'boolean',
          demandOption: true,
        })
        .option('note', { describe: 'Optional decision note (max 300 chars)', type: 'string' }),
    async (argv) => {
      await approveLeave({ id: argv.id, approve: argv.approve, note: argv.note });
    }
  )
  .command(
    'leave:cancel <id>',
    'Withdraw a pending leave request or ongoing absence',
    (y: Argv) =>
      y.positional('id', { describe: 'Leave request ID', type: 'string', demandOption: true }),
    async (argv) => {
      await cancelLeave({ id: argv.id });
    }
  )
  .command(
    'time-off:list',
    'List blocked time periods and business closures',
    (y: Argv) =>
      y
        .option('from', { describe: 'Earliest end date (YYYY-MM-DD, defaults to today)', type: 'string' })
        .option('to', { describe: 'Latest start date (YYYY-MM-DD)', type: 'string' })
        .option('limit', { alias: 'l', describe: 'Max items (1–100, default 50)', type: 'number' }),
    async (argv) => {
      await listTimeOff({ from: argv.from, to: argv.to, limit: argv.limit });
    }
  )
  .command(
    'time-off:add',
    'Add a blocked time period for a professional or close the whole business',
    (y: Argv) =>
      y
        .option('professional-id', { describe: 'Professional ID to block', type: 'string' })
        .option('business-wide', {
          describe: 'Close the entire business (sends professionalId: null; unscoped managers/admins only)',
          type: 'boolean',
          default: false,
        })
        .option('from', { describe: 'Start date (YYYY-MM-DD)', type: 'string', demandOption: true })
        .option('to', { describe: 'End date (YYYY-MM-DD)', type: 'string', demandOption: true })
        .option('all-day', { describe: 'All-day block (default true unless start/end given)', type: 'boolean' })
        .option('start-min', { describe: 'Partial-day start (HH:MM or 0–1440)', type: 'string' })
        .option('end-min', { describe: 'Partial-day end (HH:MM or 0–1440)', type: 'string' })
        .option('reason', { describe: 'Short label (max 80 chars, e.g. "Public holiday")', type: 'string' })
        .option('audience', {
          describe: 'Who is blocked: everyone (all bookings) or online (public booking page only)',
          type: 'string',
          choices: EXCEPTION_AUDIENCES,
        }),
    async (argv) => {
      await addTimeOff({
        professionalId: argv.professionalId,
        businessWide: argv.businessWide,
        from: argv.from,
        to: argv.to,
        allDay: argv.allDay,
        startMin: argv.startMin,
        endMin: argv.endMin,
        reason: argv.reason,
        audience: argv.audience as ExceptionAudience | undefined,
      });
    }
  )
  .command(
    'time-off:remove <id>',
    'Remove a blocked time period or business closure',
    (y: Argv) =>
      y.positional('id', { describe: 'Time-off exception ID', type: 'string', demandOption: true }),
    async (argv) => {
      await removeTimeOff({ id: argv.id });
    }
  )
  // =========================================================================
  // Holiday Rentals: Properties & Stays (Reservations)
  // =========================================================================
  .command('properties:list', 'List accommodation properties, units, capacities, and nightly pricing', {}, async () => {
    await listProperties();
  })
  .command(
    'properties:calendar <propertyId>',
    'View free units per night, stays, and blocked dates for a property (1–62 days)',
    (y: Argv) =>
      y
        .positional('propertyId', { describe: 'Property ID', type: 'string', demandOption: true })
        .option('from', { describe: 'Start date (YYYY-MM-DD, defaults to today)', type: 'string' })
        .option('days', { describe: 'Number of days (1–62, default 14)', type: 'number' }),
    async (argv) => {
      await getPropertyCalendar({
        propertyId: argv.propertyId,
        from: argv.from,
        days: argv.days,
      });
    }
  )
  .command(
    'properties:block',
    'Block dates on an accommodation unit (from inclusive, to exclusive)',
    (y: Argv) =>
      y
        .option('unit-id', { describe: 'Unit ID', type: 'string', demandOption: true })
        .option('from', { describe: 'Start date inclusive (YYYY-MM-DD)', type: 'string', demandOption: true })
        .option('to', { describe: 'End date exclusive (YYYY-MM-DD)', type: 'string', demandOption: true })
        .option('slot', { describe: 'Specific unit slot (1..quantity); omit to block all slots', type: 'number' }),
    async (argv) => {
      await blockProperty({
        unitId: argv.unitId,
        from: argv.from,
        to: argv.to,
        slot: argv.slot,
      });
    }
  )
  .command(
    'properties:unblock <id>',
    'Remove a previously added accommodation date block',
    (y: Argv) =>
      y.positional('id', { describe: 'Property block ID', type: 'string', demandOption: true }),
    async (argv) => {
      await unblockProperty({ id: argv.id });
    }
  )
  .command(
    'reservations:list',
    'List accommodation stays by check-in date (max 180-day span; notes stripped)',
    (y: Argv) =>
      y
        .option('from', { describe: 'Start check-in date (YYYY-MM-DD)', type: 'string' })
        .option('to', { describe: 'End check-in date (YYYY-MM-DD)', type: 'string' })
        .option('property-id', { describe: 'Filter by property ID', type: 'string' })
        .option('limit', { alias: 'l', describe: 'Page size (1–50, default 25)', type: 'number' })
        .option('offset', { describe: 'Pagination offset', type: 'number' }),
    async (argv) => {
      await listReservations({
        from: argv.from,
        to: argv.to,
        propertyId: argv.propertyId,
        limit: argv.limit,
        offset: argv.offset,
      });
    }
  )
  .command(
    'reservations:search',
    'Search available accommodation units and get live stay quotes',
    (y: Argv) =>
      y
        .option('check-in', { describe: 'Check-in date (YYYY-MM-DD)', type: 'string', demandOption: true })
        .option('check-out', { describe: 'Check-out date (YYYY-MM-DD)', type: 'string', demandOption: true })
        .option('guests', { describe: 'Number of guests (1–50)', type: 'number', demandOption: true })
        .option('pets', { describe: 'Number of pets (0–20)', type: 'number' })
        .option('property-id', { describe: 'Filter by property ID', type: 'string' }),
    async (argv) => {
      await searchReservations({
        checkIn: argv.checkIn,
        checkOut: argv.checkOut,
        guests: argv.guests,
        pets: argv.pets,
        propertyId: argv.propertyId,
      });
    }
  )
  .command(
    'reservations:create',
    'Create a confirmed accommodation stay (emails confirmation to guest)',
    (y: Argv) =>
      y
        .option('json', { alias: 'j', describe: 'Path to JSON payload', type: 'string' })
        .option('unit-id', { describe: 'Unit ID from reservations:search', type: 'string' })
        .option('check-in', { describe: 'Check-in date (YYYY-MM-DD)', type: 'string' })
        .option('check-out', { describe: 'Check-out date (YYYY-MM-DD)', type: 'string' })
        .option('guests', { describe: 'Number of guests (1–50)', type: 'number' })
        .option('pets', { describe: 'Number of pets (0–20)', type: 'number' })
        .option('customer-id', { describe: 'Existing customer ID', type: 'string' })
        .option('customer-name', { describe: 'Guest full name (when creating a new customer)', type: 'string' })
        .option('customer-email', { describe: 'Guest email', type: 'string' })
        .option('customer-phone', { describe: 'Guest phone', type: 'string' }),
    async (argv) => {
      await createReservation({
        json: argv.json,
        unitId: argv.unitId,
        checkIn: argv.checkIn,
        checkOut: argv.checkOut,
        guests: argv.guests,
        pets: argv.pets,
        customerId: argv.customerId,
        customerName: argv.customerName,
        customerEmail: argv.customerEmail,
        customerPhone: argv.customerPhone,
      });
    }
  )
  .command(
    'reservations:quote-change <id>',
    'Preview price for changing an existing stay (returns expectedTotalCents for reservations:update)',
    (y: Argv) =>
      y
        .positional('id', { describe: 'Reservation ID', type: 'string', demandOption: true })
        .option('check-in', { describe: 'New check-in date (YYYY-MM-DD)', type: 'string', demandOption: true })
        .option('check-out', { describe: 'New check-out date (YYYY-MM-DD)', type: 'string', demandOption: true })
        .option('guests', { describe: 'Number of guests (1–50)', type: 'number', demandOption: true })
        .option('pets', { describe: 'Number of pets (0–20)', type: 'number' })
        .option('unit-id', { describe: 'Optional new unit ID', type: 'string' }),
    async (argv) => {
      await quoteReservationChange({
        id: argv.id,
        checkIn: argv.checkIn,
        checkOut: argv.checkOut,
        guests: argv.guests,
        pets: argv.pets,
        unitId: argv.unitId,
      });
    }
  )
  .command(
    'reservations:update <id>',
    'Update an existing stay at the quoted price (emails guest about the change)',
    (y: Argv) =>
      y
        .positional('id', { describe: 'Reservation ID', type: 'string', demandOption: true })
        .option('check-in', { describe: 'New check-in date (YYYY-MM-DD)', type: 'string', demandOption: true })
        .option('check-out', { describe: 'New check-out date (YYYY-MM-DD)', type: 'string', demandOption: true })
        .option('guests', { describe: 'Number of guests (1–50)', type: 'number', demandOption: true })
        .option('expected-total-cents', {
          describe: 'Total price in minor currency units returned by reservations:quote-change',
          type: 'number',
          demandOption: true,
        })
        .option('pets', { describe: 'Number of pets (0–20)', type: 'number' })
        .option('unit-id', { describe: 'Optional new unit ID', type: 'string' }),
    async (argv) => {
      await updateReservation({
        id: argv.id,
        checkIn: argv.checkIn,
        checkOut: argv.checkOut,
        guests: argv.guests,
        expectedTotalCents: argv.expectedTotalCents,
        pets: argv.pets,
        unitId: argv.unitId,
      });
    }
  )
  .command(
    'reservations:confirm <id>',
    'Confirm a pending accommodation stay (emails confirmation to guest)',
    (y: Argv) =>
      y.positional('id', { describe: 'Reservation ID', type: 'string', demandOption: true }),
    async (argv) => {
      await confirmReservation({ id: argv.id });
    }
  )
  .command(
    'reservations:complete <id>',
    'Mark a confirmed accommodation stay as completed',
    (y: Argv) =>
      y.positional('id', { describe: 'Reservation ID', type: 'string', demandOption: true }),
    async (argv) => {
      await completeReservation({ id: argv.id });
    }
  )
  .command(
    'reservations:cancel <id>',
    'Cancel an accommodation stay and free its nights (emails cancellation notice to guest)',
    (y: Argv) =>
      y.positional('id', { describe: 'Reservation ID', type: 'string', demandOption: true }),
    async (argv) => {
      await cancelReservation({ id: argv.id });
    }
  )
  .demandCommand(1, 'Specify a command. Run `readydays --help` to see all available commands.')
  .strict()
  .help()
  .alias('help', 'h')
  .version(getCliVersion())
  .alias('version', 'v')
  .epilogue(
    'Hosted MCP server: https://www.readydays.com/api/mcp (Calendário Virtual: https://www.calendariovirtual.com/api/mcp)\nDocs: https://www.readydays.com/mcp'
  )
  .parse();
