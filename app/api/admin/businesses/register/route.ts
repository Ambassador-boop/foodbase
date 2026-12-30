import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/session';
import { sql } from '@/lib/db';
import { nanoid } from 'nanoid';
import { isReservedSlug, RESERVED_SLUG_MESSAGE } from '@/lib/reserved-slugs';

export async function POST(request: NextRequest) {
  try {
    const auth = await requirePermission('businesses.manage')
    if (!auth.ok) return auth.response

    const {
      owner_id,
      name,
      slug,
      email,
      phone,
      description,
      logo_url,
      address,
      city,
      state,
      country,
      postal_code,
    } = await request.json();

    if (!owner_id || !name || !email) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // A storefront slug shares the namespace with every page the product serves.
    if (slug && isReservedSlug(slug)) {
      return NextResponse.json({ error: RESERVED_SLUG_MESSAGE }, { status: 409 });
    }

    const businessId = `bus_${nanoid(14)}`;

    await sql.query(
      `INSERT INTO businesses 
        (id, owner_id, name, slug, email, phone, description, logo_url, address, city, state, country, postal_code, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW(), NOW())`,
      [
        businessId,
        owner_id,
        name,
        slug,
        email,
        phone || null,
        description || null,
        logo_url || null,
        address || null,
        city || null,
        state || null,
        country || null,
        postal_code || null,
        true,
      ]
    );

    const business = await sql.query(
      'SELECT * FROM businesses WHERE id = $1',
      [businessId]
    );

    return NextResponse.json({ business: business[0] }, { status: 201 });
  } catch (error) {
    console.error('Error registering business:', error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}
