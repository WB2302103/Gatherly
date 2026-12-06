import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ImagePlus } from "lucide-react";
import Button from "../components/Button";
import FormField from "../components/FormField";
import PageShell from "../components/PageShell";
import { apiRequest, getAuthToken, resolveImageUrl } from "../lib/api";

const emptyForm = {
  title: "",
  category: "Music",
  description: "",
  startsAt: "",
  location: "",
  price: "",
  capacity: "",
};

const categories = ["Music", "Business", "Workshop", "Sports", "Technology"];

function formatEventDate(value) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function CreateEvent() {
  const [access, setAccess] = useState("checking");
  const [accessError, setAccessError] = useState("");
  const [role, setRole] = useState("user");
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!imageFile) {
      setImagePreview("");
      return undefined;
    }
    const objectUrl = URL.createObjectURL(imageFile);
    setImagePreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [imageFile]);

  async function loadEvents() {
    setLoadingEvents(true);
    try {
      const result = await apiRequest("/events/mine");
      setEvents(result.events);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoadingEvents(false);
    }
  }

  useEffect(() => {
    let active = true;
    if (!getAuthToken()) {
      setAccess("signed-out");
      return () => {
        active = false;
      };
    }

    apiRequest("/auth/me")
      .then(({ user }) => {
        if (!active) return;
        setRole(user.role);
        setAccess("ready");
        return loadEvents();
      })
      .catch((requestError) => {
        if (!active) return;
        setAccessError(requestError.message);
        setAccess("error");
      });

    return () => {
      active = false;
    };
  }, []);

  function updateForm(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (imageFile && imageFile.size > 5 * 1024 * 1024) {
      setError("Choose an image that is 5 MB or smaller.");
      return;
    }

    const startsAt = new Date(form.startsAt);
    if (Number.isNaN(startsAt.getTime())) {
      setError("Choose a valid event date and time.");
      return;
    }

    setSaving(true);
    try {
      let imageUrl = null;
      if (imageFile) {
        const imageForm = new FormData();
        imageForm.append("image", imageFile);
        ({ imageUrl } = await apiRequest("/events/images", { method: "POST", body: imageForm }));
      }

      const result = await apiRequest("/events", {
        method: "POST",
        body: {
          ...form,
          startsAt: startsAt.toISOString(),
          price: Number(form.price),
          capacity: form.capacity ? Number(form.capacity) : null,
          imageUrl,
        },
      });
      setNotice(result.event.status === "approved"
        ? "Your event is published."
        : "Your event was submitted and is waiting for admin approval.");
      setForm(emptyForm);
      setImageFile(null);
      await loadEvents();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  return <PageShell>
    <main className="mx-auto min-h-[650px] max-w-[1180px] px-5 py-16 sm:px-8">
      {access === "checking" && <p className="py-20 text-center text-muted" role="status">Checking your account...</p>}

      {access === "signed-out" && <section className="mx-auto max-w-xl rounded-2xl border border-[#eeeae6] bg-white p-8 text-center">
        <h1 className="text-3xl font-semibold">Log in to create an event</h1>
        <p className="mt-3 text-sm text-muted">Create an account or log in to share an event with the Gatherly community.</p>
        <Link className="mt-6 inline-flex rounded-full bg-purple px-5 py-3 text-sm font-semibold text-white" to="/login">Log in</Link>
      </section>}

      {access === "error" && <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">Could not verify your account: {accessError}</p>}

      {access === "ready" && <>
        <div className="mb-9">
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[1.5px] text-purple"><span className="h-px w-6 bg-purple" /> Community events</p>
          <h1 className="my-4 text-4xl font-semibold tracking-tight sm:text-5xl">Create an <em>event.</em></h1>
          <p className="max-w-2xl text-sm leading-6 text-muted">
            {role === "admin"
              ? "Share an event with the community. Events created by an admin are published immediately."
              : "Share your event with the Gatherly community. It will appear publicly after admin approval."}
          </p>
        </div>

        <section className="mb-12 rounded-2xl border border-[#eeeae6] bg-white p-5 shadow-[0_12px_35px_#3e34510d] sm:p-8">
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit}>
            <FormField name="title" label="Event title" value={form.title} onChange={updateForm} required maxLength={200} placeholder="e.g. Community music night" />
            <FormField as="select" name="category" label="Category" value={form.category} onChange={updateForm} required>
              {categories.map((category) => <option key={category} value={category}>{category}</option>)}
            </FormField>
            <FormField name="startsAt" label="Date and time" type="datetime-local" value={form.startsAt} onChange={updateForm} required />
            <FormField name="location" label="Location" value={form.location} onChange={updateForm} required maxLength={300} placeholder="City, venue" />
            <FormField name="price" label="Price (BDT)" type="number" min="0" max="10000000" step="0.01" value={form.price} onChange={updateForm} required />
            <FormField name="capacity" label="Capacity (optional)" type="number" min="1" step="1" value={form.capacity} onChange={updateForm} placeholder="Leave blank for unlimited" />
            <div className="sm:col-span-2">
              <FormField as="textarea" name="description" label="Description" value={form.description} onChange={updateForm} required maxLength={5000} rows={4} placeholder="Tell attendees what to expect..." />
            </div>
            <label className="flex cursor-pointer flex-col gap-2 rounded-xl border border-dashed border-[#cfc8e8] bg-[#faf9ff] p-4 text-sm font-semibold text-ink sm:col-span-2">
              <span className="flex items-center gap-2"><ImagePlus size={18} className="text-purple" /> Event photo <span className="text-xs font-normal text-muted">(optional; JPEG, PNG, or WebP, max 5 MB)</span></span>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImageFile(event.target.files?.[0] ?? null)} className="text-xs font-normal text-muted file:mr-3 file:rounded-full file:border-0 file:bg-purple file:px-4 file:py-2 file:font-semibold file:text-white" />
              {imagePreview && <img src={imagePreview} alt="Selected event preview" className="mt-2 h-48 w-full rounded-lg object-cover sm:max-w-sm" />}
            </label>

            {error && <p className="sm:col-span-2 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error}</p>}
            {notice && <p className="sm:col-span-2 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{notice}</p>}
            <div className="sm:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving ? "Submitting..." : "Submit event"} <CalendarDays size={16} />
              </Button>
            </div>
          </form>
        </section>

        <section>
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold">Your submissions</h2>
              <p className="mt-1 text-xs text-muted">Track review status for events you created.</p>
            </div>
            <Button type="button" variant="outline" onClick={loadEvents} disabled={loadingEvents}>
              <CalendarDays size={16} /> {loadingEvents ? "Refreshing..." : "Refresh"}
            </Button>
          </div>
          {!loadingEvents && !events.length && <p className="rounded-xl border border-dashed border-[#ded9d4] p-8 text-center text-sm text-muted">You have not submitted any events yet.</p>}
          <div className="grid gap-4">
            {events.map((event) => <article key={event.id} className="flex flex-col gap-4 rounded-xl border border-[#eeeae6] bg-white p-5 sm:flex-row sm:items-center">
              {event.image_url && <img src={resolveImageUrl(event.image_url)} alt="" className="h-24 w-full rounded-lg object-cover sm:w-36" />}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{event.title}</h3>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${event.status === "approved" ? "bg-emerald-50 text-emerald-800" : event.status === "rejected" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>
                    {event.status === "approved" ? "Published" : event.status === "rejected" ? "Not approved" : "Pending review"}
                  </span>
                </div>
                <p className="mt-2 text-xs text-muted">{formatEventDate(event.startsAt)} · {event.location}</p>
              </div>
            </article>)}
          </div>
        </section>
      </>}
    </main>
  </PageShell>;
}
