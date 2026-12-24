export const reports = {
  Tickets: ['Ticket ID', 'Created (IST)', 'Customer ID', 'Franchisee', 'Franchisee code', 'City', 'Product',
    'Serial number', 'Engineer', 'Priority', 'Status', 'Visit date', 'Updated (IST)', 'Contact person',
    'Mobile', 'Email', 'Problem', 'Diagnosis', 'Work performed', 'Closed (IST)'],
  Customers: ['Customer ID', 'Franchisee', 'Franchisee code', 'City', 'Contact person', 'Created (IST)',
    'Mobile', 'Email', 'Address'],
  Engineers: ['Engineer', 'Specialization', 'Franchisee', 'Franchisee code', 'City', 'Created (IST)', 'Mobile', 'Email'],
} as const;

export type Report = keyof typeof reports;
export const priorities = ['Low', 'Medium', 'High', 'Critical'] as const;
export const maxRows = 5000;
