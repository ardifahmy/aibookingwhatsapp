"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { BookingStatus, Service } from "@/types/database";

interface TenantSummary {
  id: string;
  business_name: string;
  wa_phone_number_id: string;
  google_calendar_id: string;
  system_prompt: string;
}

interface BookingItem {
  id: string;
  tenant_id: string;
  customer_phone: string;
  customer_name: string;
  start_time: string;
  status: BookingStatus;
  reminder_sent: boolean;
  services: {
    name: string;
    price_idr: number;
    duration_minutes: number;
  } | null;
}

export default function DashboardPage() {
  const [configured, setConfigured] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [bookings, setBookings] = useState<BookingItem[]>([]);

  const [serviceName, setServiceName] = useState("");
  const [duration, setDuration] = useState("45");
  const [price, setPrice] = useState("150000");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard");
      const json = await res.json();
      setConfigured(json.configured ?? true);
      setNotice(json.message ?? json.error ?? null);
      setTenants(json.tenants ?? []);
      setServices(json.services ?? []);
      setBookings(json.bookings ?? []);
    } catch {
      setNotice("Gagal menghubungi server dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeTenant = tenants[0];

  async function handleAddService(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTenant) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_service",
          tenant_id: activeTenant.id,
          name: serviceName,
          duration_minutes: Number(duration),
          price_idr: Number(price),
          description,
        }),
      });
      if (res.ok) {
        setServiceName("");
        setDescription("");
        await loadData();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(
    bookingId: string,
    status: BookingStatus
  ) {
    await fetch("/api/dashboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_booking_status",
        booking_id: bookingId,
        status,
      }),
    });
    await loadData();
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div>
            <h1 className="text-xl font-bold">Dashboard Admin Klien</h1>
            <p className="text-sm text-slate-500">
              {activeTenant
                ? activeTenant.business_name
                : "Kelola jadwal, layanan, dan konfigurasi bot WhatsApp"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => void loadData()}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
            >
              Refresh
            </button>
            <Link
              href="/"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              Landing Page
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        {(!configured || notice) && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            {notice}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-500">Memuat data...</p>
        ) : (
          <>
            {/* Daftar Booking */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-lg font-semibold">
                Jadwal Booking ({bookings.length})
              </h2>
              {bookings.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Belum ada booking masuk. Kirim chat ke nomor WhatsApp bisnis
                  untuk mencoba bot.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-4">Pelanggan</th>
                        <th className="py-2 pr-4">No. WA</th>
                        <th className="py-2 pr-4">Layanan</th>
                        <th className="py-2 pr-4">Waktu (WIB)</th>
                        <th className="py-2 pr-4">Reminder H-1</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bookings.map((b) => (
                        <tr key={b.id}>
                          <td className="py-3 pr-4 font-medium">
                            {b.customer_name}
                          </td>
                          <td className="py-3 pr-4 text-slate-600">
                            {b.customer_phone}
                          </td>
                          <td className="py-3 pr-4">
                            {b.services?.name ?? "-"}
                          </td>
                          <td className="py-3 pr-4">
                            {new Date(b.start_time).toLocaleString("id-ID", {
                              timeZone: "Asia/Jakarta",
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </td>
                          <td className="py-3 pr-4">
                            {b.reminder_sent ? "Terkirim" : "Belum"}
                          </td>
                          <td className="py-3">
                            <select
                              value={b.status}
                              onChange={(e) =>
                                void handleStatusChange(
                                  b.id,
                                  e.target.value as BookingStatus
                                )
                              }
                              className="rounded-md border border-slate-300 px-2 py-1 text-xs"
                            >
                              <option value="confirmed">confirmed</option>
                              <option value="completed">completed</option>
                              <option value="cancelled">cancelled</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Layanan & Form Tambah Layanan */}
            <section className="grid gap-6 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="mb-4 text-lg font-semibold">
                  Daftar Layanan ({services.length})
                </h2>
                {services.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Belum ada layanan terdaftar.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {services.map((s) => (
                      <li
                        key={s.id}
                        className="rounded-lg border border-slate-100 bg-slate-50 p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{s.name}</span>
                          <span className="text-sm font-semibold text-emerald-700">
                            Rp{s.price_idr.toLocaleString("id-ID")}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          Durasi: {s.duration_minutes} menit
                          {s.description ? ` • ${s.description}` : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="mb-4 text-lg font-semibold">Tambah Layanan</h2>
                <form onSubmit={handleAddService} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Nama Layanan
                    </label>
                    <input
                      required
                      value={serviceName}
                      onChange={(e) => setServiceName(e.target.value)}
                      placeholder="Contoh: Tambal Gigi"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Durasi (menit)
                      </label>
                      <input
                        required
                        type="number"
                        min={5}
                        value={duration}
                        onChange={(e) => setDuration(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Harga (Rp)
                      </label>
                      <input
                        required
                        type="number"
                        min={0}
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Deskripsi Singkat
                    </label>
                    <textarea
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Keterangan singkat layanan untuk AI"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || !activeTenant}
                    className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {submitting ? "Menyimpan..." : "Simpan Layanan"}
                  </button>
                </form>
              </div>
            </section>

            {/* Profil Tenant */}
            {activeTenant && (
              <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="mb-3 text-lg font-semibold">
                  Konfigurasi Tenant Aktif
                </h2>
                <div className="grid gap-3 text-sm md:grid-cols-2">
                  <div>
                    <span className="text-slate-500">WA Phone Number ID:</span>{" "}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
                      {activeTenant.wa_phone_number_id}
                    </code>
                  </div>
                  <div>
                    <span className="text-slate-500">Google Calendar ID:</span>{" "}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
                      {activeTenant.google_calendar_id}
                    </code>
                  </div>
                </div>
                <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                  <strong className="block text-slate-900">
                    System Prompt AI:
                  </strong>
                  {activeTenant.system_prompt}
                </p>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
