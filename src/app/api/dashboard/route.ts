import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const hasUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const hasServiceKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

  if (!hasUrl || !hasServiceKey) {
    const missing = [
      !hasUrl ? "NEXT_PUBLIC_SUPABASE_URL" : null,
      !hasServiceKey ? "SUPABASE_SERVICE_ROLE_KEY" : null,
    ].filter(Boolean);

    return NextResponse.json(
      {
        configured: false,
        tenants: [],
        services: [],
        bookings: [],
        message: `Variabel environment berikut belum terbaca di server: ${missing.join(", ")}. Pastikan nama variabelnya sama persis di Vercel Settings -> Environment Variables (Production), lalu Redeploy tanpa Build Cache.`,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const supabase = getSupabaseAdmin();

    const [tenantsRes, servicesRes, bookingsRes] = await Promise.all([
      supabase
        .from("tenants")
        .select(
          "id, business_name, wa_phone_number_id, google_calendar_id, system_prompt, created_at"
        )
        .order("created_at", { ascending: true }),
      supabase.from("services").select("*").order("name", { ascending: true }),
      supabase
        .from("bookings")
        .select("*, services(name, price_idr, duration_minutes)")
        .order("start_time", { ascending: true })
        .limit(50),
    ]);

    const queryError =
      tenantsRes.error ?? servicesRes.error ?? bookingsRes.error;
    if (queryError) {
      return NextResponse.json(
        {
          configured: true,
          tenants: [],
          services: [],
          bookings: [],
          error: `Database error: ${queryError.message}. Pastikan supabase/schema.sql sudah dijalankan di SQL Editor Supabase.`,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      configured: true,
      tenants: tenantsRes.data ?? [],
      services: servicesRes.data ?? [],
      bookings: bookingsRes.data ?? [],
    });
  } catch (error) {
    return NextResponse.json(
      {
        configured: true,
        tenants: [],
        services: [],
        bookings: [],
        error:
          error instanceof Error
            ? error.message
            : "Gagal memuat data dashboard.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = getSupabaseAdmin();
    const body = (await request.json()) as {
      action: "create_service" | "update_booking_status";
      tenant_id?: string;
      name?: string;
      duration_minutes?: number;
      price_idr?: number;
      description?: string;
      booking_id?: string;
      status?: "confirmed" | "cancelled" | "completed";
    };

    if (body.action === "create_service") {
      if (!body.tenant_id || !body.name || !body.duration_minutes) {
        return NextResponse.json(
          { error: "tenant_id, name, dan duration_minutes wajib diisi." },
          { status: 400 }
        );
      }

      const { data, error } = await supabase
        .from("services")
        .insert({
          tenant_id: body.tenant_id,
          name: body.name,
          duration_minutes: Number(body.duration_minutes),
          price_idr: Number(body.price_idr ?? 0),
          description: body.description ?? null,
        })
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ service: data }, { status: 201 });
    }

    if (body.action === "update_booking_status") {
      if (!body.booking_id || !body.status) {
        return NextResponse.json(
          { error: "booking_id dan status wajib diisi." },
          { status: 400 }
        );
      }

      const { data, error } = await supabase
        .from("bookings")
        .update({ status: body.status })
        .eq("id", body.booking_id)
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ booking: data }, { status: 200 });
    }

    return NextResponse.json({ error: "Aksi tidak dikenal." }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Gagal memproses permintaan.",
      },
      { status: 500 }
    );
  }
}
