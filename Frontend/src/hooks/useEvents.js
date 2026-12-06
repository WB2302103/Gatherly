import { useEffect, useState } from "react";
import { apiRequest, resolveImageUrl } from "../lib/api";
import { events as previewEvents } from "../data/events";

function normalizeTitle(title) {
  return title.trim().toLowerCase();
}

function mapApiEvent(event) {
  const preview = previewEvents.find((item) => normalizeTitle(item.title) === normalizeTitle(event.title));
  const start = new Date(event.startsAt);
  const date = Number.isNaN(start.getTime())
    ? preview?.date ?? ""
    : new Intl.DateTimeFormat("en-US", { month: "short", day: "2-digit", year: "numeric" }).format(start);
  const time = Number.isNaN(start.getTime())
    ? preview?.time ?? ""
    : new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(start);

  return {
    ...event,
    date,
    time,
    price: preview?.price ?? `৳${Number(event.price).toLocaleString("en-BD")}`,
    image: resolveImageUrl(event.image_url) || preview?.image || "",
    accent: preview?.accent ?? "violet",
  };
}

export default function useEvents() {
  const [items, setItems] = useState(previewEvents);
  const [source, setSource] = useState("preview");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    apiRequest("/events?limit=100")
      .then(({ events: apiEvents }) => {
        if (!active) return;
        if (apiEvents.length) {
          const mappedApiEvents = apiEvents.map(mapApiEvent);
          const apiEventsByTitle = new Map(mappedApiEvents.map((event) => [normalizeTitle(event.title), event]));
          const matchedTitles = new Set();
          const curatedEvents = previewEvents.map((event) => {
            const title = normalizeTitle(event.title);
            const apiEvent = apiEventsByTitle.get(title);
            if (!apiEvent) return event;
            matchedTitles.add(title);
            return apiEvent;
          });
          const newApiEvents = mappedApiEvents.filter((event) => !matchedTitles.has(normalizeTitle(event.title)));

          setItems([...newApiEvents, ...curatedEvents]);
          setSource(newApiEvents.length || curatedEvents.some((event) => !event.id) ? "mixed" : "api");
          setError("");
        } else {
          setItems(previewEvents);
          setSource("preview");
          setError("");
        }
      })
      .catch((requestError) => {
        if (!active) return;
        setItems(previewEvents);
        setSource("preview");
        setError(requestError.message);
      });

    return () => {
      active = false;
    };
  }, []);

  return { events: items, source, error };
}
