import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { canTransitionTicketStatus, TicketStatus, UserRoleType } from '../src/lib/ticket-state-machine';

interface StateTransitionTestCase {
  from: TicketStatus;
  to: TicketStatus;
  role: UserRoleType;
  expectedAllowed: boolean;
  description: string;
}

describe('Ticket State Machine Table-Driven Tests', () => {
  const testCases: StateTransitionTestCase[] = [
    // 1. Specified Workflow Happy Paths
    {
      from: 'NEW',
      to: 'ASSIGNED',
      role: 'company',
      expectedAllowed: true,
      description: 'NEW -> ASSIGNED (company dispatch engineer) should be allowed',
    },
    {
      from: 'ASSIGNED',
      to: 'IN_PROGRESS',
      role: 'engineer',
      expectedAllowed: true,
      description: 'ASSIGNED -> IN_PROGRESS (engineer starts work) should be allowed',
    },
    {
      from: 'IN_PROGRESS',
      to: 'AWAITING_CUSTOMER',
      role: 'engineer',
      expectedAllowed: true,
      description: 'IN_PROGRESS -> AWAITING_CUSTOMER (engineer submits resolution) should be allowed',
    },
    {
      from: 'AWAITING_CUSTOMER',
      to: 'CLOSED',
      role: 'customer',
      expectedAllowed: true,
      description: 'AWAITING_CUSTOMER -> CLOSED (customer confirms with OTP) should be allowed',
    },
    {
      from: 'CLOSED',
      to: 'REOPENED',
      role: 'customer',
      expectedAllowed: true,
      description: 'CLOSED -> REOPENED (customer reopens ticket) should be allowed',
    },
    {
      from: 'CLOSED',
      to: 'REOPENED',
      role: 'company',
      expectedAllowed: true,
      description: 'CLOSED -> REOPENED (company admin reopens ticket) should be allowed',
    },
    {
      from: 'REOPENED',
      to: 'IN_PROGRESS',
      role: 'engineer',
      expectedAllowed: true,
      description: 'REOPENED -> IN_PROGRESS (engineer restarts work) should be allowed',
    },
    {
      from: 'REOPENED',
      to: 'AWAITING_CUSTOMER',
      role: 'engineer',
      expectedAllowed: true,
      description: 'REOPENED -> AWAITING_CUSTOMER (engineer resolves reopened ticket) should be allowed',
    },

    // 2. Specified Workflow Rejection Cases
    {
      from: 'NEW',
      to: 'CLOSED',
      role: 'customer',
      expectedAllowed: false,
      description: 'NEW -> CLOSED (customer closing unworked ticket) must be rejected',
    },
    {
      from: 'ASSIGNED',
      to: 'CLOSED',
      role: 'customer',
      expectedAllowed: false,
      description: 'ASSIGNED -> CLOSED (customer closing assigned ticket before resolution) must be rejected',
    },

    // 3. Strict Engineer Permission Guards (Engineers can NEVER close tickets directly)
    {
      from: 'IN_PROGRESS',
      to: 'CLOSED',
      role: 'engineer',
      expectedAllowed: false,
      description: 'IN_PROGRESS -> CLOSED (engineer closing directly without customer OTP) must be rejected',
    },
    {
      from: 'AWAITING_CUSTOMER',
      to: 'CLOSED',
      role: 'engineer',
      expectedAllowed: false,
      description: 'AWAITING_CUSTOMER -> CLOSED (engineer attempting to verify closure) must be rejected',
    },
    {
      from: 'CLOSED',
      to: 'REOPENED',
      role: 'engineer',
      expectedAllowed: false,
      description: 'CLOSED -> REOPENED (engineer attempting to reopen closed ticket) must be rejected',
    },

    // 4. Strict Customer Role Scope Guards (Customers cannot change work state)
    {
      from: 'NEW',
      to: 'ASSIGNED',
      role: 'customer',
      expectedAllowed: false,
      description: 'NEW -> ASSIGNED (customer assigning ticket) must be rejected',
    },
    {
      from: 'ASSIGNED',
      to: 'IN_PROGRESS',
      role: 'customer',
      expectedAllowed: false,
      description: 'ASSIGNED -> IN_PROGRESS (customer starting ticket) must be rejected',
    },
    {
      from: 'IN_PROGRESS',
      to: 'AWAITING_CUSTOMER',
      role: 'customer',
      expectedAllowed: false,
      description: 'IN_PROGRESS -> AWAITING_CUSTOMER (customer resolving ticket) must be rejected',
    },

    // 5. Invalid State Graph Transitions (Disallowed regardless of role)
    {
      from: 'NEW',
      to: 'REOPENED',
      role: 'company',
      expectedAllowed: false,
      description: 'NEW -> REOPENED (never closed) must be rejected',
    },
    {
      from: 'NEW',
      to: 'AWAITING_CUSTOMER',
      role: 'engineer',
      expectedAllowed: false,
      description: 'NEW -> AWAITING_CUSTOMER (skipping assignment and work) must be rejected',
    },
    {
      from: 'CLOSED',
      to: 'IN_PROGRESS',
      role: 'engineer',
      expectedAllowed: false,
      description: 'CLOSED -> IN_PROGRESS (must reopen first) must be rejected',
    },
    {
      from: 'CLOSED',
      to: 'ASSIGNED',
      role: 'company',
      expectedAllowed: false,
      description: 'CLOSED -> ASSIGNED (invalid graph edge) must be rejected',
    },
    {
      from: 'AWAITING_CUSTOMER',
      to: 'IN_PROGRESS',
      role: 'engineer',
      expectedAllowed: false,
      description: 'AWAITING_CUSTOMER -> IN_PROGRESS (waiting on customer) must be rejected',
    },
  ];

  for (const tc of testCases) {
    it(tc.description, () => {
      const result = canTransitionTicketStatus(tc.from, tc.to, tc.role);
      assert.equal(
        result.allowed,
        tc.expectedAllowed,
        `Expected transition from ${tc.from} to ${tc.to} by ${tc.role} to be ${tc.expectedAllowed ? 'ALLOWED' : 'REJECTED'}, but got ${result.allowed}. Reason: ${result.reason || 'None'}`
      );
    });
  }
});
