import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/session';
import { getKudiBalance } from '@/lib/pin-utils';

/**
 * GET /api/kudi-sms/balance
 *
 * The SMS credit balance. Reading it is `sms.view`: the same permission that
 * decides whether the SMS screen is in the navigation, so the two cannot
 * disagree.
 */
export async function GET(_req: NextRequest) {
  const auth = await requirePermission('sms.view');
  if (!auth.ok) return auth.response;
  try {
    const balance = await getKudiBalance();

    if (!balance) {
      return NextResponse.json(
        {
          balance: null,
          lastUpdated: null,
          message: 'No balance data available yet',
        },
        { status: 200 }
      );
    }

    return NextResponse.json({
      balance: balance.balance,
      lastUpdated: balance.last_updated,
      formattedBalance: `₦${Number(balance.balance).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`,
    });
  } catch (error) {
    console.error('[v0] Failed to fetch KudiSMS balance:', error);
    return NextResponse.json(
      { error: 'Failed to fetch balance' },
      { status: 500 }
    );
  }
}
