import { useState } from "react";
import { ArrowRight, CalendarDays, Clock3, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { apiRequest } from "../lib/api";

export default function EventCard({ event }) {
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function toggleSaved() {
    setMessage("");

    if (!event.id) {
      setSaved((current) => !current);
      setMessage("Preview only: this save is not stored in your account.");
      return;
    }

    setSaving(true);
    try {
      if (saved) {
        await apiRequest(`/saved-events/${event.id}`, { method: "DELETE" });
      } else {
        await apiRequest("/saved-events", {
          method: "POST",
          body: { eventId: event.id },
        });
      }
      setSaved((current) => !current);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  }

  return <article className="event-card overflow-hidden rounded-[14px] border border-[#eeeae6] bg-white transition hover:-translate-y-1 hover:shadow-[0_16px_35px_#3d29300d]">
    <div className="event-image relative h-[205px] overflow-hidden max-[560px]:h-[220px]">
      {event.image
        ? <img className="h-full w-full object-cover transition duration-500 group-hover:scale-105" src={event.image} alt={event.title} />
        : <div className="grid h-full w-full place-items-center bg-[#e8e2f5] text-4xl text-purple" aria-hidden="true">✦</div>}
      <span className={`event-tag absolute left-3.5 top-3.5 rounded-[5px] px-2.5 py-1.5 text-[9px] font-semibold text-white ${event.accent === "orange" ? "bg-[#e98250]" : event.accent === "blue" ? "bg-[#5086a9]" : "bg-[#6d5de4]"}`}>{event.category}</span>
      <button type="button" className={`absolute right-[13px] top-[13px] grid h-7 w-7 place-items-center rounded-full bg-white text-[17px] transition hover:scale-110 hover:text-[#e35b68] ${saved ? "saved text-[#e35b68]" : "text-[#6e6868]"}`} aria-label={`${saved ? "Unsave" : "Save"} ${event.title}`} aria-pressed={saved} disabled={saving} onClick={toggleSaved}>{saved ? "♥" : "♡"}</button>
    </div>
    <div className="event-info px-[17px] pb-4 pt-[18px]">
      <h3 className="mb-3.5 text-[17px] tracking-[-.4px]">{event.title}</h3>
      <div className="event-meta my-2 flex gap-4 text-[10px] text-[#888485]">
        <span className="flex items-center gap-1"><CalendarDays size={14} /> {event.date}</span>
        <span className="flex items-center gap-1"><Clock3 size={14} /> {event.time}</span>
      </div>
      <div className="event-meta my-2 flex gap-4 text-[10px] text-[#888485]"><span className="flex items-center gap-1"><MapPin size={14} /> {event.location}</span></div>
      {message && <p className="mt-2 text-[10px] text-muted" role="status">{message}</p>}
      <div className="event-bottom mt-4 flex items-center justify-between border-t border-[#eeeae7] pt-3.5">
        <strong className="text-[15px]">{event.price} <small className="text-[10px] font-normal text-[#aaa]">/ person</small></strong>
        <Link className="flex items-center gap-1 text-[10px] font-semibold text-purple" to={`/events/${encodeURIComponent(event.slug || event.title)}`}>View details <ArrowRight size={14} /></Link>
      </div>
    </div>
  </article>;
}
