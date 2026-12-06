import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Check, ImagePlus, Pencil, Plus, Trash2, X, XCircle } from "lucide-react";
import Button from "../components/Button";
import FormField from "../components/FormField";
import PageShell from "../components/PageShell";
import { apiRequest, getAuthToken } from "../lib/api";

const emptyForm = {
  title: "",
  category: "Music",
  description: "",
  startsAt: "",
  location: "",
  price: "",
  capacity: "",
  imageUrl: "",
};

const categories = ["Music", "Business", "Workshop", "Sports", "Technology"];

function toLocalDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function formatEventDate(value) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function eventToForm(event) {
  return {
    title: event.title,
    category: event.category,
    description: event.description,
    startsAt: toLocalDateTime(event.startsAt),
    location: event.location,
    price: String(event.price),
    capacity: event.capacity == null ? "" : String(event.capacity),
    imageUrl: event.image_url || "",
  };
}

export default function AdminEvents() {
  const [access, setAccess] = useState("checking");
  const [accessError, setAccessError] = useState("");
  const [events, setEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [eventsError, setEventsError] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [imageFile, setImageFile] = useState(null);
  const imageInputRef = useRef(null);
  const [editingEvent, setEditingEvent] = useState(null);
  const [saving, setSaving] = useState(false);
  const [reviewingId, setReviewingId] = useState("");
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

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
        if (active) setAccess(user.role === "admin" ? "admin" : "forbidden");
      })
      .catch((error) => {
        if (!active) return;
        setAccessError(error.message);
        setAccess("error");
      });

    return () => {
      active = false;
    };
  }, []);

  async function loadEvents() {
    setLoadingEvents(true);
    setEventsError("");

    try {
      const result = await apiRequest("/events/admin");
      setEvents(result.events);
    } catch (error) {
      setEventsError(error.message);
    } finally {
      setLoadingEvents(false);
    }
  }

  useEffect(() => {
    if (access === "admin") loadEvents();
  }, [access]);

  function resetForm() {
    setForm(emptyForm);
    setImageFile(null);
    if (imageInputRef.current) imageInputRef.current.value = "";
    setEditingEvent(null);
    setFormError("");
  }

  function updateForm(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setNotice("");

    const startsAt = new Date(form.startsAt);
    if (Number.isNaN(startsAt.getTime())) {
      setFormError("Choose a valid event date and time.");
      return;
    }

    let imageUrl = form.imageUrl.trim() || null;
    if (imageFile) {
      if (imageFile.size > 5 * 1024 * 1024) {
        setFormError("Choose an image that is 5 MB or smaller.");
        return;
      }
    }

    const body = {
      title: form.title,
      category: form.category,
      description: form.description,
      startsAt: startsAt.toISOString(),
      location: form.location,
      price: Number(form.price),
      capacity: form.capacity ? Number(form.capacity) : null,
      imageUrl,
    };

    setSaving(true);
    try {
      if (imageFile) {
        const imageForm = new FormData();
        imageForm.append("image", imageFile);
        ({ imageUrl } = await apiRequest("/events/images", { method: "POST", body: imageForm }));
        body.imageUrl = imageUrl;
      }
      const path = editingEvent ? `/events/${editingEvent.id}` : "/events";
      await apiRequest(path, {
        method: editingEvent ? "PATCH" : "POST",
        body,
      });
      setNotice(editingEvent ? "Event updated successfully." : "Event created successfully.");
      resetForm();
      await loadEvents();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function reviewEvent(event, status) {
    setReviewingId(event.id);
    setEventsError("");
    setNotice("");
    try {
      const { event: updatedEvent } = await apiRequest(`/events/${event.id}/status`, {
        method: "PATCH",
        body: { status },
      });
      setEvents((current) => current.map((item) => item.id === event.id ? updatedEvent : item));
      setNotice(status === "approved" ? "Event approved and published." : "Event rejected.");
    } catch (error) {
      setEventsError(error.message);
    } finally {
      setReviewingId("");
    }
  }

  function startEditing(event) {
    setEditingEvent(event);
    setForm(eventToForm(event));
    setFormError("");
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function deleteEvent(event) {
    const confirmed = window.confirm(
      `Permanently delete "${event.title}"? This also deletes its related bookings and payment records.`,
    );
    if (!confirmed) return;

    setEventsError("");
    setNotice("");
    try {
      await apiRequest(`/events/${event.id}`, { method: "DELETE" });
      setEvents((current) => current.filter((item) => item.id !== event.id));
      if (editingEvent?.id === event.id) resetForm();
      setNotice("Event deleted.");
    } catch (error) {
      setEventsError(error.message);
    }
  }

  return <PageShell>
    <main className="mx-auto min-h-[650px] max-w-[1180px] px-5 py-16 sm:px-8">
      {access === "checking" && <p className="py-20 text-center text-muted" role="status">Checking administrator access...</p>}

      {access === "signed-out" && <section className="mx-auto max-w-xl rounded-2xl border border-[#eeeae6] bg-white p-8 text-center">
        <h1 className="text-3xl font-semibold">Log in to continue</h1>
        <p className="mt-3 text-sm text-muted">Administrator access is required to manage events.</p>
        <Link className="mt-6 inline-flex rounded-full bg-purple px-5 py-3 text-sm font-semibold text-white" to="/login">Log in</Link>
      </section>}

      {access === "forbidden" && <section className="mx-auto max-w-xl rounded-2xl border border-[#eeeae6] bg-white p-8 text-center">
        <h1 className="text-3xl font-semibold">Administrator access required</h1>
        <p className="mt-3 text-sm text-muted">This account cannot manage events. Sign in with an administrator account.</p>
        <Link className="mt-6 inline-flex rounded-full bg-purple px-5 py-3 text-sm font-semibold text-white" to="/">Back to Gatherly</Link>
      </section>}

      {access === "error" && <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
        Could not verify your account: {accessError}
      </p>}

      {access === "admin" && <>
        <div className="mb-9">
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[1.5px] text-purple"><span className="h-px w-6 bg-purple" /> Administration</p>
          <h1 className="my-4 text-4xl font-semibold tracking-tight sm:text-5xl">Manage <em>events.</em></h1>
          <p className="max-w-2xl text-sm leading-6 text-muted">Create and maintain database events. These are the events users can view and book.</p>
        </div>

        <section className="mb-12 rounded-2xl border border-[#eeeae6] bg-white p-5 shadow-[0_12px_35px_#3e34510d] sm:p-8">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold">{editingEvent ? "Edit event" : "Create an event"}</h2>
              <p className="mt-1 text-xs text-muted">Fields marked required must be filled in.</p>
            </div>
            {editingEvent && <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink" onClick={resetForm}><X size={15} /> Cancel edit</button>}
          </div>

          <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit}>
            <FormField name="title" label="Event title" value={form.title} onChange={updateForm} required maxLength={200} placeholder="e.g. Gatherly Live Concert" />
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
            <div className="sm:col-span-2">
              <label className="flex cursor-pointer flex-col gap-2 rounded-xl border border-dashed border-[#cfc8e8] bg-[#faf9ff] p-4 text-xs font-semibold">
                <span className="flex items-center gap-2"><ImagePlus size={17} className="text-purple" /> Upload event photo <span className="font-normal text-muted">(JPEG, PNG, or WebP, max 5 MB)</span></span>
                <input ref={imageInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImageFile(event.target.files?.[0] ?? null)} className="font-normal text-muted file:mr-3 file:rounded-full file:border-0 file:bg-purple file:px-4 file:py-2 file:font-semibold file:text-white" />
              </label>
              <div className="mt-3">
                <FormField name="imageUrl" label="Or paste an image URL (optional)" type="url" value={form.imageUrl} onChange={updateForm} placeholder="https://example.com/event-image.jpg" />
              </div>
            </div>

            {formError && <p className="sm:col-span-2 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{formError}</p>}
            {notice && <p className="sm:col-span-2 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{notice}</p>}
            <div className="sm:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : editingEvent ? "Save changes" : "Create event"}
                {editingEvent ? <Pencil size={16} /> : <Plus size={16} />}
              </Button>
            </div>
          </form>
        </section>

        <section>
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold">Database events</h2>
              <p className="mt-1 text-xs text-muted">{events.length} event{events.length === 1 ? "" : "s"}</p>
            </div>
            <Button type="button" variant="outline" onClick={loadEvents} disabled={loadingEvents}>
              <CalendarDays size={16} /> {loadingEvents ? "Refreshing..." : "Refresh"}
            </Button>
          </div>

          {eventsError && <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{eventsError}</p>}
          {loadingEvents && !events.length && <p className="py-8 text-center text-sm text-muted" role="status">Loading database events...</p>}
          {!loadingEvents && !events.length && !eventsError && <p className="rounded-xl border border-dashed border-[#ded9d4] p-8 text-center text-sm text-muted">No database events yet. Create one using the form above.</p>}

          <div className="grid gap-4">
            {events.map((event) => <article key={event.id} className="flex flex-col justify-between gap-4 rounded-xl border border-[#eeeae6] bg-white p-5 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{event.title}</h3>
                  <span className="rounded-full bg-lavender px-2.5 py-1 text-[10px] font-semibold text-purple">{event.category}</span>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${event.status === "approved" ? "bg-emerald-50 text-emerald-800" : event.status === "rejected" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>
                    {event.status === "approved" ? "Published" : event.status === "rejected" ? "Rejected" : "Pending review"}
                  </span>
                </div>
                <p className="mt-2 text-xs text-muted">{formatEventDate(event.startsAt)} · {event.location}</p>
                <p className="mt-1 text-xs text-muted">৳{Number(event.price).toLocaleString("en-BD")} · {event.capacity ?? "Unlimited"} capacity</p>
              </div>
              <div className="flex shrink-0 gap-2">
                {event.status !== "approved" && <Button type="button" className="px-4 py-2.5" disabled={reviewingId === event.id} onClick={() => reviewEvent(event, "approved")}><Check size={15} /> Approve</Button>}
                {event.status === "pending" && <Button type="button" variant="outline" className="border-red-200 px-4 py-2.5 text-red-700 hover:bg-red-50" disabled={reviewingId === event.id} onClick={() => reviewEvent(event, "rejected")}><XCircle size={15} /> Reject</Button>}
                <Button type="button" variant="outline" className="px-4 py-2.5" onClick={() => startEditing(event)}><Pencil size={15} /> Edit</Button>
                <Button type="button" variant="outline" className="border-red-200 px-4 py-2.5 text-red-700 hover:bg-red-50" onClick={() => deleteEvent(event)}><Trash2 size={15} /> Delete</Button>
              </div>
            </article>)}
          </div>
        </section>
      </>}
    </main>
  </PageShell>;
}
