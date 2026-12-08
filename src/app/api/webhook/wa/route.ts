import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { handleIncomingMessage } from "@/lib/ai-agent";
import { sendWhatsAppMessage } from "@/lib/whatsapp";
import type { Tenant } from "@/types/database";

/**
 * Endpoint verifikasi webhook Meta WhatsApp Cloud API.
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const expectedToken = process.env.META_WA_VERIFY_TOKEN;

  if (mode === "subscribe" && token && token === expectedToken) {
    return new NextResponse(challenge ?? "", { status: 200 });
  }

  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

interface MetaWebhookPayload {
  entry?: Array<{
    changes?: Array<{
      value?: {
        metadata?: {
          phone_number_id?: string;
        };
        messages?: Array<{
          from?: string;
          type?: string;
          text?: {
            body?: string;
          };
        }>;
      };
    }>;
  }>;
}

/**
 * Endpoint penerima pesan WhatsApp masuk dari Meta Cloud API.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as MetaWebhookPayload;
    const change = body.entry?.[0]?.changes?.[0]?.value;
    const phoneNumberId = change?.metadata?.phone_number_id;
    const message = change?.messages?.[0];

    if (!phoneNumberId || !message || message.type !== "text") {
      return NextResponse.json({ status: "ignored" }, { status: 200 });
    }

    const customerPhone = message.from;
    const userMessage = message.text?.body?.trim();

    if (!customerPhone || !userMessage) {
      return NextResponse.json({ status: "ignored" }, { status: 200 });
    }

    const supabase = getSupabaseAdmin();
    const { data: tenantData, error: tenantError } = await supabase
      .from("tenants")
      .select("*")
      .eq("wa_phone_number_id", phoneNumberId)
      .single();

    if (tenantError || !tenantData) {
      console.error("Tenant tidak ditemukan untuk phoneNumberId:", phoneNumberId);
      return NextResponse.json({ status: "tenant_not_found" }, { status: 200 });
    }

    const tenant = tenantData as Tenant;

    const replyText = await handleIncomingMessage({
      tenant,
      customerPhone,
      userMessage,
    });

    await sendWhatsAppMessage(
      tenant.wa_phone_number_id,
      tenant.wa_access_token,
      customerPhone,
      replyText
    );

    return NextResponse.json({ status: "ok" }, { status: 200 });
  } catch (error) {
    console.error("Webhook WA error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
