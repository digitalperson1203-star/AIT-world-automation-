import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth-session';
import { prisma } from '@/lib/prisma';
import { recordSecurityAudit, getClientIp } from '@/lib/security-audit';
import fs from 'fs';
import path from 'path';
import { handleApiError } from '@/lib/api-error';

const MIME_MAP: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

export async function GET(
  request: Request,
  { params: pendingParams }: { params: Promise<{ filename: string }> }
) {
  const params = await pendingParams;
  const ip = getClientIp(request);
  const userAgent = request.headers.get('user-agent') || undefined;

  try {
    const { filename } = params;

    // 1. Authorization check: must have active session
    const session = await getSession(request);
    if (!session) {
      await recordSecurityAudit({
        event: 'UNAUTHORIZED_ACCESS_ATTEMPT',
        actor: 'ANONYMOUS',
        ip,
        userAgent,
        resource: `/api/uploads/${filename}`,
        details: 'Attempted to download attachment without active session.',
      });

      return NextResponse.json(
        { success: false, error: 'Authentication required to view attachment.' },
        { status: 401 }
      );
    }

    // 2. Strict filename regex validation to block path traversal
    if (!/^[a-f0-9]{32}\.(jpg|png|webp|pdf)$/i.test(filename)) {
      return NextResponse.json(
        { success: false, error: 'Invalid attachment filename format.' },
        { status: 400 }
      );
    }

    // 3. Verify session -> ticket -> attachment ownership (fail closed when DB record is missing)
    const attachment = await prisma.attachment.findUnique({
      where: { filename },
      select: { id: true, uploadedById: true, uploadedByRole: true, ticket: { select: { customerId: true, engineerId: true } } },
    });

    if (!attachment) {
      await recordSecurityAudit({
        event: 'FORBIDDEN_ACCESS_ATTEMPT',
        actor: session.name || session.id,
        role: session.role,
        ip,
        userAgent,
        resource: `/api/uploads/${filename}`,
        details: 'Attempted to download unregistered or missing attachment record.',
      });

      return NextResponse.json(
        { success: false, error: 'Attachment not found.' },
        { status: 404 }
      );
    }

    if (session.role === 'company') {
      // Company management has administrative audit access
    } else if (session.role === 'customer') {
      const ownsTicket = attachment.ticket && attachment.ticket.customerId === session.id;
      const isUnlinkedOwnUpload =
        !attachment.ticket &&
        attachment.uploadedByRole === 'customer' &&
        attachment.uploadedById === session.id;

      if (!ownsTicket && !isUnlinkedOwnUpload) {
        await recordSecurityAudit({
          event: 'FORBIDDEN_ACCESS_ATTEMPT',
          actor: session.name || session.id,
          role: session.role,
          ip,
          userAgent,
          resource: `/api/uploads/${filename}`,
          details: `Customer ${session.id} attempted to download attachment without ownership`,
        });

        return NextResponse.json(
          { success: false, error: 'Forbidden: You do not have permission to view this attachment.' },
          { status: 403 }
        );
      }
    } else if (session.role === 'engineer') {
      const isAssigned = attachment.ticket && attachment.ticket.engineerId === session.id;
      const isUnlinkedOwnUpload =
        !attachment.ticket &&
        attachment.uploadedByRole === 'engineer' &&
        attachment.uploadedById === session.id;

      if (!isAssigned && !isUnlinkedOwnUpload) {
        await recordSecurityAudit({
          event: 'FORBIDDEN_ACCESS_ATTEMPT',
          actor: session.name || session.id,
          role: session.role,
          ip,
          userAgent,
          resource: `/api/uploads/${filename}`,
          details: `Engineer ${session.id} attempted to download attachment from unassigned ticket`,
        });

        return NextResponse.json(
          { success: false, error: 'Forbidden: You are not assigned to this ticket.' },
          { status: 403 }
        );
      }
    } else {
      return NextResponse.json({ success: false, error: 'Forbidden.' }, { status: 403 });
    }

    const uploadsDir = path.resolve(process.cwd(), 'uploads');
    const filePath = path.resolve(uploadsDir, filename);

    // Ensure resolved path is strictly inside uploadsDir
    if (!filePath.startsWith(uploadsDir + path.sep)) {
      return NextResponse.json(
        { success: false, error: 'Access denied.' },
        { status: 403 }
      );
    }

    const stored = await prisma.attachment.findUnique({
      where: { id: attachment.id }, select: { content: true },
    });
    // Older installations kept the file on disk.
    if (!stored || (!stored.content && !fs.existsSync(filePath))) {
      return NextResponse.json(
        { success: false, error: 'Attachment not found.' },
        { status: 404 }
      );
    }

    const ext = filename.split('.').pop()?.toLowerCase() || 'bin';
    const contentType = MIME_MAP[ext] || 'application/octet-stream';
    const fileBuffer = stored.content ?? await fs.promises.readFile(filePath);

    return new NextResponse(new Uint8Array(fileBuffer), {
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${filename}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error: any) {
    return handleApiError(error, 'File Download GET');
  }
}
