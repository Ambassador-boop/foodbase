import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/session';
import { sql } from '@/lib/db';
import { fail } from '@/lib/api';

export async function GET(request: NextRequest) {
  try {
    const auth = await requirePermission('businesses.view')
    if (!auth.ok) return auth.response

    const businesses = await sql.query(
      'SELECT id, name, slug, email, phone, logo_url, created_at, is_active FROM businesses ORDER BY created_at DESC'
    );

    return NextResponse.json({ businesses: businesses || [] });
  } catch (error) {
    console.error('Error fetching businesses:', error);
    return fail('INTERNAL_SERVER_ERROR', 'Internal Server Error', 500);
  }
}
