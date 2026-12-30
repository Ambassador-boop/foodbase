import { NextRequest, NextResponse } from 'next/server';
import { db, getOne } from '@/lib/db';
import { requirePermission } from '@/lib/session';
import { recordAudit } from '@/lib/audit';
import { clientIp } from '@/lib/rate-limit';
import { normalizeAmount, requireTicket } from '@/lib/security/pin';
import { getFundingTarget, SMS_MIN_FUNDING, SMS_PENDING_WINDOW_MINUTES } from '@/lib/kudisms-funding';
import { createAdminRecipient, initiateAdminTransfer, newAdminTransferIds, ProviderRejected, reconcileAdminTransfers, reverseAdminTransfer, syncAdminTransfer, verifyAdminTransfer } from '@/lib/admin-transfers';
import { env } from '@/lib/env';
import { z } from 'zod';
import { parseBody, fail } from '@/lib/api';
import { handleUnexpected } from '@/lib/api/handler';

/** Funding the SMS wallet: a naira amount at or above the provider minimum. */
const SmsFundingBody = z.object({
  amount: z
    .number({ invalid_type_error: 'Enter the amount to send' })
    .finite('Enter the amount to send')
    .min(SMS_MIN_FUNDING, `Minimum SMS funding is ₦${SMS_MIN_FUNDING.toLocaleString()}`)
    .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) <= 1e-6, {
      message: 'Amount can have at most 2 decimal places',
    }),
  authorizationTicket: z.string().max(200).optional(),
});

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await requirePermission('sms.fund'); if (!auth.ok) return auth.response;
  let transferId = '';
  try {
    const parsed = await parseBody(req, SmsFundingBody, 'Check the amount you entered.');
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const amount = body.amount;

    // Settle anything already in flight before deciding whether a new transfer
    // may start, so a completed funding never blocks the next one.
    await reconcileAdminTransfers('sms_funding');
    const inFlight = await getOne(
      `SELECT id, amount, status, created_at
         FROM admin_transfers
        WHERE kind = $1 AND status IN ('pending', 'otp')
          AND created_at > NOW() - ($2 || ' minutes')::interval
        ORDER BY created_at DESC
        LIMIT 1`,
      ['sms_funding', String(SMS_PENDING_WINDOW_MINUTES)],
    );
    if (inFlight) {
      return fail('FUNDING_PENDING', 'A funding transfer is already being processed', 409, undefined, {
        inFlight: {
          id: inFlight.id,
          amount: Number(inFlight.amount ?? 0),
          status: String(inFlight.status ?? 'pending').toLowerCase(),
          createdAt: inFlight.created_at,
        },
      });
    }

    const target = await getFundingTarget(); if (!target.configured) return NextResponse.json({ error: target.error || 'SMS funding is not configured' }, { status: 400 });
    const bind = { amount: normalizeAmount(amount) };
    if (!(await requireTicket({ ticket: body.authorizationTicket, userId: auth.session.userId, businessId: null, action: 'sms_funding', bind }))) return fail('PIN_REQUIRED', 'PIN authorization required', 403);
    const ids = newAdminTransferIds('smsf'); transferId = ids.id;
    const reservedRaw: any = await db.query('SELECT fb_admin_reserve_transfer($1,$2,$3,$4,$5,$6,$7,$8,$9) AS result', ['sms_funding', amount, ids.id, ids.reference, target.bankCode, env.KUDISMS_FUNDING_ACCOUNT_NUMBER, target.accountName, auth.session.userId, SMS_MIN_FUNDING]);
    const rawResult = (Array.isArray(reservedRaw) ? reservedRaw[0]?.result : reservedRaw?.rows?.[0]?.result); const reserved = typeof rawResult === 'string' ? JSON.parse(rawResult) : rawResult || {};
    if (reserved.status === 'below_minimum') return fail('BELOW_MINIMUM', `Minimum SMS funding is ₦${SMS_MIN_FUNDING.toLocaleString()}`, 400);
    if (reserved.status === 'insufficient_balance') return fail('INSUFFICIENT_BALANCE', 'Your available platform revenue is not enough', 400);
    if (reserved.status !== 'reserved') return fail('RESERVE_FAILED', 'SMS funding could not be reserved', 400);
    try {
      const recipient = await createAdminRecipient(env.KUDISMS_FUNDING_ACCOUNT_NUMBER!, target.bankCode!, target.accountName!);
      const transfer = await initiateAdminTransfer(recipient.recipient_code, amount, ids.reference, 'KudiSMS wallet funding');
      await syncAdminTransfer(ids.id, transfer);
      await recordAudit({
        actorUserId: auth.session.userId,
        actorRole: auth.session.activeRole,
        action: 'sms.funded',
        targetType: 'admin_transfer',
        targetId: ids.id,
        metadata: { amount },
        ip: clientIp(req),
        userAgent: req.headers.get('user-agent'),
      });
      return NextResponse.json({ success: true, transferId: ids.id, status: String(transfer.status || 'pending').toLowerCase() }, { status: 201 });
    } catch (error) {
      if (error instanceof ProviderRejected) { await reverseAdminTransfer(ids.id, error.message); return fail('PROVIDER_REJECTED', error.message, 502); }
      try { const verified = await verifyAdminTransfer(ids.reference); if (verified.notFound) { await reverseAdminTransfer(ids.id, 'Transfer not found at provider'); return fail('TRANSFER_NOT_FOUND', 'Transfer not found at provider', 502); } await syncAdminTransfer(ids.id, verified.data); return NextResponse.json({ success: true, transferId: ids.id, status: String(verified.data?.status || 'pending').toLowerCase() }, { status: 202 }); }
      catch { return NextResponse.json({ success: true, transferId: ids.id, status: 'pending' }, { status: 202 }); }
    }
  } catch (error) { return handleUnexpected(error, { where: 'POST /api/admin/sms/fund', request: req }); }
}
