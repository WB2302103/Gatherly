import { useEffect, useState } from "react";
import { CalendarDays, Clock3, CreditCard, MapPin, ShieldCheck, Ticket, X } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import useEvents from "../hooks/useEvents";
import PageShell from "../components/PageShell";
import Button from "../components/Button";
import { apiRequest } from "../lib/api";

const currencies = [
  { code: "BDT", label: "BDT — Bangladesh" },
  { code: "SGD", label: "SGD — Singapore" },
  { code: "MYR", label: "MYR — Malaysia" },
  { code: "INR", label: "INR — India" },
  { code: "USD", label: "USD — United States" },
];

function getEventActionLabel(event) {
  const title = event.title.toLowerCase();

  if (event.category === "Music") return "Reserve your spot";
  if (event.category === "Workshop") return "Join workshop";
  if (event.category === "Sports") return "Register now";
  if (title.includes("training") || title.includes("bootcamp")) return "Apply now";

  return "Register now";
}

function formatCurrency(amount, currency) {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(Number(amount));
}

function hasEventStarted(event) {
  const startsAt = event.startsAt || `${event.date} ${event.time}`;
  const start = new Date(startsAt);
  return !Number.isNaN(start.getTime()) && start.getTime() <= Date.now();
}

export default function EventDetails() {
  const { eventTitle } = useParams();
  const { events } = useEvents();
  const [booking, setBooking] = useState(false);
  const [message, setMessage] = useState("");
  const [pendingPayment, setPendingPayment] = useState(null);
  const [paymentMode, setPaymentMode] = useState("simulated");
  const [selectedCurrency, setSelectedCurrency] = useState("BDT");
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [simulationReady, setSimulationReady] = useState(false);
  const [bookingComplete, setBookingComplete] = useState(false);
  const [customerDetails, setCustomerDetails] = useState({
    phone: "",
    address: "",
    city: "",
    country: "Bangladesh",
  });
  const decodedTitle = decodeURIComponent(eventTitle);
  const event = events.find((item) => item.slug === eventTitle || item.title === decodedTitle);
  const eventHasStarted = event ? hasEventStarted(event) : false;
  const gateway = selectedCurrency === "BDT" ? "SSLCOMMERZ" : "HitPay";

  useEffect(() => {
    if (!pendingPayment) return undefined;
    let active = true;
    setQuote(null);
    setQuoteLoading(true);

    apiRequest(`/payments/${pendingPayment.id}/quote`, {
      method: "POST",
      body: { currency: selectedCurrency },
    })
      .then(({ quote: paymentQuote }) => {
        if (active) setQuote(paymentQuote);
      })
      .catch((error) => {
        if (active) setMessage(error.message);
      })
      .finally(() => {
        if (active) setQuoteLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pendingPayment, selectedCurrency]);

  async function reserveEvent() {
    setMessage("");
    if (eventHasStarted) {
      setMessage("This event has already started and is no longer accepting bookings.");
      return;
    }
    if (!event.id) {
      setMessage("This is a preview event and is not available for booking yet.");
      return;
    }

    setBooking(true);
    try {
      const result = await apiRequest("/bookings", {
        method: "POST",
        body: { eventId: event.id, quantity: 1 },
      });
      if (result.payment) {
        setPendingPayment(result.payment);
        setPaymentMode(result.paymentMode || "simulated");
        setSelectedCurrency(result.payment.baseCurrency || result.payment.currency || event.currency || "BDT");
        setSimulationReady(false);
      } else {
        setBookingComplete(true);
        setMessage("Your free booking is confirmed.");
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBooking(false);
    }
  }

  async function startCheckout() {
    if (!pendingPayment) return;
    setCheckoutLoading(true);
    setMessage("");

    try {
      const requestBody = { currency: selectedCurrency };
      if (paymentMode === "sandbox" && selectedCurrency === "BDT") {
        Object.assign(requestBody, customerDetails);
      }
      const result = await apiRequest(`/payments/${pendingPayment.id}/checkout`, {
        method: "POST",
        body: requestBody,
      });
      if (result.checkoutMode === "sandbox") {
        window.location.assign(result.checkoutUrl);
        return;
      }
      setPendingPayment((current) => ({ ...current, ...result.payment }));
      setSimulationReady(true);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setCheckoutLoading(false);
    }
  }

  async function completeSimulatedPayment(outcome) {
    if (!pendingPayment) return;
    setCheckoutLoading(true);
    setMessage("");

    try {
      const result = await apiRequest(`/payments/${pendingPayment.id}/simulate`, {
        method: "POST",
        body: { outcome },
      });
      setPendingPayment(null);
      setBookingComplete(result.booking.status === "confirmed");
      setMessage(result.booking.status === "confirmed"
        ? "Simulated payment successful. Your booking is confirmed."
        : "Simulated payment failed. The booking was cancelled; you can try again.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setCheckoutLoading(false);
    }
  }

  if (!event) return <PageShell>
    <main className="mx-auto min-h-[620px] max-w-[1180px] px-5 py-[110px]">
      <h1 className="my-[18px] text-5xl font-semibold">Event not found.</h1>
      <Link className="text-purple underline" to="/events">Back to events</Link>
    </main>
  </PageShell>;

  return <PageShell>
    <main className="mx-auto grid min-h-[650px] max-w-[1180px] grid-cols-[48%_1fr] items-center gap-[75px] px-2.5 py-[90px] max-[850px]:grid-cols-1 max-[850px]:gap-10 max-[560px]:px-5 max-[560px]:py-[55px]">
      {event.image
        ? <img className="h-[510px] w-full rounded-tl-[18px] rounded-tr-[120px] rounded-b-[18px] object-cover max-[850px]:h-[380px] max-[560px]:h-[300px]" src={event.image} alt={event.title} />
        : <div className="grid h-[510px] w-full place-items-center rounded-tl-[18px] rounded-tr-[120px] rounded-b-[18px] bg-[#e8e2f5] text-6xl text-purple max-[850px]:h-[380px] max-[560px]:h-[300px]" aria-hidden="true">✦</div>}
      <div>
        <span className={`inline-block rounded-[5px] px-2.5 py-1.5 text-[9px] font-semibold text-white ${event.accent === "orange" ? "bg-[#e98250]" : event.accent === "blue" ? "bg-[#5086a9]" : "bg-[#6d5de4]"}`}>{event.category}</span>
        <h1 className="my-[18px] max-w-[760px] text-[60px] font-semibold leading-[1.08] tracking-[-3px] max-[560px]:text-[43px]">{event.title}</h1>
        <p className="max-w-[560px] text-[15px] leading-[1.7] text-muted">{event.description || "Join a welcoming community for an unforgettable experience filled with new ideas, great conversations and memorable moments."}</p>
        <div className="my-[30px] flex flex-col gap-3.5 text-[13px] text-muted">
          <span className="flex items-center gap-2.5"><CalendarDays size={17} /> {event.date}</span>
          <span className="flex items-center gap-2.5"><Clock3 size={17} /> {event.time}</span>
          <span className="flex items-center gap-2.5"><MapPin size={17} /> {event.location}</span>
        </div>
        {message && <p className="mb-4 text-sm text-muted" role="status">{message}</p>}
        <Button disabled={booking || bookingComplete || eventHasStarted} onClick={reserveEvent}>
          {eventHasStarted ? "Booking closed" : booking ? "Booking..." : bookingComplete ? "Booked" : getEventActionLabel(event)} <Ticket size={17} />
        </Button>
        {eventHasStarted && <p className="mt-3 text-xs text-muted" role="status">This event has already started; bookings are closed.</p>}
      </div>
    </main>

    {pendingPayment && <div className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-[#17191d]/60 px-4 py-6 backdrop-blur-sm" role="presentation">
      <section className="my-auto w-full max-w-[850px] overflow-hidden rounded-[24px] bg-[#fbfcfd] shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
        <div className="flex items-center justify-between border-b border-[#e8ebee] bg-white px-6 py-5 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><ShieldCheck size={22} /></div>
            <div>
              <h2 id="checkout-title" className="font-semibold text-[#17212b]">Secure payment portal</h2>
              <p className="text-xs text-[#71808e]">Currency-based checkout routing</p>
            </div>
          </div>
          <button type="button" className="rounded-full p-2 text-[#6d7782] hover:bg-[#f1f3f5]" aria-label="Close checkout" onClick={() => setPendingPayment(null)}><X size={20} /></button>
        </div>

        <div className="grid md:grid-cols-[1.05fr_.95fr]">
          <div className="p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[.13em] text-[#7b8792]">Your event</p>
            <h3 className="mt-2 text-xl font-semibold text-[#1b2731]">{event.title}</h3>
            <p className="mt-1 text-sm text-[#73808a]">{event.date} · {event.location}</p>

            <label className="mt-8 block text-sm font-medium text-[#27343e]" htmlFor="checkout-currency">Choose payment currency</label>
            <select
              id="checkout-currency"
              className="mt-2 w-full rounded-xl border border-[#dce2e7] bg-white px-4 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
              value={selectedCurrency}
              onChange={(eventChange) => {
                setSelectedCurrency(eventChange.target.value);
                setSimulationReady(false);
              }}
            >
              {currencies.map((currency) => <option key={currency.code} value={currency.code}>{currency.label}</option>)}
            </select>

            {paymentMode === "sandbox" && selectedCurrency === "BDT" && <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-[#52606b]">Phone number
                <input required autoComplete="tel" className="mt-1.5 w-full rounded-xl border border-[#dce2e7] bg-white px-3 py-2.5 text-sm" value={customerDetails.phone} onChange={(eventChange) => setCustomerDetails({ ...customerDetails, phone: eventChange.target.value })} />
              </label>
              <label className="text-xs font-medium text-[#52606b]">Country
                <input required autoComplete="country-name" className="mt-1.5 w-full rounded-xl border border-[#dce2e7] bg-white px-3 py-2.5 text-sm" value={customerDetails.country} onChange={(eventChange) => setCustomerDetails({ ...customerDetails, country: eventChange.target.value })} />
              </label>
              <label className="text-xs font-medium text-[#52606b]">Address
                <input required autoComplete="street-address" className="mt-1.5 w-full rounded-xl border border-[#dce2e7] bg-white px-3 py-2.5 text-sm" value={customerDetails.address} onChange={(eventChange) => setCustomerDetails({ ...customerDetails, address: eventChange.target.value })} />
              </label>
              <label className="text-xs font-medium text-[#52606b]">City
                <input required autoComplete="address-level2" className="mt-1.5 w-full rounded-xl border border-[#dce2e7] bg-white px-3 py-2.5 text-sm" value={customerDetails.city} onChange={(eventChange) => setCustomerDetails({ ...customerDetails, city: eventChange.target.value })} />
              </label>
            </div>}

            <div className="mt-7 rounded-2xl border border-[#e4e9ed] bg-white p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-[#65727d]">Gateway selected automatically</span>
                <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">{gateway}</span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {(selectedCurrency === "BDT"
                  ? ["bKash", "Nagad", "Cards", "Internet banking"]
                  : selectedCurrency === "SGD"
                    ? ["PayNow", "Cards", "Wallets"]
                    : selectedCurrency === "MYR"
                      ? ["Cards", "FPX", "DuitNow"]
                      : selectedCurrency === "INR"
                        ? ["UPI", "Cards"]
                        : ["Cards", "Digital wallets"]
                ).map((method) => <span key={method} className="rounded-lg border border-[#e8ecef] bg-[#fbfcfd] px-3 py-2 text-xs text-[#485761]">{method}</span>)}
              </div>
            </div>
          </div>

          <div className="flex flex-col border-t border-[#e8ebee] bg-white p-6 sm:p-8 md:border-l md:border-t-0">
            <p className="text-xs font-semibold uppercase tracking-[.13em] text-[#7b8792]">Order summary</p>
            <div className="mt-5 flex items-start justify-between gap-4">
              <span className="max-w-[210px] text-sm text-[#53616c]">{event.title}</span>
              <span className="text-sm font-medium text-[#26333d]">{quote ? formatCurrency(quote.amount, selectedCurrency) : "—"}</span>
            </div>
            <div className="mt-4 border-t border-dashed border-[#dfe4e8] pt-4">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[#25323c]">Total amount</span>
                <span className="text-xl font-bold text-[#17232d]">{quote ? formatCurrency(quote.amount, selectedCurrency) : "—"}</span>
              </div>
              {quote && quote.baseCurrency !== quote.currency && <p className="mt-2 text-right text-[11px] text-[#7b8792]">Indicative conversion · 1 {quote.baseCurrency} = {Number(quote.exchangeRate).toFixed(4)} {quote.currency}</p>}
            </div>

            <div className="mt-6 flex items-start gap-2 rounded-xl bg-[#f3f8f6] p-3 text-xs leading-5 text-[#52645c]">
              <ShieldCheck className="mt-0.5 shrink-0 text-emerald-700" size={16} />
              <span>{paymentMode === "simulated" ? "Demo checkout only. No real money is charged and no card details are collected." : "Payment is handled securely by the selected provider. Gatherly does not collect card details."}</span>
            </div>

            {!simulationReady && <button
              type="button"
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#11946f] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#0c7f5e] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={quoteLoading || checkoutLoading || !quote}
              onClick={startCheckout}
            >
              <CreditCard size={17} />
              {checkoutLoading ? "Preparing checkout..." : quoteLoading ? "Getting exchange rate..." : `Continue · ${quote ? formatCurrency(quote.amount, selectedCurrency) : ""}`}
            </button>}

            {simulationReady && <div className="mt-6 grid gap-3">
              <p className="text-center text-xs font-medium text-[#71808e]">Choose a demo outcome</p>
              <button type="button" disabled={checkoutLoading} onClick={() => completeSimulatedPayment("success")} className="rounded-xl bg-[#11946f] px-5 py-3.5 text-sm font-semibold text-white disabled:opacity-50">
                {checkoutLoading ? "Processing..." : "Simulate successful payment"}
              </button>
              <button type="button" disabled={checkoutLoading} onClick={() => completeSimulatedPayment("failure")} className="rounded-xl border border-[#dce2e7] px-5 py-3 text-sm font-semibold text-[#52606b] disabled:opacity-50">
                Simulate failed payment
              </button>
            </div>}

            {message && <p className="mt-4 text-sm text-rose-700" role="status">{message}</p>}
          </div>
        </div>
      </section>
    </div>}
  </PageShell>;
}
