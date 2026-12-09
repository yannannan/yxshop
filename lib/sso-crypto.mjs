import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
export const randomToken = () => randomBytes(32).toString('base64url');
export const digest = value => createHash('sha256').update(value).digest('hex');
export const challenge = value => createHash('sha256').update(value).digest('base64url');
export function equal(a, b) { const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y); }
export function checkedOrigin(raw, production = process.env.NODE_ENV === 'production') {
  const url=new URL(raw);
  if(url.username||url.password||url.search||url.hash||url.pathname!=='/'||!['http:','https:'].includes(url.protocol)||(production&&url.protocol!=='https:'))throw Error('SSO origin must be an HTTPS origin');
  return url.origin;
}
