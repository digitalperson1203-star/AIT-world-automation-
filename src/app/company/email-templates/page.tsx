import { notFound } from 'next/navigation';
import { requirePageSession } from '@/lib/auth-guard';
import { prisma } from '@/lib/prisma';
import { defaults, kinds } from '@/lib/email-templates';
import { getEmailConfig } from '@/lib/email-config';
import Editor from './Editor';

export default async function EmailTemplates() {
  const session = await requirePageSession('company');
  if (session.id !== 'admin') notFound();
  const [templates, branches, presets] = await Promise.all([
    prisma.emailTemplate.findMany(),
    prisma.franchisee.findMany({ select: { code: true, city: true, name: true, email: true },
      orderBy: [{ name: 'asc' }, { code: 'asc' }] }),
    prisma.emailPreset.findMany({ orderBy: { name: 'asc' } }),
  ]);
  const config = getEmailConfig();
  return <div className="mx-auto max-w-5xl space-y-5">
    <h1 className="text-2xl font-bold">Email Templates</h1>
    {(!config.apiKey || !config.fromAddress || config.testOnly) &&
      <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm">
        {!config.apiKey || !config.fromAddress || !config.testRecipient
          ? 'Email delivery is not configured. You can still edit and preview templates.'
          : 'Test mode is active. Only the approved test address can receive email.'}
      </p>}
    <Editor branches={branches} library={presets.flatMap(p => {
      const kind = kinds.find(k => k === p.kind);
      return kind ? [{ kind, subject: p.subject, body: p.body, version: p.updatedAt.toISOString(),
        preset: { id: p.id, name: p.name } }] : [];
    })} initial={kinds.map(kind => {
      const saved = templates.find(t => t.kind === kind);
      return { kind, subject: saved?.subject ?? defaults[kind].subject, body: saved?.body ?? defaults[kind].body,
        version: saved?.updatedAt.toISOString() ?? null };
    })} />
  </div>;
}
