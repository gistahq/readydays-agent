export const BRAND_IDS = ['readydays', 'calendario'] as const;
export type BrandId = (typeof BRAND_IDS)[number];

export const OAUTH_SCOPES = ['mcp:read', 'mcp:write'] as const;
export type OAuthScope = (typeof OAUTH_SCOPES)[number];

export const APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'cancelled',
  'completed',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const APPOINTMENT_LOCATIONS = [
  'in_person',
  'online',
  'at_customer',
] as const;
export type AppointmentLocation = (typeof APPOINTMENT_LOCATIONS)[number];

export const STAFF_CANCEL_REASONS = [
  'customer_request',
  'staff_unavailable',
  'schedule_change',
  'double_booking',
  'unconfirmed',
  'other',
] as const;
export type StaffCancelReason = (typeof STAFF_CANCEL_REASONS)[number];

export const EXCEPTION_AUDIENCES = ['everyone', 'online'] as const;
export type ExceptionAudience = (typeof EXCEPTION_AUDIENCES)[number];

export interface StoredCredentials {
  origin: string;
  resource: string;
  clientId?: string;
  accessToken: string;
  refreshToken?: string;
  /** Epoch milliseconds when the access token expires. */
  expiresAt?: number;
  scopes: OAuthScope[];
  updatedAt: string;
}

export type AuthSource = 'env' | 'credentials' | 'none';

export interface AuthStatusResult {
  authenticated: boolean;
  source: AuthSource;
  origin: string;
  mcpUrl: string;
  scopes: OAuthScope[];
  tokenPreview?: string;
  expiresAt?: string;
  expired?: boolean;
  hasRefreshToken?: boolean;
  clientId?: string;
  credentialsFile?: string;
}

export interface OAuthServerMetadata {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint?: string;
  revocation_endpoint?: string;
  scopes_supported?: string[];
  code_challenge_methods_supported?: string[];
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
}

export interface McpToolInfo {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
    openWorldHint?: boolean;
  };
}
