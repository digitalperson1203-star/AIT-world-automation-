import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth-session';
import { verifyRequestOrigin } from '@/lib/auth-guard';
import { ticketIdentifierSchema } from '@/lib/validations';
import { prisma } from '@/lib/prisma';
import crypto from 'crypto';
import { handleApiError, HttpError } from '@/lib/api-error';

// Max file size: 5MB (plus 64KB allowance for multipart/form-data boundaries)
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_MULTIPART_CONTENT_LENGTH = MAX_FILE_SIZE + 64 * 1024;

// MIME Allowlist with Magic Byte signatures
const ALLOWED_MIMES: Record<string, { ext: string; checkMagic: (buf: Buffer) => boolean }> = {
  'image/jpeg': {
    ext: 'jpg',
    checkMagic: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  'image/png': {
    ext: 'png',
    checkMagic: (buf) => buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47,
  },
  'image/webp': {
    ext: 'webp',
    checkMagic: (buf) =>
      buf.length >= 12 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP',
  },
  'application/pdf': {
    ext: 'pdf',
    checkMagic: (buf) => buf.length >= 4 && buf.toString('ascii', 0, 4) === '%PDF',
  },
};

export async function POST(request: Request) {
  try {
    verifyRequestOrigin(request);

    // 1. Authorization check: must have active session
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json(
        { success: false, error: 'Authentication required', message: 'Authentication required' },
        { status: 401 }
      );
    }

    // 2. Enforce Content-Length limit before buffering multipart formData
    const contentLengthHeader = request.headers.get('content-length');
    if (contentLengthHeader) {
      const contentLength = parseInt(contentLengthHeader, 10);
      if (!Number.isNaN(contentLength) && contentLength > MAX_MULTIPART_CONTENT_LENGTH) {
        return NextResponse.json(
          {
            success: false,
            error: 'Upload payload exceeds 5MB limit.',
            message: 'File size exceeds 5MB limit.',
          },
          { status: 413 }
        );
      }
    }

    if (!request.body) throw new HttpError(400, 'Missing upload.');
    const reader = request.body.getReader();
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_MULTIPART_CONTENT_LENGTH) {
        await reader.cancel().catch(() => {});
        throw new HttpError(413, 'Upload exceeds the size limit.');
      }
      chunks.push(value);
    }
    let formData: FormData;
    try {
      formData = await new Response(Buffer.concat(chunks), {
        headers: { 'content-type': request.headers.get('content-type') || '' },
      }).formData();
    } catch {
      throw new HttpError(400, 'Invalid multipart upload.');
    }
    const file = formData.get('file');
    const ticketField = formData.get('ticketId');
    if (ticketField !== null && typeof ticketField !== 'string') throw new HttpError(400, 'Invalid ticket ID.');
    const rawTicketId = ticketField?.trim() || null;

    if (!file || typeof file === 'string') {
      return NextResponse.json(
        { success: false, error: 'No file provided', message: 'No file provided' },
        { status: 400 }
      );
    }

    // If ticketId is supplied, validate format and verify ticket ownership/authorization
    let resolvedTicketId: string | null = null;
    if (rawTicketId) {
      const idParse = ticketIdentifierSchema.safeParse(rawTicketId);
      if (!idParse.success) {
        return NextResponse.json({ success: false, error: 'Invalid ticket identifier.' }, { status: 400 });
      }

      const ticket = await prisma.ticket.findFirst({
        where: { OR: [{ id: idParse.data }, { ticketNumber: idParse.data }] },
      });

      if (!ticket) {
        return NextResponse.json({ success: false, error: 'Ticket not found.' }, { status: 404 });
      }

      if (session.role === 'customer' && ticket.customerId !== session.id) {
        return NextResponse.json({ success: false, error: 'Forbidden.' }, { status: 403 });
      }

      if (session.role === 'engineer' && ticket.engineerId !== session.id) {
        return NextResponse.json({ success: false, error: 'Forbidden: You are not assigned to this ticket.' }, { status: 403 });
      }

      resolvedTicketId = ticket.id;
    }

    // 3. Max file size validation
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          error: `File size exceeds 5MB limit (${(file.size / (1024 * 1024)).toFixed(2)}MB uploaded).`,
          message: `File size exceeds 5MB limit.`,
        },
        { status: 413 }
      );
    }

    // 4. MIME allowlist check
    const mimeConfig = Object.hasOwn(ALLOWED_MIMES, file.type.toLowerCase())
      ? ALLOWED_MIMES[file.type.toLowerCase()] : undefined;
    if (!mimeConfig) {
      return NextResponse.json(
        {
          success: false,
          error: `Unsupported file type '${file.type}'. Allowed types: JPEG, PNG, WebP, PDF.`,
          message: 'Unsupported file type.',
        },
        { status: 415 }
      );
    }

    // 5. Magic Byte content verification (prevent file spoofing)
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (buffer.byteLength > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          error: 'File size exceeds 5MB limit.',
          message: 'File size exceeds 5MB limit.',
        },
        { status: 413 }
      );
    }

    if (!mimeConfig.checkMagic(buffer)) {
      return NextResponse.json(
        {
          success: false,
          error: 'File content signature does not match declared MIME type.',
          message: 'Invalid file signature.',
        },
        { status: 400 }
      );
    }

    // 6. Cryptographically random filename (never trust user input filename)
    const randomHex = crypto.randomBytes(16).toString('hex');
    const safeFilename = `${randomHex}.${mimeConfig.ext}`;

    // Persist the file and its ownership together on ephemeral hosts.
    await prisma.$transaction(async tx => {
      const owner = { uploadedById: session.id, uploadedByRole: session.role };
      const bucket = 'uploads:' + session.role + ':' + session.id;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${bucket}))`;
      const usage = await tx.attachment.aggregate({ where: owner, _sum: { size: true }, _count: true });
      const limit = Number(process.env.UPLOAD_QUOTA_MB || 500);
      if (!Number.isSafeInteger(limit) || limit <= 0) throw new HttpError(503, 'Upload quota configuration invalid.');
      if ((usage._sum.size ?? 0) + buffer.byteLength > limit * 1024 * 1024 || usage._count >= 5000) {
        throw new HttpError(413, 'Account storage quota reached. Contact the administrator.');
      }
      await tx.attachment.create({
        data: {
          filename: safeFilename,
          content: buffer,
          originalName: file.name || safeFilename,
          mimeType: file.type,
          size: buffer.byteLength,
          ticketId: resolvedTicketId,
          uploadedById: session.id,
          uploadedByRole: session.role,
        },
      });
    });

    const downloadUrl = `/api/uploads/${safeFilename}`;

    return NextResponse.json({
      success: true,
      filename: safeFilename,
      url: downloadUrl,
      size: buffer.byteLength,
      mimeType: file.type,
      ticketId: resolvedTicketId,
    });
  } catch (error: any) {
    return handleApiError(error, 'Uploads POST');
  }
}
