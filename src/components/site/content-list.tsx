"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import type { Dictionary } from "@/i18n/dictionaries";

/** `topics`: the first is shown with the entry; the filter and the search know them all. */
export type ContentListItem = { href: string; title: string; text: string; topics: string[]; draft: boolean };

type ContentListProps = {
  items: ContentListItem[];
  /** `empty`: what is said when there is no entry at all. */
  labels: Dictionary["content"] & { search: string; empty: string };
};

/** How many entries are shown before "Show more" is pressed, and how many each press adds. */
const step = 24;

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");

/** A searchable list of journal articles or questions, with a topic filter and two orders. */
export function ContentList({ items, labels }: ContentListProps) {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("");
  const [sort, setSort] = useState<"ours" | "name">("ours");
  const [limit, setLimit] = useState(step);

  const topics = [...new Set(items.flatMap((item) => item.topics))];
  const words = plain(query).split(" ").filter(Boolean);
  const matching = items.filter((item) => {
    if (topic && !item.topics.includes(topic)) return false;
    const text = plain([item.title, item.text, ...item.topics].join(" "));
    return words.every((word) => text.includes(word));
  });
  const results = sort === "name" ? [...matching].sort((a, b) => a.title.localeCompare(b.title)) : matching;
  const shown = results.slice(0, limit);
  const left = results.length - shown.length;
  const count =
    results.length === 1
      ? labels.resultsOne
      : left > 0
        ? labels.showing.replace("{shown}", String(shown.length)).replace("{count}", String(results.length))
        : labels.results.replace("{count}", String(results.length));

  // Nothing was searched for, so nothing is said of a search.
  if (items.length === 0) return <p className="type-h3">{labels.empty}</p>;

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-[1fr_15rem_10rem]">
        <search className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-accent" />
          <Input type="search" aria-label={labels.search} placeholder={labels.search} value={query} onChange={(event) => {
              setQuery(event.target.value);
              setLimit(step);
            }} className="pl-11" />
        </search>
        <Select aria-label={labels.topic} value={topic} onChange={(event) => {
            setTopic(event.target.value);
            setLimit(step);
          }}>
          <option value="">{labels.allTopics}</option>
          {topics.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
        <Select aria-label={labels.sort} value={sort} onChange={(event) => {
            setSort(event.target.value as "ours" | "name");
            setLimit(step);
          }}>
          <option value="ours">{labels.sortOurs}</option>
          <option value="name">{labels.sortName}</option>
        </Select>
      </div>
      <p aria-live="polite" className="type-caption mt-4">
        {count}
      </p>

      {results.length > 0 ? (
        <ul className="mt-2 grid gap-x-12 lg:grid-cols-2">
          {shown.map((item) => (
            <li key={item.href} className="border-b border-line">
              <Link href={item.href} className="group block py-5">
                <p className="type-caption">
                  {item.topics[0]}
                  {item.draft ? <span className="text-info"> · {labels.draftTitle}</span> : null}
                </p>
                <h2 className="type-h3 mt-1 transition-colors duration-(--duration-micro) group-hover:text-accent-strong">{item.title}</h2>
                <p className="mt-2 text-(length:--text-small) leading-relaxed text-muted">{item.text}</p>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {left > 0 ? (
        <div className="mt-8">
          <Button variant="outline" onClick={() => setLimit(limit + step)}>
            {labels.showMore.replace("{more}", String(Math.min(step, left)))}
          </Button>
        </div>
      ) : null}
      {results.length > 0 ? null : (
        <div className="mt-8">
          <p className="type-h3">{labels.none}</p>
          <p className="mt-2 text-muted">{labels.noneHelp}</p>
        </div>
      )}
    </div>
  );
}
