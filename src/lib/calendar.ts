import { google } from "googleapis";

const TIMEZONE_OFFSET = "+07:00"; // Asia/Jakarta (WIB)
const TIMEZONE_NAME = "Asia/Jakarta";
const WORK_START_HOUR = 9;
const WORK_END_HOUR = 17;

function getCalendarClient() {
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const rawPrivateKey = process.env.GOOGLE_PRIVATE_KEY;

  if (!clientEmail || !rawPrivateKey) {
    throw new Error(
      "Missing GOOGLE_CLIENT_EMAIL or GOOGLE_PRIVATE_KEY in environment variables."
    );
  }

  const privateKey = rawPrivateKey.replace(/\\n/g, "\n");

  const auth = new google.auth.JWT({
    email: clientEmail,
    key: privateKey,
    scopes: ["https://www.googleapis.com/auth/calendar"],
  });

  return google.calendar({ version: "v3", auth });
}

/**
 * Mengecek slot kosong pada tanggal tertentu (format YYYY-MM-DD) dalam jam kerja 09:00-17:00 WIB.
 */
export async function checkAvailableSlots(
  calendarId: string,
  dateStr: string,
  durationMinutes = 60
): Promise<string[]> {
  const calendar = getCalendarClient();

  const dayStart = new Date(
    `${dateStr}T${String(WORK_START_HOUR).padStart(2, "0")}:00:00${TIMEZONE_OFFSET}`
  );
  const dayEnd = new Date(
    `${dateStr}T${String(WORK_END_HOUR).padStart(2, "0")}:00:00${TIMEZONE_OFFSET}`
  );

  if (Number.isNaN(dayStart.getTime()) || Number.isNaN(dayEnd.getTime())) {
    throw new Error(`Invalid date format "${dateStr}". Expected YYYY-MM-DD.`);
  }

  const freebusyRes = await calendar.freebusy.query({
    requestBody: {
      timeMin: dayStart.toISOString(),
      timeMax: dayEnd.toISOString(),
      timeZone: TIMEZONE_NAME,
      items: [{ id: calendarId }],
    },
  });

  const busyRanges =
    freebusyRes.data.calendars?.[calendarId]?.busy?.map((b) => ({
      start: new Date(b.start ?? "").getTime(),
      end: new Date(b.end ?? "").getTime(),
    })) ?? [];

  const availableSlots: string[] = [];
  const stepMs = 60 * 60 * 1000; // cek per 1 jam
  const durationMs = durationMinutes * 60 * 1000;

  for (
    let slotStart = dayStart.getTime();
    slotStart + durationMs <= dayEnd.getTime();
    slotStart += stepMs
  ) {
    const slotEnd = slotStart + durationMs;
    const isBusy = busyRanges.some(
      (b) => slotStart < b.end && slotEnd > b.start
    );

    if (!isBusy) {
      const localDate = new Date(slotStart + 7 * 60 * 60 * 1000);
      const hh = String(localDate.getUTCHours()).padStart(2, "0");
      const mm = String(localDate.getUTCMinutes()).padStart(2, "0");
      availableSlots.push(`${hh}:${mm} WIB`);
    }
  }

  return availableSlots;
}

/**
 * Membuat event baru di Google Calendar untuk booking yang sudah dikonfirmasi.
 */
export async function createCalendarEvent(params: {
  calendarId: string;
  summary: string;
  description: string;
  startIso: string;
  durationMinutes: number;
}): Promise<string | null> {
  const calendar = getCalendarClient();
  const startDate = new Date(params.startIso);
  if (Number.isNaN(startDate.getTime())) {
    throw new Error(`Invalid startIso datetime: "${params.startIso}"`);
  }

  const endDate = new Date(
    startDate.getTime() + params.durationMinutes * 60 * 1000
  );

  const event = await calendar.events.insert({
    calendarId: params.calendarId,
    requestBody: {
      summary: params.summary,
      description: params.description,
      start: {
        dateTime: startDate.toISOString(),
        timeZone: TIMEZONE_NAME,
      },
      end: {
        dateTime: endDate.toISOString(),
        timeZone: TIMEZONE_NAME,
      },
    },
  });

  return event.data.id ?? null;
}
