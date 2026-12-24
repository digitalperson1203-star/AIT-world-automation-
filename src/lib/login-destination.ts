type Role = 'customer' | 'company' | 'engineer';

export function loginDestination(role: Role, search: string) {
  const home = '/' + role;
  const path = new URLSearchParams(search).get('redirect');
  if (!path || !path.startsWith('/') || path.startsWith('//') || /[\\\s]/.test(path)) return home;
  const raw = path.split(/[?#]/, 1)[0];
  if (raw.includes('%') || raw.split('/').some(part => part === '.' || part === '..')) return home;
  const url = new URL(path, 'https://portal.invalid');
  if (url.origin !== 'https://portal.invalid') return home;
  const route = url.pathname.replace(/\/$/, '');
  const common = /^\/service-closure-report\/[a-z0-9_-]+$/i.test(route);
  const allowed = route === home || new RegExp('^/' + role + '/tickets/[a-zA-Z0-9_-]+$').test(route)
    || (role === 'company' && /^\/company\/(tickets|engineers|email-templates|customers(\/[a-zA-Z0-9_-]+)?)$/.test(route));
  return common || allowed ? url.pathname + url.search + url.hash : home;
}
