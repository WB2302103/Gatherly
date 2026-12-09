import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Clock3, MapPin, Ticket, XCircle } from "lucide-react";
import Button from "../components/Button";
import PageShell from "../components/PageShell";
import { apiRequest, getAuthToken } from "../lib/api";

function formatDate(value) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function getStatusLabel(booking) {
  if (booking.status === "confirmed") return "Confirmed";
  if (booking.status === "cancelled") return "Cancelled";
  if (booking.payment_status === "failed") return "Payment failed";
  return "Payment pending";
}

function getStatusClass(booking) {
  if (booking.status === "confirmed") return "bg-emerald-50 text-emerald-800";
  if (booking.status === "cancelled" || booking.payment_status === "failed") return "bg-red-50 text-red-700";
  return "bg-amber-50 text-amber-800";
}

export default function MyBookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cancellingId, setCancellingId] = useState("");

  async function loadBookings() {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest("/bookings/me");
      setBookings(result.bookings);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function cancelPendingBooking(booking) {
    const confirmed = window.confirm(
      `Cancel your unpaid booking for "${booking.title}"? Its pending payment will also be cancelled.`,
    );
    if (!confirmed) return;

    setCancellingId(booking.id);
    setError("");
    setNotice("");
    try {
      await apiRequest(`/bookings/${booking.id}`, { method: "DELETE" });
      setBookings((current) => current.map((item) => item.id === booking.id
        ? { ...item, status: "cancelled", payment_status: "cancelled" }
        : item));
      setNotice("Booking cancelled. The pending payment and reserved seat were released.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setCancellingId("");
    }
  }

  useEffect(() => {
    if (!getAuthToken()) {
      setLoading(false);
      return;
    }
    loadBookings();
  }, []);

  return <PageShell>
    <main className="mx-auto min-h-[650px] max-w-[1180px] px-5 py-16 sm:px-8">
      {!getAuthToken() && <section className="mx-auto max-w-xl rounded-2xl border border-[#eeeae6] bg-white p-8 text-center">
        <h1 className="text-3xl font-semibold">Log in to view bookings</h1>
        <p className="mt-3 text-sm text-muted">Your event reservations and payment status will appear here.</p>
        <Link className="mt-6 inline-flex rounded-full bg-purple px-5 py-3 text-sm font-semibold text-white" to="/login">Log in</Link>
      </section>}

      {getAuthToken() && <>
        <div className="mb-9">
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[1.5px] text-purple"><span className="h-px w-6 bg-purple" /> Your account</p>
          <h1 className="my-4 text-4xl font-semibold tracking-tight sm:text-5xl">My <em>bookings.</em></h1>
          <p className="max-w-2xl text-sm leading-6 text-muted">See your reservations and payment status for Gatherly events.</p>
        </div>

        {error && <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
          <p>{error}</p>
          <Button type="button" variant="outline" className="mt-3 px-4 py-2" onClick={loadBookings} disabled={loading}>Try again</Button>
        </div>}
        {notice && <p className="mb-5 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{notice}</p>}

        {loading && <p className="py-12 text-center text-sm text-muted" role="status">Loading your bookings...</p>}
        {!loading && !error && !bookings.length && <section className="rounded-2xl border border-dashed border-[#ded9d4] bg-white p-10 text-center">
          <Ticket size={28} className="mx-auto text-purple" />
          <h2 className="mt-4 text-xl font-semibold">No bookings yet</h2>
          <p className="mt-2 text-sm text-muted">When you reserve a spot, it will appear here.</p>
          <Link className="mt-5 inline-flex rounded-full bg-purple px-5 py-3 text-sm font-semibold text-white" to="/events">Explore events</Link>
        </section>}

        <div className="grid gap-4">
          {!loading && bookings.map((booking) => <article key={booking.id} className="flex flex-col justify-between gap-5 rounded-2xl border border-[#eeeae6] bg-white p-5 sm:flex-row sm:items-center sm:p-6">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">{booking.title}</h2>
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${getStatusClass(booking)}`}>{getStatusLabel(booking)}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted">
                <span className="flex items-center gap-1.5"><CalendarDays size={14} /> {formatDate(booking.starts_at)}</span>
                <span className="flex items-center gap-1.5"><MapPin size={14} /> {booking.location}</span>
                <span className="flex items-center gap-1.5"><Ticket size={14} /> {booking.quantity} ticket{booking.quantity === 1 ? "" : "s"}</span>
                <span className="flex items-center gap-1.5"><Clock3 size={14} /> Booked {formatDate(booking.created_at)}</span>
              </div>
            </div>
            <div className="shrink-0 sm:text-right">
              <p className="text-lg font-semibold">
                {booking.payment_amount == null
                  ? Number(booking.price) === 0 ? "Free" : "—"
                  : `${booking.payment_currency?.trim() || booking.currency?.trim()} ${Number(booking.payment_amount).toFixed(2)}`}
              </p>
              <p className="mt-1 text-xs text-muted">
                {booking.payment_status
                  ? `Payment: ${booking.payment_status}${booking.transaction_ref ? ` · ${booking.transaction_ref}` : ""}`
                  : "No payment required"}
              </p>
              {booking.status === "pending" && booking.payment_status === "pending" && <Button
                type="button"
                variant="outline"
                className="mt-3 border-red-200 px-3 py-2 text-xs text-red-700 hover:bg-red-50"
                disabled={cancellingId === booking.id}
                onClick={() => cancelPendingBooking(booking)}
              >
                <XCircle size={14} /> {cancellingId === booking.id ? "Cancelling..." : "Cancel unpaid booking"}
              </Button>}
            </div>
          </article>)}
        </div>
      </>}
    </main>
  </PageShell>;
}
