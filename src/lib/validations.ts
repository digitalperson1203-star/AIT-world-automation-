import { z } from 'zod';

/**
 * Normalizes email address to trimmed lowercase.
 */
export function normalizeEmail(email: string): string {
  if (!email) return '';
  return email.trim().toLowerCase();
}

/**
 * Normalizes phone numbers to standard canonical E.164 format.
 * Automatically handles Indian 10-digit numbers, spaces, hyphens, and leading zeros.
 */
export function normalizePhoneNumber(phone: string): string {
  if (!phone) return '';
  // Remove all whitespace, dashes, parentheses, dots
  let cleaned = phone.trim().replace(/[\s\-\(\)\.]/g, '');

  // If starts with 0 and 11 digits (e.g. 09876543210), strip the leading 0
  if (cleaned.startsWith('0') && cleaned.length === 11) {
    cleaned = cleaned.substring(1);
  }

  // If 10 digits, assume standard Indian mobile number (+91)
  if (/^\d{10}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }

  // If starts with 91 and has 12 digits (no +), add +
  if (/^91\d{10}$/.test(cleaned)) {
    return `+${cleaned}`;
  }

  // If already starts with +, ensure digits follow
  if (cleaned.startsWith('+') && /^\+\d{10,15}$/.test(cleaned)) {
    return cleaned;
  }

  // Fallback
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

// Reusable Primitive Validation Schemas
export const emailSchema = z
  .string()
  .trim()
  .email('Invalid email address')
  .max(100)
  .transform(normalizeEmail);

export const mobileSchema = z
  .string()
  .trim()
  .min(8, 'Mobile number must be at least 8 characters')
  .max(25)
  .refine(
    (val) => {
      const stripped = val.replace(/[\s\-\(\)\.]/g, '');
      return /^(\+?\d{10,15})$/.test(stripped);
    },
    { message: 'Invalid phone number format. Must contain 10-15 digits.' }
  )
  .transform(normalizePhoneNumber);

export const ticketIdentifierSchema = z
  .string()
  .trim()
  .refine(
    (val) => /^(TKT-\d{4}-\d{5}|[a-z0-9_-]{10,36})$/i.test(val),
    { message: 'Invalid ticket ID or number format.' }
  );

export const customerIdentifierSchema = z
  .string()
  .trim()
  .refine(
    (val) => /^(CUS-\d{6}|cus-[a-z0-9_-]+|[a-z0-9_-]{10,36})$/i.test(val),
    { message: 'Invalid customer ID or code format.' }
  );

export const engineerIdentifierSchema = z
  .string()
  .trim()
  .refine(
    (val) => /^(eng-[a-z0-9_-]+|[a-z0-9_-]{10,36})$/i.test(val),
    { message: 'Invalid engineer ID format.' }
  );

export const ticketStatusSchema = z.enum([
  'NEW',
  'ASSIGNED',
  'IN_PROGRESS',
  'AWAITING_CUSTOMER',
  'CLOSED',
  'REOPENED',
]);

export const attachmentFilenameSchema = z
  .string()
  .trim()
  .regex(/^[a-f0-9]{32}\.(jpg|png|webp|pdf)$/i, 'Invalid attachment filename.');

export const attachmentUrlOrFilenameSchema = z
  .string()
  .trim()
  .regex(/^(\/api\/uploads\/)?[a-f0-9]{32}\.(jpg|png|webp|pdf)$/i, 'Invalid attachment reference.');

export const confirmationCodeSchema = z
  .string()
  .trim()
  .regex(/^CNF-\d{4}-\d{5}-\d{4}(-REOPEN)?$/, 'Invalid confirmation code format.');

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

// Domain Object Schemas
export const createCustomerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  franchiseeCode: z.string().trim().min(1, "Select a franchisee.").max(40),
  mobile: mobileSchema,
  email: emailSchema,
  address: z.string().trim().max(300).optional().default(''),
});

export const createTicketSchema = z.object({
  customerId: z.string().trim().min(1, 'Customer is required').max(100),
  productName: z.string().trim().min(2, 'Product Name is required').max(100),
  serialNumber: z.string().trim().max(100).optional().default('N/A'),
  problemDescription: z.string().trim().min(5, 'Problem description must be at least 5 characters').max(2000),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']).optional().default('Medium'),
  engineerId: z.string().trim().max(100).optional().nullable(),
  visitDate: z.union([z.literal(''), z.iso.date()]).optional().nullable(),
});

export const submitResolutionSchema = z.object({
  diagnosis: z.string().trim().min(5, 'Diagnosis must be at least 5 characters').max(2000),
  workPerformed: z.string().trim().min(5, 'Work performed must be at least 5 characters').max(2000),
  partsUsed: z.string().trim().max(500).optional().default(''),
  engineerNotes: z.string().trim().max(1000).optional().default(''),
  attachments: z.array(attachmentUrlOrFilenameSchema).max(20).optional(),
});

export const closeTicketSchema = z.object({
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  customerName: z.string().trim().max(100).optional(),
});

export const reopenTicketSchema = z.object({
  reopenReason: z.string().trim().min(3, 'Reopen reason is required').max(500),
  reopenComments: z.string().trim().max(1000).optional().default(''),
  customerName: z.string().trim().max(100).optional(),
});
