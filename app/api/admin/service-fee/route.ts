import { sql } from '@vercel/postgres';
import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/session';
import { recordAudit } from '@/lib/audit';
import { clientIp } from '@/lib/rate-limit';
import { z } from 'zod';
import { handleUnexpected } from '@/lib/api/handler';
import { fail, parseBody } from '@/lib/api';

/**
 * The service-fee ladder. Each rung is a basket size and the fee charged at it.
 * Numbers only: this table is read on every order, so a stray string would
 * break pricing rather than fail loudly.
 */
const ServiceFeeBody = z.object({
  tiers: z
    .array(
      z.object({
        tier_value: z.number({ invalid_type_error: 'Missing tier_value or service_fee' }).finite(),
        service_fee: z.number({ invalid_type_error: 'Missing tier_value or service_fee' }).finite(),
      }),
    )
    .min(1, 'Invalid tiers format'),
});

export async function GET(req: NextRequest) {
  try {
    const result = await sql`
      SELECT id, tier_value, service_fee 
      FROM service_fee_config 
      ORDER BY tier_value ASC
    `;
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error('Failed to fetch service fee config:', error);
    return fail('INTERNAL_SERVER_ERROR', 'Internal server error', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePermission('settings.manage')
    if (!auth.ok) return auth.response

    const parsed = await parseBody(req, ServiceFeeBody, 'Check the fee tiers.');
    if (!parsed.ok) return parsed.response;
    const { tiers } = parsed.data;

    // Delete existing config
    await sql`DELETE FROM service_fee_config`;

    // Insert new tiers
    for (const tier of tiers) {
      await sql`
        INSERT INTO service_fee_config (tier_value, service_fee)
        VALUES (${tier.tier_value}, ${tier.service_fee})
      `;
    }

    await recordAudit({
      actorUserId: auth.session.userId,
      actorRole: auth.session.activeRole,
      action: 'service_fee.changed',
      targetType: 'service_fee_config',
      targetId: null,
      metadata: { tiers },
      ip: clientIp(req),
      userAgent: req.headers.get('user-agent'),
    });

    return NextResponse.json({ success: true, message: 'Service fee configuration updated' });
  } catch (error) {
    return handleUnexpected(error, { where: 'POST /api/admin/service-fee', request: req });
  }
}
