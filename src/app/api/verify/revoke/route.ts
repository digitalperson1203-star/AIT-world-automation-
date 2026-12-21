import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, requireRole, requireTicketAccess, verifyRequestOrigin } from '@/lib/auth-guard';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { recordAuditLog } from '@/lib/audit-service';
import { getClientIp } from '@/lib/security-audit';
import { handleApiError, HttpError } from '@/lib/api-error';
import crypto from 'crypto';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const revokeTokenSchema = z.object({
  token: z.string().min(1, 'Token or confirmation identifier is required.'),
  reason: z.string().min(3, 'Revocation reason must be at least 3 characters.').max(500),
});

/**
 * QR Verification Token Revocation API (Item 76).
 * Allows company administrators or ticket owners to invalidate a QR verification token
 * if a ticket is compromised, customer requests revocation, or a security incident occurs.
 */
export async function POST(request: Request) {
  try {
    verifyRequestOrigin(request);
    const session = await requireSession(request);
    const ip = getClientIp(request);

    // Only company administrators and customer ticket owners may revoke verification tokens
    requireRole(['company', 'customer'], session);

    const body = await parseJsonWithLimit(request);
    const parsed = revokeTokenSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid revocation request.');
    }

    const { token, reason } = parsed.data;

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    // Locate confirmation by verificationToken, tokenHash, or confirmationCode
    const confirmation = await prisma.customerConfirmation.findFirst({
      where: {
        OR: [
          { verificationToken: token },
          { tokenHash },
          { confirmationCode: token },
        ],
      },
      include: {
        ticket: true,
      },
    });

    if (!confirmation) {
      throw new HttpError(404, 'Verification record not found.');
    }

    // Verify ticket ownership/access
    requireTicketAccess(confirmation.ticket, session);

    if (confirmation.tokenRevokedAt) {
      return NextResponse.json({
        success: true,
        message: 'Verification token was already revoked.',
        revokedAt: confirmation.tokenRevokedAt,
      });
    }

    const revokedAt = new Date();

    // Atomic CAS transaction: Update confirmation only if still unrevoked + append-only audit log
    const didRevoke = await prisma.$transaction(async (tx) => {
      const updated = await tx.customerConfirmation.updateMany({
        where: { id: confirmation.id, tokenRevokedAt: null },
        data: {
          tokenRevokedAt: revokedAt,
          tokenRevocationReason: reason,
        },
      });

      if (updated.count !== 1) {
        return false;
      }

      await recordAuditLog(
        {
          ticketId: confirmation.ticketId,
          action: 'QR_VERIFICATION_REVOKED',
          actor: session.name ? `${session.role} (${session.name})` : session.role,
          resource: `CustomerConfirmation:${confirmation.confirmationCode}`,
          beforeState: 'ACTIVE',
          afterState: 'REVOKED',
          reason: `Revoked: ${reason}`,
          ip,
        },
        tx
      );
      return true;
    });

    if (!didRevoke) {
      return NextResponse.json({
        success: true,
        message: 'Verification token was already revoked.',
        revokedAt,
      });
    }

    return NextResponse.json({
      success: true,
      message: 'QR verification token has been revoked successfully.',
      revokedAt,
      reason,
    });
  } catch (error: any) {
    return handleApiError(error, 'QR Token Revoke API');
  }
}
