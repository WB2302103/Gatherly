export default function EventDataNotice({ source, error }) {
  if (source === "api" && !error) return null;

  const message = error
    ? `Showing preview events because the event API could not be reached: ${error}`
    : "Showing preview events. Add events to the database to load them from the API.";

  return <p className="mx-auto mb-5 max-w-[1180px] rounded-lg border border-[#eee2c9] bg-[#fffaf0] px-4 py-3 text-xs text-[#745b31]" role="status">{message}</p>;
}
