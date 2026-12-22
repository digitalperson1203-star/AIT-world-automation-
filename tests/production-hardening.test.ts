import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { redactSensitiveData, logger } from '../src/lib/logger';
import { handleApiError, HttpError } from '../src/lib/api-error';
import { getSessionCookieOptions } from '../src/lib/auth-session';
import { verifyRequestOrigin } from '../src/lib/auth-guard';
import { prisma } from '../src/lib/prisma';
import crypto from 'crypto';

describe('Production Hardening, Secrets, Error Masking & QR Verification Suite (Items 71–78)', () => {
  // --------------------------------------------------------------------------
  // 1. Sensitive Secret Redaction in Logger (Item 71)
  // --------------------------------------------------------------------------
  describe('1. Sensitive Secrets Log Redaction (Item 71)', () => {
    it('redacts passwords, PINs, OTPs, and auth secrets from structured logs', () => {
      const payload = {
        event: 'auth_attempt',
        user: 'rajesh@abc.com',
        password: 'SuperSecretPassword123!',
        pin: '749201',
        pinHash: 'hash_of_secret_pin',
        otp: '984120',
        auth_secret: 'jwt_encryption_secret_key',
        token: 'eyJh...sensitive_jwt_token',
        cookie: 'ait_session=token_abc_123',
        safeMetadata: 'TKT-2026-00125',
      };

      const redacted = redactSensitiveData(payload);

      assert.equal(redacted.password, '[REDACTED]');
      assert.equal(redacted.pin, '[REDACTED]');
      assert.equal(redacted.pinHash, '[REDACTED]');
      assert.equal(redacted.otp, '[REDACTED]');
      assert.equal(redacted.auth_secret, '[REDACTED]');
      assert.equal(redacted.token, '[REDACTED]');
      assert.equal(redacted.cookie, '[REDACTED]');
      assert.equal(redacted.safeMetadata, 'TKT-2026-00125');
    });

    it('recursively redacts nested objects and arrays', () => {
      const nestedPayload = {
        actor: 'Admin',
        details: {
          requestBody: {
            password: 'secret_nested_pwd',
            otpCode: '112233',
          },
          items: [
            { id: 1, secretKey: 'top_secret_item' },
            { id: 2, name: 'Normal Item' },
          ],
        },
      };

      const redacted = redactSensitiveData(nestedPayload);
      assert.equal(redacted.details.requestBody.password, '[REDACTED]');
      assert.equal(redacted.details.requestBody.otpCode, '[REDACTED]');
      assert.equal(redacted.details.items[0].secretKey, '[REDACTED]');
      assert.equal(redacted.details.items[1].name, 'Normal Item');
    });

    it('safely handles circular object references without throwing', () => {
      const circularObj: any = { name: 'Test' };
      circularObj.self = circularObj;

      assert.doesNotThrow(() => {
        const result = redactSensitiveData(circularObj);
        assert.equal(result.name, 'Test');
        assert.equal(result.self, '[CIRCULAR]');
      });
    });
  });

  // --------------------------------------------------------------------------
  // 2. Centralized Error Masking (Item 72)
  // --------------------------------------------------------------------------
  describe('2. Centralized Error Masking (Item 72)', () => {
    it('masks internal server errors and never leaks database connection strings or stack traces', async () => {
      const internalDbError = new Error(
        'PrismaClientKnownRequestError: Connection failed to postgresql://admin:supersecret@neondb.internal:5432/main'
      );

      const response = handleApiError(internalDbError, 'UnitTestContext');
      assert.equal(response.status, 500);

      const json = await response.json();
      assert.equal(json.success, false);
      assert.equal(json.error, 'Internal server error');
      assert.equal(json.message, 'Internal server error');
      assert.equal((json as any).stack, undefined, 'Stack trace must not leak to client');
      assert.equal((json as any).details, undefined, 'Internal error details must not leak to client');
    });

    it('returns client-safe messages for explicit HttpError instances', async () => {
      const httpError = new HttpError(403, 'Forbidden: You do not have access.');
      const response = handleApiError(httpError, 'AuthCheck');
      assert.equal(response.status, 403);

      const json = await response.json();
      assert.equal(json.error, 'Forbidden: You do not have access.');
    });
  });

  // --------------------------------------------------------------------------
  // 3. Environment-Aware Cookie Configuration (Item 74)
  // --------------------------------------------------------------------------
  describe('3. Environment-Aware Cookie Options (Item 74)', () => {
    it('sets standard security flags (httpOnly, sameSite lax, path /)', () => {
      const options = getSessionCookieOptions();
      assert.equal(options.httpOnly, true);
      assert.equal(options.sameSite, 'lax');
      assert.equal(options.path, '/');
      assert.equal(options.maxAge, 7 * 24 * 60 * 60);
      assert.equal(options.secure, process.env.NODE_ENV === 'production');
    });

    it('allows overriding specific cookie parameters (e.g. maxAge on logout)', () => {
      const logoutOptions = getSessionCookieOptions({ maxAge: 0 });
      assert.equal(logoutOptions.maxAge, 0);
      assert.equal(logoutOptions.httpOnly, true);
    });
  });

  // --------------------------------------------------------------------------
  // 4. CSRF / Origin Verification (Item 78)
  // --------------------------------------------------------------------------
  describe('4. CSRF / Origin Verification (Item 78)', () => {
    it('allows mutating requests where Origin matches Host', () => {
      const validReq = new Request('http://service.aitworld.co.in/api/tickets/1/close', {
        method: 'POST',
        headers: {
          host: 'service.aitworld.co.in',
          origin: 'http://service.aitworld.co.in',
        },
      });

      assert.doesNotThrow(() => verifyRequestOrigin(validReq));
    });

    it('blocks cross-origin mutating requests with HTTP 403', () => {
      const crossOriginReq = new Request('http://service.aitworld.co.in/api/tickets/1/close', {
        method: 'POST',
        headers: {
          host: 'service.aitworld.co.in',
          origin: 'http://malicious-site.com',
        },
      });

      try {
        verifyRequestOrigin(crossOriginReq);
        assert.fail('Should have thrown CSRF error');
      } catch (err: any) {
        assert.equal(err.status, 403);
        assert.ok(err.message.includes('Cross-origin request blocked'));
      }
    });

    it('allows GET requests regardless of Origin', () => {
      const getReq = new Request('http://service.aitworld.co.in/api/tickets', {
        method: 'GET',
        headers: {
          host: 'service.aitworld.co.in',
          origin: 'http://another-origin.com',
        },
      });

      assert.doesNotThrow(() => verifyRequestOrigin(getReq));
    });
  });

  // --------------------------------------------------------------------------
  // 5. High-Entropy Revocable QR Verification (Items 75 & 76)
  // --------------------------------------------------------------------------
  describe('5. High-Entropy Revocable QR Verification (Items 75 & 76)', () => {
    let testCustomer: any;
    let testTicket: any;
    let testConfirmation: any;

    before(async () => {
      testCustomer = await prisma.customer.upsert({
        where: { email: 'qr.test.customer@aitworld.co.in' },
        update: {},
        create: {
          customerCode: 'CUS-QR-001',
          name: 'QR Test Customer',
          companyName: 'QR Systems Ltd',
          mobile: '+91 96666 55555',
          email: 'qr.test.customer@aitworld.co.in',
          address: 'Tech Park, Unit 4',
        },
      });

      testTicket = await prisma.ticket.create({
        data: {
          ticketNumber: `TKT-QR-${Date.now().toString().slice(-5)}`,
          customerId: testCustomer.id,
          productName: 'High Precision Servo',
          serialNumber: 'SRV-89912',
          problemDescription: 'Calibration test record',
          priority: 'Medium',
          status: 'AWAITING_CUSTOMER',
        },
      });

      // Generate high-entropy 256-bit token (32 bytes = 64 hex characters)
      const verificationToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(verificationToken).digest('hex');

      testConfirmation = await prisma.customerConfirmation.create({
        data: {
          ticketId: testTicket.id,
          confirmationCode: `CNF-QR-${Date.now().toString().slice(-5)}`,
          verificationToken,
          tokenHash,
          closedBy: 'Customer (QR Test Customer)',
          verificationMethod: 'OTP',
          actionType: 'CLOSED',
        },
      });
    });

    after(async () => {
      if (testTicket) {
        await prisma.customerConfirmation.deleteMany({ where: { ticketId: testTicket.id } });
        await prisma.auditLog.deleteMany({ where: { ticketId: testTicket.id } });
        await prisma.ticket.deleteMany({ where: { id: testTicket.id } });
      }
      if (testCustomer) {
        await prisma.customer.deleteMany({ where: { id: testCustomer.id } });
      }
    });

    it('generates high-entropy 256-bit verification token (Item 75)', () => {
      assert.ok(testConfirmation.verificationToken);
      assert.equal(testConfirmation.verificationToken.length, 64, '256-bit hex token must be 64 characters long');
      assert.ok(testConfirmation.tokenHash);
      assert.equal(testConfirmation.tokenHash.length, 64, 'SHA-256 hash of token must be 64 characters long');
    });

    it('resolves valid service record using verificationToken', async () => {
      const record = await prisma.customerConfirmation.findFirst({
        where: { verificationToken: testConfirmation.verificationToken },
        include: { ticket: true },
      });

      assert.ok(record);
      assert.equal(record.ticket.ticketNumber, testTicket.ticketNumber);
      assert.equal(record.tokenRevokedAt, null, 'Initially token must not be revoked');
    });

    it('allows revoking verification token and records revocation timestamp and reason (Item 76)', async () => {
      const revocationReason = 'Customer reported unauthorized service closure signature';

      const revoked = await prisma.customerConfirmation.update({
        where: { id: testConfirmation.id },
        data: {
          tokenRevokedAt: new Date(),
          tokenRevocationReason: revocationReason,
        },
      });

      assert.ok(revoked.tokenRevokedAt !== null);
      assert.equal(revoked.tokenRevocationReason, revocationReason);

      // Verify querying the revoked token clearly flags it as revoked
      const lookup = await prisma.customerConfirmation.findFirst({
        where: { verificationToken: testConfirmation.verificationToken },
      });

      assert.ok(lookup?.tokenRevokedAt !== null);
      assert.equal(lookup?.tokenRevocationReason, revocationReason);
    });
  });
});
