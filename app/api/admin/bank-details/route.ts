import { NextRequest, NextResponse } from 'next/server';
import { getOne, query } from '@/lib/db';
import { requirePermission } from '@/lib/session';
import { requireTicket } from '@/lib/security/pin';
import { env } from '@/lib/env';
import { z } from 'zod';
import { fail, parseBody } from '@/lib/api';
import { recordAudit } from '@/lib/audit';
import { clientIp } from '@/lib/rate-limit';

const paystack = (path: string, init?: RequestInit) => fetch(`https://api.paystack.co${path}`, { ...init, headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json', ...(init?.headers || {}) }, cache: 'no-store' });

/** The bank account platform revenue is paid into. */
const AdminBankBody = z.object({
  bank_code: z.string().trim().min(1, 'A valid 10-digit account number and bank code are required').max(20),
  account_number: z
    .string()
    .trim()
    .regex(/^\d{10}$/, 'A valid 10-digit account number and bank code are required'),
  authorizationTicket: z.string().max(200).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePermission('settings.view'); if (!auth.ok) return auth.response;
    const row = await getOne('SELECT id, bank_code, account_number, account_name, paystack_recipient_id, is_active, created_at FROM admin_bank_details WHERE is_active = TRUE LIMIT 1');
    return NextResponse.json(row);
  } catch { return fail('INTERNAL_SERVER_ERROR', 'Internal server error', 500); }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePermission('settings.manage'); if (!auth.ok) return auth.response;
    const body = await req.json(); const bankCode = String(body.bank_code || ''); const accountNumber = String(body.account_number || '');
    if (!bankCode || !/^\d{10}$/.test(accountNumber)) return fail('A_VALID_10', 'A valid 10-digit account number and bank code are required', 400);
    const authorized = await requireTicket({ ticket: body.authorizationTicket, userId: auth.session.userId, businessId: null, action: 'bank_account', bind: { bank_code: bankCode, account_number: accountNumber } });
    if (!authorized) return NextResponse.json({ code: 'PIN_REQUIRED', error: 'PIN authorization required' }, { status: 403 });
    const resolved = await paystack(`/bank/resolve?account_number=${accountNumber}&bank_code=${encodeURIComponent(bankCode)}`);
    const resolvedBody = await resolved.json();
    if (!resolved.ok || !resolvedBody.status || !resolvedBody.data?.account_name) return fail('UNABLE_RESOLVE_BANK', 'Unable to resolve bank account', 400);
    await query('UPDATE admin_bank_details SET is_active = FALSE');
    const row = await getOne('INSERT INTO admin_bank_details (bank_code, account_number, account_name, paystack_recipient_id, is_active) VALUES ($1,$2,$3,NULL,TRUE) RETURNING id, bank_code, account_number, account_name, paystack_recipient_id, is_active', [bankCode, accountNumber, resolvedBody.data.account_name]);
    // The audit row keeps the last four digits only; lib/audit redacts the rest.
    await recordAudit({
      actorUserId: auth.session.userId,
      actorRole: auth.session.activeRole,
      action: 'bank_details.changed',
      targetType: 'admin_bank_details',
      targetId: row?.id ?? null,
      metadata: { bank_code: bankCode, account_number: accountNumber, account_name: resolvedBody.data.account_name },
      ip: clientIp(req),
      userAgent: req.headers.get('user-agent'),
    });
    return NextResponse.json(row);
  } catch { return fail('INTERNAL_SERVER_ERROR', 'Internal server error', 500); }
}
