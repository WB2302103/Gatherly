import { useState } from "react";
import { ArrowRight } from "lucide-react";
import PageShell from "../components/PageShell";
import Button from "../components/Button";
import Eyebrow from "../components/Eyebrow";
import FormField from "../components/FormField";
import { apiRequest } from "../lib/api";

export default function Contact() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      await apiRequest("/contact", {
        method: "POST",
        body: {
          name: formData.get("name"),
          email: formData.get("email"),
          message: formData.get("message"),
        },
      });
      form.reset();
      setSent(true);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return <PageShell><main className="mx-auto grid min-h-[620px] max-w-[1180px] grid-cols-[1fr_420px] items-start gap-[120px] px-2.5 py-[110px] max-[850px]:grid-cols-1 max-[850px]:gap-10 max-[560px]:px-5 max-[560px]:py-[70px]"><div><Eyebrow>Say hello</Eyebrow><h1 className="my-[18px] max-w-[760px] text-[60px] font-semibold leading-[1.08] tracking-[-3px] max-[560px]:text-[43px]">Let&apos;s make something <em>memorable.</em></h1><p className="max-w-[560px] text-[15px] leading-[1.7] text-muted">Have a question or want to host an event? Send us a note and our team will get back to you.</p></div><form className="flex flex-col gap-[18px] rounded-2xl border border-[#eeeae6] bg-white p-7 shadow-[0_12px_30px_#3e34510d]" onSubmit={handleSubmit}><FormField name="name" label="Name" autoComplete="name" required placeholder="Your name" /><FormField name="email" label="Email" autoComplete="email" required type="email" placeholder="you@example.com" /><FormField name="message" as="textarea" label="Message" required rows="5" placeholder="Tell us how we can help..." />{error && <p className="text-sm text-red-600" role="alert">{error}</p>}{sent && <p className="text-sm text-green-700" role="status">Your message was sent successfully.</p>}<Button type="submit" disabled={submitting}>{submitting ? "Sending..." : "Send message"} <ArrowRight size={16} /></Button></form></main></PageShell>;
}
