import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requirePermission } from '@/lib/session';
import { recordAudit } from '@/lib/audit';
import { clientIp } from '@/lib/rate-limit';
import { normalizeAmount, requireTicket } from '@/lib/security/pin';
import { createAdminRecipient, initiateAdminTransfer, newAdminTransferIds, ProviderRejected, ProviderUnreachable, reconcileAdminTransfers, reverseAdminTransfer, rowsOf, syncAdminTransfer, verifyAdminTransfer } from '@/lib/admin-transfers';
import { env } from '@/lib/env';
import { z } from 'zod';
import { parseBody } from '@/lib/api';
import { handleUnexpected } from '@/lib/api/handler';

/** An admin payout: naira amount, two decimals at most, from ₦100. */
const AdminWithdrawalBody = z.object({
  amount: z
    .number({ invalid_type_error: 'Minimum withdrawal is ₦100' })
    .finite('Minimum withdrawal is ₦100')
    .min(100, 'Minimum withdrawal is ₦100')
    .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) <= 1e-6, {
      message: 'Amount can have at most 2 decimal places',
    }),
  authorizationTicket: z.string().max(200).optional(),
});
import { fail } from '@/lib/api';

export async function GET(req: NextRequest) {
  const auth = await requirePermission('withdrawals.view'); if (!auth.ok) return auth.response;
  try {
    await reconcileAdminTransfers('admin_withdrawal');
    const legacy: any = await db.query('SELECT id,amount,bank_code,account_number,account_name,paystack_transfer_id,status,created_at,updated_at FROM admin_withdrawals ORDER BY created_at DESC');
    const transfers: any = await db.query("SELECT id,amount,bank_code,account_number,account_name,paystack_transfer_code AS paystack_transfer_id,status,created_at,updated_at FROM admin_transfers WHERE kind='admin_withdrawal' ORDER BY created_at DESC");
    return NextResponse.json([...rowsOf(legacy).map((r) => ({ ...r, source: 'legacy' })), ...rowsOf(transfers).map((r) => ({ ...r, source: 'transfer' }))]);
  } catch { return fail('INTERNAL_SERVER_ERROR', 'Internal server error', 500); }
}

export async function POST(req: NextRequest) {
  const auth = await requirePermission('withdrawals.manage'); if (!auth.ok) return auth.response;
  let transferId = ''; let body: any;
  try {
    body = await req.json(); const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount < 100) return fail('MINIMUM_WITHDRAWAL_100', 'Minimum withdrawal is ₦100', 400);
    if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) return fail('AMOUNT_CAN_AT', 'Amount can have at most 2 decimal places', 400);
    const bankRaw: any = await db.query('SELECT bank_code,account_number,account_name FROM admin_bank_details WHERE is_active=true LIMIT 1'); const bank = rowsOf(bankRaw)[0];
    if (!bank) return fail('BANK_ACCOUNT_SET', 'Bank Account Not Set Up', 400);
    const bind = { amount: normalizeAmount(amount), account: `${bank.bank_code}:${bank.account_number}` };
    if (!(await requireTicket({ ticket: body.authorizationTicket, userId: auth.session.userId, businessId: null, action: 'admin_withdrawal', bind }))) return fail('PIN_REQUIRED', 'PIN authorization required', 403);
    const ids = newAdminTransferIds('adm'); transferId = ids.id;
    const reservedRaw: any = await db.query('SELECT fb_admin_reserve_transfer($1,$2,$3,$4,$5,$6,$7,$8,$9) AS result', ['admin_withdrawal', amount, ids.id, ids.reference, bank.bank_code, bank.account_number, bank.account_name, auth.session.userId, 100]);
    const reserved = typeof rowsOf(reservedRaw)[0]?.result === 'string' ? JSON.parse(rowsOf(reservedRaw)[0].result) : rowsOf(reservedRaw)[0]?.result || {};
    if (reserved.status === 'below_minimum') return fail('MINIMUM_WITHDRAWAL_100', 'Minimum withdrawal is ₦100', 400);
    if (reserved.status === 'insufficient_balance') return fail('INSUFFICIENT_AVAILABLE_BALANCE', 'Insufficient available balance', 400);
    if (reserved.status !== 'reserved') return fail('WITHDRAWAL_RESERVED', 'Withdrawal could not be reserved', 400);
    // Money leaving the platform: recorded before the provider is called, so the
    // attempt exists even if the transfer never confirms.
    await recordAudit({
      actorUserId: auth.session.userId,
      actorRole: auth.session.activeRole,
      action: 'withdrawal.approved',
      targetType: 'admin_transfer',
      targetId: ids.id,
      metadata: { amount, bank_code: bank.bank_code, account_number: bank.account_number },
      ip: clientIp(req),
      userAgent: req.headers.get('user-agent'),
    });
    try {
      if (!env.PAYSTACK_SECRET_KEY) throw new ProviderUnreachable('Paystack is not configured');
      const recipient = await createAdminRecipient(bank.account_number, bank.bank_code, bank.account_name);
      const transfer = await initiateAdminTransfer(recipient.recipient_code, amount, ids.reference, 'Platform revenue withdrawal');
      await syncAdminTransfer(ids.id, transfer);
      return NextResponse.json({ success: true, transferId: ids.id, status: String(transfer.status || 'pending').toLowerCase() }, { status: 201 });
    } catch (error) {
      if (error instanceof ProviderRejected) { await reverseAdminTransfer(ids.id, error.message); return fail('PROVIDER_REJECTED', error.message, 502); }
      try { const verified = await verifyAdminTransfer(ids.reference); if (verified.notFound) { await reverseAdminTransfer(ids.id, 'Transfer not found at provider'); return fail('TRANSFER_NOT_FOUND', 'Transfer not found at provider', 502); } await syncAdminTransfer(ids.id, verified.data); return NextResponse.json({ success: true, transferId: ids.id, status: String(verified.data?.status || 'pending').toLowerCase() }, { status: 202 }); }
      catch { return NextResponse.json({ success: true, transferId: ids.id, status: 'pending' }, { status: 202 }); }
    }
  } catch { if (transferId) { /* reserved row remains pending when request state is uncertain */ } return fail('INTERNAL_SERVER_ERROR', 'Internal server error', 500); }
}
