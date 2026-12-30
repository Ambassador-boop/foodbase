import { NextRequest, NextResponse } from 'next/server';
import { tokenFromCookies, verifyJWT } from '@/lib/auth';
import { getPinStatus } from '@/lib/security/pin';
import { fail } from '@/lib/api';
export async function GET(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace('Bearer ', '') || tokenFromCookies(req);
  const p = token ? await verifyJWT(token) : null; const uid = p && ((p as any).userId || (p as any).id);
  if (!uid) return fail('UNAUTHORIZED', 'Unauthorized', 401);
  return NextResponse.json(await getPinStatus(uid));
}
