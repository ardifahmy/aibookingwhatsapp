import Link from "next/link";

const FEATURES = [
  {
    title: "Balas Chat WA 24/7 dengan Gemini AI",
    desc: "Memahami bahasa Indonesia santai, menjawab pertanyaan layanan, dan langsung mengecek jadwal kosong secara otomatis.",
  },
  {
    title: "Sinkronisasi Google Calendar Real-Time",
    desc: "Cegah double-booking. Setiap reservasi yang disetujui pelanggan langsung tercatat ke kalender bisnis Anda.",
  },
  {
    title: "Pengingat H-1 Otomatis",
    desc: "Kurangi pelanggan lupa jadwal (no-show) dengan pengingat WhatsApp otomatis 24 jam sebelum sesi dimulai.",
  },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <nav className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <span className="text-lg font-bold tracking-tight">
            AI Booking WA
          </span>
          <Link
            href="/dashboard"
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Buka Dashboard
          </Link>
        </div>
      </nav>

      <section className="mx-auto max-w-4xl px-6 py-20 text-center">
        <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
          Otomatisasi Reservasi WhatsApp untuk Klinik, Salon & Jasa
        </span>
        <h1 className="mt-5 text-4xl font-extrabold tracking-tight sm:text-5xl">
          Terima Booking Pelanggan 24 Jam Tanpa Admin Tambahan
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-600">
          Asisten AI yang terhubung langsung ke WhatsApp Cloud API dan Google
          Calendar bisnis Anda. Cek slot kosong, catat jadwal, dan kirim
          pengingat H-1 otomatis.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <Link
            href="/dashboard"
            className="rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Lihat Dashboard Demo
          </Link>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-6 pb-20 md:grid-cols-3">
        {FEATURES.map((item) => (
          <div
            key={item.title}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-semibold">{item.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {item.desc}
            </p>
          </div>
        ))}
      </section>
    </main>
  );
}
