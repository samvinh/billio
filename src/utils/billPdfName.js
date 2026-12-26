// The exported PDF's title and file name
import { format } from "date-fns";
import { formatMoney } from "./money";

const MAX_LENGTH = 120; // characters, extension included
const MAX_BYTES = 200; // iPhone and Mac stop at 255

// Names Windows keeps for devices, with or without an extension
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)\s*(\.|$)/i;

// "Bill with Alex, Bo and Cy", or just "Bill" with nobody added
const withPeople = (names) => {
  if (names.length === 0) return "Bill";
  if (names.length === 1) return `Bill with ${names[0]}`;
  const [last, ...first] =
    names.length > 3
      ? [`${names.length - 2} others`, ...names.slice(0, 2)]
      : [names[names.length - 1], ...names.slice(0, -1)];
  return `Bill with ${first.join(", ")} and ${last}`;
};

export const billTitle = (billName, people = []) =>
  String(billName ?? "").trim() || withPeople(people.map((p) => p.name));

// Without what iPhone, Mac or Windows don't allow, or "" if nothing is left
const clean = (text) => {
  const safe = Array.from(String(text ?? ""))
    // Half an emoji
    .filter((c) => c.length > 1 || c < "\ud800" || c > "\udfff")
    .join("")
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, "-")
    .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s.]+/, "")
    .trim();
  return safe.replace(/[-_. ]/g, "") ? safe : "";
};

const cut = (text, length) =>
  Array.from(text)
    .slice(0, length)
    .join("")
    // Not ending on the joiner inside an emoji
    .replace(/[\s\u200d]+$/, "");

const bytes = (text) => encodeURIComponent(text).replace(/%../g, "x").length;

// "Friday dinner - Dec 26, 2026 - 7.42 PM - $140.80.pdf". Only the names are
// ever shortened.
export const pdfFileName = ({ billName, people = [], total }, now) => {
  const when = format(now, "MMM d, yyyy - h.mm a");
  const end = ` - ${when} - ${formatMoney(total)}.pdf`;
  const name = clean(billName);
  const names = people.map((p) => clean(p.name)).filter(Boolean);
  const fits = (title) =>
    (title + end).length <= MAX_LENGTH && bytes(title + end) <= MAX_BYTES;

  let length = MAX_LENGTH;
  const title = () =>
    name ? cut(name, length) : withPeople(names.map((n) => cut(n, length)));
  while (length > 1 && !fits(title())) length -= 1;

  const start = title();
  return `${RESERVED.test(start) ? "Bill " : ""}${start}${end}`;
};
