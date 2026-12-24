export const emailHeaderBackground = '#343434';
export const kinds = ['franchisee', 'customer', 'otp'] as const;
export type Kind = typeof kinds[number];
export type Template = { subject: string; body: string };
export const labels = {
  franchisee: 'Franchisee ticket notice',
  customer: 'Customer ticket notice',
  otp: 'Customer verification code',
};
export const defaults: Record<Kind, Template> = {
  franchisee: {
    subject: 'New service ticket {{ticketNumber}} for {{customerName}}',
    body: 'Dear {{franchiseeName}},\n\nA service ticket has been created for {{customerName}} ({{customerCode}}).\n\nTicket ID: {{ticketNumber}}\nProduct: {{product}}\nPriority: {{priority}}\nAssigned engineer: {{engineer}}',
  },
  customer: {
    subject: '[AIT WORLD AUTOMATION] Ticket Created: {{ticketNumber}} - {{product}}',
    body: 'Dear {{customerName}},\n\nA new service ticket has been created for your equipment.\n\nTicket ID: {{ticketNumber}}\nProduct: {{product}}\nSerial number: {{serialNumber}}\nPriority: {{priority}}\n\nYou can track this ticket in your customer portal.',
  },
  otp: {
    subject: 'AIT WORLD AUTOMATION - One-Time Verification Code (OTP)',
    body: 'You have requested access to review or confirm your service ticket.',
  },
};
export const sample = {
  ticketNumber: 'TKT-2026-00125', customerName: 'Demo Customer', customerCode: 'CUS-000125',
  franchiseeName: 'Surat Service', product: 'Industrial pump', serialNumber: 'P-125',
  priority: 'Medium', engineer: 'Demo Engineer',
};
export const otpWarning = 'This code is valid for 5 minutes. Do not share this code with anyone.';
export function substitute(text: string, values: Record<string, string>) {
  return text.replace(/\{\{(\w+)\}\}/g, (token, key) => Object.hasOwn(values, key) ? values[key] : token);
}
export function templateError(kind: Kind, template: Template) {
  const text = template.subject + '\n' + template.body;
  const remaining = kind === 'otp' ? text : substitute(text, sample);
  if (/[{}]/.test(remaining)) return 'Use only the listed placeholders, with double braces.';
  if (kind !== 'otp' && !text.includes('{{ticketNumber}}')) return 'Include {{ticketNumber}} in the subject or message.';
  if (/[\r\n]/.test(template.subject)) return 'The subject must fit on one line.';
}
