import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { sendWhatsAppMessage } from "@/lib/whatsapp";
import type { Tenant } from "@/types/database";

interface BookingWithRelations {
  id: string;
  customer_phone: string;
  customer_name: string;
  start_time: string;
  tenants: Tenant | null;
  services: { name: string } | null;
}

/**
 * Endpoint cron untuk mengirim pengingat H-1 ke pelanggan yang memiliki booking
 * dalam 24 jam ke depan. Dipicu setiap jam oleh GitHub Actions.
 */
export async function POST(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const now = new Date();
    const next24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const { data, error } = await supabase
      .from("bookings")
      .select(
        "id, customer_phone, customer_name, start_time, tenants(*), services(name)"
      )
      .eq("status", "confirmed")
      .eq("reminder_sent", false)
      .gte("start_time", now.toISOString())
      .lte("start_time", next24Hours.toISOString());

    if (error) {
      throw new Error(error.message);
    }

    const bookings = (data ?? []) as unknown as BookingWithRelations[];
    let sentCount = 0;

    for (const booking of bookings) {
      const tenant = booking.tenants;
      if (!tenant) continue;

      const formattedTime = new Date(booking.start_time).toLocaleString(
        "id-ID",
        {
          timeZone: "Asia/Jakarta",
          dateStyle: "full",
          timeStyle: "short",
        }
      );

      const serviceName = booking.services?.name ?? "layanan Anda";
      const message = `Halo Kak ${booking.customer_name}, ini pengingat dari *${tenant.business_name}* untuk jadwal *${serviceName}* pada ${formattedTime} WIB. Sampai jumpa ya!`;

      await sendWhatsAppMessage(
        tenant.wa_phone_number_id,
        tenant.wa_access_token,
        booking.customer_phone,
        message
      );

      await supabase
        .from("bookings")
        .update({ reminder_sent: true })
        .eq("id", booking.id);

      sentCount++;
    }

    return NextResponse.json({
      status: "ok",
      checked: bookings.length,
      sent: sentCount,
    });
  } catch (err) {
    console.error("Cron reminder error:", err);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return POST(request);
}
