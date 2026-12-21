export type TicketStatus = 'NEW' | 'ASSIGNED' | 'IN_PROGRESS' | 'AWAITING_CUSTOMER' | 'CLOSED' | 'REOPENED';

export type UserRoleType = 'company' | 'engineer' | 'customer';

const ALLOWED_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  NEW: ['ASSIGNED', 'IN_PROGRESS'],
  ASSIGNED: ['IN_PROGRESS', 'AWAITING_CUSTOMER'],
  IN_PROGRESS: ['AWAITING_CUSTOMER'],
  AWAITING_CUSTOMER: ['CLOSED', 'REOPENED'],
  CLOSED: ['REOPENED'], // Customer can reopen closed ticket if problem persists
  REOPENED: ['IN_PROGRESS', 'AWAITING_CUSTOMER'],
};

export function canTransitionTicketStatus(
  currentStatus: TicketStatus,
  targetStatus: TicketStatus,
  actorRole: UserRoleType
): { allowed: boolean; reason?: string } {
  // Validate allowed state graph
  const allowedNext = ALLOWED_TRANSITIONS[currentStatus] || [];
  if (!allowedNext.includes(targetStatus)) {
    return {
      allowed: false,
      reason: `Invalid state transition from '${currentStatus}' to '${targetStatus}'.`,
    };
  }

  // Role permissions check
  if (actorRole === 'engineer') {
    if (targetStatus === 'CLOSED') {
      return {
        allowed: false,
        reason: 'Engineers are strictly forbidden from closing tickets directly. Customer OTP confirmation is required.',
      };
    }
    if (targetStatus !== 'AWAITING_CUSTOMER' && targetStatus !== 'IN_PROGRESS') {
      return {
        allowed: false,
        reason: `Engineers can only update tickets to 'IN_PROGRESS' or 'AWAITING_CUSTOMER'.`,
      };
    }
  }

  if (actorRole === 'customer') {
    if (currentStatus !== 'AWAITING_CUSTOMER' && currentStatus !== 'CLOSED') {
      return {
        allowed: false,
        reason: 'Customers can only take actions on tickets in AWAITING_CUSTOMER or CLOSED status.',
      };
    }
    if (currentStatus === 'CLOSED' && targetStatus !== 'REOPENED') {
      return {
        allowed: false,
        reason: 'A closed ticket can only be reopened.',
      };
    }
    if (targetStatus !== 'CLOSED' && targetStatus !== 'REOPENED') {
      return {
        allowed: false,
        reason: 'Customers can only Close or Reopen tickets.',
      };
    }
  }

  return { allowed: true };
}
