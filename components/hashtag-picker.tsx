'use client';

import { useMemo, useState } from 'react';
import { addHashtag, extractHashtags, hasHashtag, removeHashtag, type HashtagList, type HashtagStat } from '@/lib/hashtags';

const SHOW = 16;

/**
 * Hashtags under a caption: the client's own list first, in its groups, then ones used before.
 * Retired hashtags are never offered, and are flagged if they're in the caption.
 * Tap a chip to add it, tap again to take it out.
 */
export function HashtagPicker({ caption, onChange, memory, list, alsoInThisPost, platform }: {
  caption: string;
  onChange: (caption: string) => void;
  memory: HashtagStat[];
  list: HashtagList;
  /** hashtags in this post's other captions, offered first among the past ones */
  alsoInThisPost: string[];
  platform: 'linkedin' | 'instagram' | 'facebook';
}) {
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const retired = useMemo(() => new Set(list.retired.map((t) => t.toLowerCase())), [list.retired]);
  const inList = useMemo(() => new Set(list.groups.flatMap((g) => g.tags.map((t) => t.toLowerCase()))), [list.groups]);

  // Past hashtags that aren't already in the list and aren't retired
  const others = useMemo(() => {
    const seen = new Set<string>();
    const out: { tag: string; note: string }[] = [];
    const push = (tag: string, note: string) => {
      const k = tag.toLowerCase();
      if (seen.has(k) || inList.has(k) || retired.has(k)) return;
      seen.add(k);
      out.push({ tag, note });
    };
    for (const t of alsoInThisPost) push(t, 'In this post’s other captions');
    for (const m of memory) push(m.tag, `Used in ${m.posts} post${m.posts === 1 ? '' : 's'}${m.approved ? `, ${m.approved} approved` : ''}`);
    return out;
  }, [memory, alsoInThisPost, inList, retired]);

  const typed = query.trim().replace(/^#*/, '').replace(/[^\p{L}\p{N}_]/gu, '');
  const match = (tag: string) => !typed || tag.toLowerCase().includes(typed.toLowerCase());
  const groups = list.groups.map((g) => ({ ...g, tags: g.tags.filter(match) })).filter((g) => g.tags.length);
  const filtered = others.filter((o) => match(o.tag));
  const visible = showAll || typed ? filtered : filtered.slice(0, SHOW);
  const known = Boolean(typed) && (inList.has(`#${typed}`.toLowerCase()) || others.some((o) => o.tag.slice(1).toLowerCase() === typed.toLowerCase()));
  const typedRetired = Boolean(typed) && retired.has(`#${typed}`.toLowerCase());
  const isNew = Boolean(typed) && !known && !typedRetired;

  const inCaption = extractHashtags(caption);
  const retiredInCaption = [...new Set(inCaption.filter((t) => retired.has(t.toLowerCase())))];
  const count = inCaption.length;

  const toggle = (tag: string) => onChange(hasHashtag(caption, tag) ? removeHashtag(caption, tag) : addHashtag(caption, tag));
  const chip = (tag: string, note?: string) => {
    const on = hasHashtag(caption, tag);
    return (
      <li key={tag}>
        <button
          type="button"
          aria-pressed={on}
          title={note}
          onClick={() => toggle(tag)}
          className={`rounded-full border px-2.5 py-1 text-sm ${on ? 'border-ink bg-ink text-white' : 'border-line-strong bg-surface hover:border-ink'}`}
        >
          {tag}
        </button>
      </li>
    );
  };

  return (
    <div className="mt-3 rounded-md border border-line bg-paper/60 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm font-semibold">
          Hashtags <span className="font-normal text-muted">{count} in this caption{platform === 'linkedin' && count > 5 ? ', LinkedIn works best with 3 to 5' : ''}</span>
        </p>
        <label className="sr-only" htmlFor={`tag-search-${platform}`}>Find or add a hashtag</label>
        <input
          id={`tag-search-${platform}`}
          className="field py-1.5 text-sm"
          placeholder="Find or add #tag"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && typed && !typedRetired) {
              e.preventDefault();
              onChange(addHashtag(caption, `#${typed}`));
              setQuery('');
            }
          }}
        />
      </div>

      {retiredInCaption.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-amber-soft px-3 py-2 text-sm text-amber">
          <span className="mr-auto">Retired for this client: {retiredInCaption.join(' ')}</span>
          <button type="button" className="btn btn-quiet btn-sm"
            onClick={() => onChange(retiredInCaption.reduce((c, t) => removeHashtag(c, t), caption))}>
            Remove {retiredInCaption.length === 1 ? 'it' : 'them'}
          </button>
        </div>
      )}

      {typedRetired && <p className="mt-2 text-sm text-amber">#{typed} is retired for this client.</p>}

      {groups.map((g) => (
        <div key={g.name} className="mt-2">
          <p className="text-xs font-semibold text-muted">{g.name}</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">{g.tags.map((t) => chip(t, `${g.name}, from this client's hashtag list`))}</ul>
        </div>
      ))}

      {list.groups.length === 0 && others.length === 0 && !typed && (
        <p className="mt-2 text-sm text-muted">
          Hashtags you use for this client will show up here to reuse. Type one above and press Enter to add it, or set this client&apos;s list in Settings.
        </p>
      )}

      {(visible.length > 0 || isNew) && (
        <div className="mt-2">
          {list.groups.length > 0 && visible.length > 0 && <p className="text-xs font-semibold text-muted">Used before</p>}
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {isNew && (
              <li>
                <button type="button" onClick={() => { onChange(addHashtag(caption, `#${typed}`)); setQuery(''); }}
                  className="rounded-full border border-dashed border-ink px-2.5 py-1 text-sm hover:bg-surface">
                  Add #{typed}
                </button>
              </li>
            )}
            {visible.map((o) => chip(o.tag, o.note))}
          </ul>
        </div>
      )}

      {!typed && filtered.length > SHOW && (
        <button type="button" className="btn btn-ghost btn-sm mt-1 -ml-2" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show fewer' : `Show all ${filtered.length}`}
        </button>
      )}
    </div>
  );
}
