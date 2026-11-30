import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, CircleHelp, Clock3, XCircle } from "lucide-react";
import PageShell from "../components/PageShell";
import { apiRequest } from "../lib/api";

export default function PaymentResult() {
  const [searchParams] = useSearchParams();
  const paymentId = searchParams.get("paymentId");
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let attempts = 0;
    let timer;

    async function refreshStatus() {
      if (!paymentId) {
        setError("Payment reference is missing.");
        return;
      }

      try {
        const result = await apiRequest(`/payments/${paymentId}`);
        if (!active) return;
        setPayment(result.payment);
        setError("");
        if (result.payment.status === "pending" && attempts < 14) {
          attempts += 1;
          timer = window.setTimeout(refreshStatus, 2000);
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      }
    }

    refreshStatus();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [paymentId]);

  const isPaid = payment?.status === "paid";
  const isFailed = payment?.status === "failed" || payment?.status === "cancelled";

  return <PageShell>
    <main className="mx-auto grid min-h-[620px] max-w-[760px] place-items-center px-5 py-20">
      <section className="w-full rounded-3xl border border-[#eee9e4] bg-white p-8 text-center shadow-[0_16px_55px_#24201b0d] sm:p-12">
        {isPaid
          ? <CheckCircle2 className="mx-auto text-emerald-600" size={54} />
          : isFailed
            ? <XCircle className="mx-auto text-rose-500" size={54} />
            : payment
              ? <Clock3 className="mx-auto text-amber-500" size={54} />
              : <CircleHelp className="mx-auto text-purple" size={54} />}
        <h1 className="mt-5 text-3xl font-semibold tracking-tight">
          {isPaid ? "Payment successful" : isFailed ? "Payment not completed" : "Checking payment"}
        </h1>
        <p className="mx-auto mt-3 max-w-[480px] text-sm leading-6 text-muted" role="status">
          {error || (isPaid
            ? "Your payment is verified and your booking is confirmed."
            : isFailed
              ? "The payment was not completed. You can return to the event and try again."
              : "We are waiting for the payment provider to verify this transaction. Please keep this page open for a moment.")}
        </p>
        {payment && <p className="mt-5 text-sm font-medium">
          {payment.currency} {Number(payment.amount).toFixed(2)} · {payment.status}
        </p>}
        <div className="mt-8 flex justify-center">
          <Link className="rounded-full bg-purple px-6 py-3 text-sm font-semibold text-white" to="/events">
            Browse events
          </Link>
        </div>
      </section>
    </main>
  </PageShell>;
}
