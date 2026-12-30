import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { tokenFromCookies, verifyJWT } from '@/lib/auth';
import { maskEmail } from '@/lib/mask';
import { refundAmountNaira } from '@/lib/refund-amount';
import { env } from '@/lib/env';
import { z } from 'zod';
import { parseParams, fail } from '@/lib/api';
import { handleUnexpected } from '@/lib/api/handler';

const PAYSTACK_API_KEY = env.PAYSTACK_SECRET_KEY;
const PAYSTACK_BASE = 'https://api.paystack.co';

/** A refund id from the URL. Checked before it reaches a query. */
const RefundIdParam = z.object({
  refundId: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9_-]+$/, 'That refund reference is not valid.'),
});

async function syncRefundFromPaystack(paystackRefundId: string, refundId: string) {
  if (!PAYSTACK_API_KEY || !paystackRefundId) return null;
  try {
    const res = await fetch(
      `${PAYSTACK_BASE}/refund/${encodeURIComponent(paystackRefundId)}`,
      { headers: { Authorization: `Bearer ${PAYSTACK_API_KEY}` } },
    );
    const json = await res.json();
    if (!res.ok || !json.status) return null;
    const data = json.data;
    await db.query(
      `UPDATE refunds
          SET status = $1::text,
              channel = COALESCE($2, channel),
              deducted_amount = COALESCE($3, deducted_amount),
              fully_deducted = COALESCE($4, fully_deducted),
              expected_at = COALESCE($5, expected_at),
              processed_at = CASE
                WHEN $1::text IN ('processed','failed') AND processed_at IS NULL
                THEN NOW() ELSE processed_at END,
              updated_at = NOW()
        WHERE id = $6`,
      [
        data.status,
        data.channel || null,
        data.deducted_amount != null ? Number(data.deducted_amount) / 100 : null,
        data.fully_deducted ?? null,
        data.expected_at || null,
        refundId,
      ],
    );
    return data;
  } catch (err) {
    console.error('[v0] sync refund error:', err);
    return null;
  }
}

/**
 * Reverse a refund the provider rejected, crediting the business exactly once.
 *
 * There is one reversal implementation: the database function
 * fb_reverse_failed_refund. It locks the refund row, refuses any refund that is
 * not failed/rejected, refuses one whose `balance_reversed` flag is already set,
 * and credits whichever bucket the transaction sits in *now* (so a refund that
 * failed after settlement is credited to available, where it can be used).
 *
 * That makes this safe from the webhook, from this GET, from both at the same
 * time, or twice in a row: the row lock serialises callers and the flag makes
 * every call after the first a no-op.
 *
 * This function used to carry a second TypeScript implementation that moved the
 * balance and wrote a finance_records row itself. It never set
 * refunds.balance_reversed, so a webhook arriving afterwards credited the same
 * money a second time, and it used refunds.balance_affected instead of the
 * transaction's current bucket, so a refund that failed after settlement could
 * land back in a pending balance with no transaction left to settle it. Both
 * have been removed; the SQL function is the only path.
 *
 * Returns null when the database call cannot be made, and the function's own
 * result otherwise: { status: 'reversed' | 'already_reversed' | 'not_failed' |
 * 'not_found' | 'nothing_to_reverse' }.
 */
