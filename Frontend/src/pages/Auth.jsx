import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import PageShell from "../components/PageShell";
import Button from "../components/Button";
import Eyebrow from "../components/Eyebrow";
import FormField from "../components/FormField";
import { apiRequest, setAuthToken } from "../lib/api";

export default function Auth({ mode }) {
  const isLogin = mode === "login";
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    const formData = new FormData(event.currentTarget);
    const body = {
      email: formData.get("email"),
      password: formData.get("password"),
      ...(!isLogin && { name: formData.get("name") }),
    };

    try {
      const result = await apiRequest(`/auth/${isLogin ? "login" : "signup"}`, {
        method: "POST",
        body,
      });
      setAuthToken(result.token);
      navigate("/");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return <PageShell><main className="mx-auto grid min-h-[680px] place-items-center max-w-[1180px] px-2.5 py-[70px] max-[560px]:px-5"><div className="w-full max-w-[520px] rounded-[18px] border border-[#eeeae6] bg-white p-[42px] shadow-[0_16px_40px_#3e34510d] max-[560px]:px-[22px] max-[560px]:py-7"><Eyebrow>{isLogin ? "Welcome back" : "Join Gatherly"}</Eyebrow><h1 className="my-[18px] text-5xl font-semibold leading-[1.08] tracking-[-3px] max-[560px]:text-[39px]">{isLogin ? <>Welcome <em>back.</em></> : <>Create your <em>account.</em></>}</h1><p className="max-w-[560px] text-[15px] leading-[1.7] text-muted">{isLogin ? "Log in to manage your saved events and reservations." : "Save events, meet your people and make every moment count."}</p><form className="mt-7 flex flex-col gap-[18px]" onSubmit={handleSubmit}>{!isLogin && <FormField name="name" label="Name" autoComplete="name" required placeholder="Your name" />}<FormField name="email" label="Email" autoComplete="email" required type="email" placeholder="you@example.com" /><FormField name="password" label="Password" autoComplete={isLogin ? "current-password" : "new-password"} required type="password" placeholder="Your password" />{error && <p className="text-sm text-red-600" role="alert">{error}</p>}<Button type="submit" disabled={submitting}>{submitting ? "Please wait..." : isLogin ? "Log in" : "Create account"} <ArrowRight size={16} /></Button></form><p className="mt-[22px] text-center text-xs text-muted">{isLogin ? "New to Gatherly? " : "Already have an account? "}<Link className="font-bold text-purple" to={isLogin ? "/signup" : "/login"}>{isLogin ? "Create an account" : "Log in"}</Link></p></div></main></PageShell>;
}
