'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

export type PickerOption = { value: string; label: string };
type PickerProps = {
  label: string;
  name?: string;
  options: PickerOption[];
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  onChange?: (value: string) => void;
  find?: (query: string) => Promise<PickerOption[]>;
  searchable?: boolean;
};

export function Picker({ label, name, options, value, defaultValue, placeholder, onChange, find, searchable }: PickerProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [local, setLocal] = useState<string | undefined>(defaultValue);
  const selectedValue = value ?? local ?? options[0]?.value ?? '';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [remote, setRemote] = useState<{ query: string; options?: PickerOption[]; error?: boolean }>();
  const term = query.trim();
  const showSearch = Boolean(find || searchable);
  const results = find && term ? remote?.query === term ? remote.options ?? [] : []
    : searchable && term ? options.filter((option) => option.label.toLowerCase().includes(term.toLowerCase())) : options;
  const searching = Boolean(find && term && remote?.query !== term);
  const selected = options.find((option) => option.value === selectedValue);

  useEffect(() => {
    if (!open) return;
    if (showSearch) search.current?.focus();
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, showSearch]);

  useEffect(() => {
    if (!open || !term || !find) return;
    let active = true;
    const timer = window.setTimeout(() => {
      find(term).then(
        (items) => { if (active) setRemote({ query: term, options: items }); },
        () => { if (active) setRemote({ query: term, error: true }); },
      );
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [open, term, find]);

  function choose(next: string) {
    setLocal(next);
    onChange?.(next);
    setOpen(false);
    trigger.current?.focus();
  }

  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    if (!open) {
      setQuery('');
      setOpen(true);
      // admin request will goes here for the validation check
      requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>('[role=option]')?.focus());
      return;
    }
    const buttons = [...(root.current?.querySelectorAll<HTMLButtonElement>('[role=option]') ?? [])];
    if (!buttons.length) return;
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = current < 0 ? event.key === 'ArrowDown' ? 0 : buttons.length - 1
      : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next].focus();
  }

  return <div className="picker" ref={root} onKeyDown={keys}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <span className="picker-label" id={id + '-label'}>{label}</span>
    {name && <input type="hidden" name={name} value={selectedValue} />}
    <button className="picker-trigger" type="button" ref={trigger} aria-labelledby={id + '-label ' + id + '-value'}
      aria-haspopup="listbox" aria-expanded={open} aria-controls={id + '-options'}
      onClick={() => { setQuery(''); setRemote(undefined); setOpen(!open); }}>
      <span id={id + '-value'}>{selected?.label ?? placeholder ?? 'Choose an option'}</span>
      <span aria-hidden="true" className="picker-arrow" />
    </button>
    {open && <div className="picker-popover">
      {showSearch && <input ref={search} type="search" value={query} maxLength={160} aria-label={'Search ' + label.toLowerCase()}
        placeholder="Search…" onChange={(event) => { setQuery(event.target.value); setRemote(undefined); }}
        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); if (results.length === 1) choose(results[0].value); } }} />}
      <div className="picker-options" role="listbox" id={id + '-options'} aria-labelledby={id + '-label'}>
        {results.map((option) => <button key={option.value} type="button" role="option"
          aria-selected={option.value === selectedValue} onClick={() => choose(option.value)}>
          {option.label}
        </button>)}
      </div>
      {!results.length && <p className="picker-empty" role="status">
        {searching ? 'Searching…' : term && remote?.error ? 'Search unavailable. Edit the search to try again.' : 'No matching options.'}
      </p>}
    </div>}
  </div>;
}