async function ensureFailedRefundReversed(refundId: string) {
  try {
    const raw: any = await db.query(
      'SELECT fb_reverse_failed_refund($1) AS result',
      [refundId],
    );
    const row = (Array.isArray(raw) ? raw : raw?.rows ?? [])[0];
    const result = typeof row?.result === 'string' ? JSON.parse(row.result) : row?.result ?? null;
    if (result?.status === 'reversed') {
      console.log(
        `[v0] Refund reversed: ${refundId} credited ${result.amount} back to ${result.bucket}`,
      );
    }
    return result;
  } catch (error) {
    // Never fail the page because a reversal could not be recorded: the webhook
    // retries the same call, and fb_reverse_failed_refund is idempotent.
    console.error('[v0] Refund reversal failed:', error);
    return null;
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ refundId: string }> },
) {
  try {
    const token =
      request.headers.get('authorization')?.replace('Bearer ', '') ||
      tokenFromCookies(request);
    if (!token) {
      return fail('UNAUTHORIZED', 'Unauthorized', 401);
    }
    const payload = await verifyJWT(token);
    if (!payload) {
      return fail('UNAUTHORIZED', 'Invalid token', 401);
    }
    const userId = (payload as any).userId || (payload as any).id;

    const parsedParams = parseParams(await params, RefundIdParam);
    if (!parsedParams.ok) return parsedParams.response;
    const { refundId } = parsedParams.data;

    const result: any = await db.query(
      `SELECT
         r.id, r.order_id, r.transaction_id, r.business_id,
         r.original_amount, r.refund_amount, r.amount AS legacy_amount,
         r.status, r.reason, r.notes,
         r.customer_note, r.merchant_note,
         r.paystack_refund_id, r.failure_reason,
         r.channel, r.deducted_amount, r.fully_deducted,
         r.balance_affected,
         r.expected_at, r.requested_at, r.processed_at,
         r.created_at, r.updated_at,
         o.customer_name, o.customer_email, o.payment_reference,
         o.total_amount AS order_total
       FROM refunds r
       JOIN orders o ON r.order_id = o.id
       JOIN businesses b ON o.business_id = b.id
       WHERE r.id = $1 AND b.owner_id = $2`,
      [refundId, userId],
    );
    const list = Array.isArray(result) ? result : result?.rows ?? [];
    if (list.length === 0) {
      return fail('REFUND_NOT_FOUND', 'Refund not found', 404);
    }
    let row = list[0];

    // Sync from Paystack if not yet conclusive
    if (
      row.paystack_refund_id &&
      ['pending', 'processing', 'needs-attention'].includes(
        String(row.status).toLowerCase(),
      )
    ) {
      const fresh = await syncRefundFromPaystack(row.paystack_refund_id, refundId);
      if (fresh) {
        row = {
          ...row,
          status: fresh.status,
          channel: fresh.channel || row.channel,
          deducted_amount:
            fresh.deducted_amount != null
              ? Number(fresh.deducted_amount) / 100
              : row.deducted_amount,
          expected_at: fresh.expected_at || row.expected_at,
        };
      }
    }

    // If sync flipped this into a terminal failure, restore funds.
    await ensureFailedRefundReversed(refundId);

    return NextResponse.json({
      id: row.id,

      reference: row.payment_reference || null,
      amount: refundAmountNaira({ refund_amount: row.refund_amount, amount: row.legacy_amount }),
      original_amount: Number(row.original_amount ?? row.order_total ?? 0),
      currency: 'NGN',

      status: row.status,
      reason: row.reason,
      notes: row.notes,
      customer_note: row.customer_note,
      merchant_note: row.merchant_note,
      balance_affected: row.balance_affected,

      failure_reason: row.failure_reason,

      expected_at: row.expected_at,
      requested_at: row.requested_at,
      processed_at: row.processed_at,

      created_at: row.created_at,
      updated_at: row.updated_at,

      customer_name: row.customer_name,
      customer_email_masked: maskEmail(row.customer_email),

      order: {
        id: row.order_id,
        customer_name: row.customer_name,
        customer_email_masked: maskEmail(row.customer_email),
        customer_phone: null,
        total_amount: Number(row.order_total ?? 0),
        payment_reference: row.payment_reference,
        created_at: row.created_at,
      },

      business: {
        id: row.business_id,
        name: '',
        slug: null,
        logo_url: null,
      },
    });
  } catch (err) {
    return handleUnexpected(err, { where: 'GET /api/refunds/[refundId]', request });
  }
}
