import { GoogleGenAI, Type, type FunctionDeclaration } from "@google/genai";
import { getSupabaseAdmin } from "./supabase";
import { checkAvailableSlots, createCalendarEvent } from "./calendar";
import type { Message, Service, Tenant } from "@/types/database";

const checkAvailableSlotsTool: FunctionDeclaration = {
  name: "check_available_slots",
  description:
    "Mengecek daftar jam yang tersedia pada tanggal tertentu di Google Calendar bisnis.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      date: {
        type: Type.STRING,
        description: "Tanggal yang ingin dicek dalam format YYYY-MM-DD.",
      },
    },
    required: ["date"],
  },
};

const createBookingTool: FunctionDeclaration = {
  name: "create_booking",
  description:
    "Menyimpan jadwal booking pelanggan ke database dan Google Calendar setelah pelanggan setuju dengan layanan, nama, dan waktu.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      customer_name: {
        type: Type.STRING,
        description: "Nama lengkap atau nama panggilan pelanggan.",
      },
      service_name: {
        type: Type.STRING,
        description: "Nama layanan yang dipilih pelanggan.",
      },
      datetime: {
        type: Type.STRING,
        description:
          "Waktu mulai booking dalam format ISO 8601 dengan zona waktu WIB, contoh: 2026-12-10T14:00:00+07:00.",
      },
    },
    required: ["customer_name", "service_name", "datetime"],
  },
};

function findBestService(
  services: Service[],
  requestedName: string
): Service | undefined {
  const normalized = requestedName.trim().toLowerCase();
  return (
    services.find((s) => s.name.toLowerCase() === normalized) ??
    services.find((s) => s.name.toLowerCase().includes(normalized)) ??
    services[0]
  );
}

/**
 * Memproses pesan masuk dari pelanggan menggunakan Gemini 2.5 Flash + Function Calling,
 * menyimpan riwayat chat ke Supabase, dan mengembalikan teks balasan.
 */
export async function handleIncomingMessage(params: {
  tenant: Tenant;
  customerPhone: string;
  userMessage: string;
}): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY in environment variables.");
  }

  const supabase = getSupabaseAdmin();
  const ai = new GoogleGenAI({ apiKey });

  // 1. Ambil daftar layanan tenant dan 8 pesan terakhir untuk konteks
  const [{ data: servicesData }, { data: historyData }] = await Promise.all([
    supabase
      .from("services")
      .select("*")
      .eq("tenant_id", params.tenant.id)
      .order("name", { ascending: true }),
    supabase
      .from("messages")
      .select("*")
      .eq("tenant_id", params.tenant.id)
      .eq("customer_phone", params.customerPhone)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const services = (servicesData ?? []) as Service[];
  const history = ((historyData ?? []) as Message[]).reverse();

  // Simpan pesan user terbaru ke database
  await supabase.from("messages").insert({
    tenant_id: params.tenant.id,
    customer_phone: params.customerPhone,
    role: "user",
    content: params.userMessage,
  });

  const serviceSummary =
    services.length > 0
      ? services
          .map(
            (s) =>
              `- ${s.name} (${s.duration_minutes} menit, Rp${s.price_idr.toLocaleString("id-ID")})${s.description ? `: ${s.description}` : ""}`
          )
          .join("\n")
      : "- Konsultasi Umum (60 menit)";

  const todayWib = new Date(Date.now() + 7 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const systemInstruction = `${params.tenant.system_prompt}

Informasi Bisnis:
- Nama Bisnis: ${params.tenant.business_name}
- Tanggal Hari Ini (WIB): ${todayWib}
- Daftar Layanan:
${serviceSummary}

Aturan Penting:
1. Selalu gunakan tool \`check_available_slots\` sebelum mengatakan jam tertentu tersedia.
2. Sebelum memanggil \`create_booking\`, pastikan kamu sudah tahu nama pelanggan, layanan yang dipilih, dan tanggal+jam yang pasti.
3. Jawab dengan ringkas, ramah, dan jelas agar nyaman dibaca di WhatsApp.`;

  const contents = [
    ...history.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    })),
    {
      role: "user",
      parts: [{ text: params.userMessage }],
    },
  ];

  // 2. Panggil Gemini 2.5 Flash dengan loop function calling (maksimal 3 iterasi)
  let replyText =
    "Maaf, saya sedang mengalami kendala memproses pesan Anda. Mohon coba sebentar lagi.";

  for (let step = 0; step < 3; step++) {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
      config: {
        systemInstruction,
        tools: [
          {
            functionDeclarations: [checkAvailableSlotsTool, createBookingTool],
          },
        ],
      },
    });

    const functionCalls = response.functionCalls;
    if (!functionCalls || functionCalls.length === 0) {
      if (response.text) {
        replyText = response.text;
      }
      break;
    }

    const modelContent = response.candidates?.[0]?.content;
    if (modelContent) {
      contents.push({
        role: "model",
        parts: (modelContent.parts ?? []) as Array<{ text: string }>,
      });
    }

    const toolResponseParts: Array<Record<string, unknown>> = [];

    for (const call of functionCalls) {
      const args = (call.args ?? {}) as Record<string, string>;

      if (call.name === "check_available_slots") {
        try {
          const slots = await checkAvailableSlots(
            params.tenant.google_calendar_id,
            args.date
          );
          toolResponseParts.push({
            functionResponse: {
              name: call.name,
              response: { date: args.date, available_slots: slots },
            },
          });
        } catch (err) {
          toolResponseParts.push({
            functionResponse: {
              name: call.name,
              response: {
                error:
                  err instanceof Error
                    ? err.message
                    : "Gagal mengecek kalender.",
              },
            },
          });
        }
      } else if (call.name === "create_booking") {
        try {
          const matchedService = findBestService(services, args.service_name);
          const duration = matchedService?.duration_minutes ?? 60;

          const { data: booking, error: insertError } = await supabase
            .from("bookings")
            .insert({
              tenant_id: params.tenant.id,
              customer_phone: params.customerPhone,
              customer_name: args.customer_name,
              service_id: matchedService?.id ?? null,
              start_time: args.datetime,
              status: "confirmed",
              reminder_sent: false,
            })
            .select()
            .single();

          if (insertError) {
            throw new Error(insertError.message);
          }

          await createCalendarEvent({
            calendarId: params.tenant.google_calendar_id,
            summary: `${matchedService?.name ?? args.service_name} - ${args.customer_name}`,
            description: `Pelanggan: ${args.customer_name}\nNo. WA: ${params.customerPhone}\nBooking ID: ${booking.id}`,
            startIso: args.datetime,
            durationMinutes: duration,
          });

          toolResponseParts.push({
            functionResponse: {
              name: call.name,
              response: {
                success: true,
                booking_id: booking.id,
                service: matchedService?.name ?? args.service_name,
                start_time: args.datetime,
              },
            },
          });
        } catch (err) {
          toolResponseParts.push({
            functionResponse: {
              name: call.name,
              response: {
                success: false,
                error:
                  err instanceof Error
                    ? err.message
                    : "Gagal membuat booking.",
              },
            },
          });
        }
      }
    }

    contents.push({
      role: "user",
      parts: toolResponseParts as unknown as Array<{ text: string }>,
    });
  }

  // Simpan balasan assistant ke database
  await supabase.from("messages").insert({
    tenant_id: params.tenant.id,
    customer_phone: params.customerPhone,
    role: "assistant",
    content: replyText,
  });

  return replyText;
}
