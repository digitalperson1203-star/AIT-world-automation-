import type { SessionData } from './auth-session';

export function reportResolution(role: SessionData['role']) {
  return {
    orderBy: { submittedAt: 'desc' as const },
    take: 1,
    select: {
      diagnosis: true,
      workPerformed: true,
      partsUsed: true,
      engineerNotes: role === 'company' || role === 'engineer',
    },
  };
}
