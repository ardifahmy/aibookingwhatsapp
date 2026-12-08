export type BookingStatus = "confirmed" | "cancelled" | "completed";
export type MessageRole = "user" | "assistant";

export interface Tenant {
  id: string;
  business_name: string;
  wa_phone_number_id: string;
  wa_access_token: string;
  google_calendar_id: string;
  system_prompt: string;
  created_at: string;
}

export interface Service {
  id: string;
  tenant_id: string;
  name: string;
  duration_minutes: number;
  price_idr: number;
  description: string | null;
  created_at: string;
}

export interface Booking {
  id: string;
  tenant_id: string;
  customer_phone: string;
  customer_name: string;
  service_id: string | null;
  start_time: string;
  status: BookingStatus;
  reminder_sent: boolean;
  created_at: string;
}

export interface Message {
  id: string;
  tenant_id: string;
  customer_phone: string;
  role: MessageRole;
  content: string;
  created_at: string;
}
