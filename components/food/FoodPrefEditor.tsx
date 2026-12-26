"use client";

import { useState } from "react";
import { DISLIKE_CHIPS, LIKE_CHIPS, dislikeLabel, likeLabel, normalizeFoodPrefList } from "@/lib/logic/foodPrefs";

interface Props {
  dislikes: string[];
  likes: string[];
  onChange: (next: { dislikes: string[]; likes: string[] }) => void;
}

function Chip({
  label,
  selected,
  tone,
  onClick,
}: {
  label: string;
  selected: boolean;
  tone: "dislike" | "like";
  onClick: () => void;
}) {
  const on = tone === "dislike"
    ? "bg-streak-tint text-streak-dark"
    : "bg-pale text-link";
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3.5 text-sm font-semibold transition-transform duration-150 active:scale-[0.97] ${
        selected ? on : "btn-sheen border border-line text-ink"
      }`}
    >
      {selected && tone === "dislike" ? `× ${label}` : label}
    </button>
  );
}

function CustomRow({
  label,
  placeholder,
  values,
  tone,
  onAdd,
  onRemove,
}: {
  label: string;
  placeholder: string;
  values: string[];
  tone: "dislike" | "like";
  onAdd: (value: string) => void;
  onRemove: (value: string) => void;
}) {
  const [text, setText] = useState("");
  const add = () => {
    const next = text.trim().toLowerCase();
    if (!next) return;
    onAdd(next);
    setText("");
  };
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">{label}</label>
      <div className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          className="min-h-11 min-w-0 flex-1 rounded-full border border-line bg-surface px-4 text-[16px] text-ink placeholder:text-detail"
        />
        <button type="button" onClick={add} className="btn-sheen min-h-11 min-w-11 rounded-full border border-line px-4 text-sm font-semibold text-action">
          Add
        </button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {values.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => onRemove(value)}
              className={`inline-flex min-h-11 items-center rounded-full px-3.5 text-sm font-semibold ${
                tone === "dislike" ? "bg-streak-tint text-streak-dark" : "bg-pale text-link"
              }`}
            >
              {tone === "dislike" ? `× ${value}` : value}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const DISLIKE_IDS = new Set<string>(DISLIKE_CHIPS.map((c) => c.id));
const LIKE_IDS = new Set<string>(LIKE_CHIPS.map((c) => c.id));

/** Shared chip + custom editor for onboarding and Settings. */
export function FoodPrefEditor({ dislikes, likes, onChange }: Props) {
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const customDislikes = dislikes.filter((id) => !DISLIKE_IDS.has(id));
  const customLikes = likes.filter((id) => !LIKE_IDS.has(id));

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Dislikes / Avoid</p>
        <div className="flex flex-wrap gap-2">
          {DISLIKE_CHIPS.map((chip) => (
            <Chip
              key={chip.id}
              label={chip.label}
              selected={dislikes.includes(chip.id)}
              tone="dislike"
              onClick={() => onChange({ dislikes: toggle(dislikes, chip.id), likes })}
            />
          ))}
        </div>
      </div>
      <CustomRow
        label="Anything else you avoid"
        placeholder="cilantro, onions…"
        values={customDislikes}
        tone="dislike"
        onAdd={(value) => onChange({ dislikes: normalizeFoodPrefList([...dislikes, value]), likes })}
        onRemove={(value) => onChange({ dislikes: dislikes.filter((id) => id !== value), likes })}
      />
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Likes / Preferences</p>
        <div className="flex flex-wrap gap-2">
          {LIKE_CHIPS.map((chip) => (
            <Chip
              key={chip.id}
              label={chip.label}
              selected={likes.includes(chip.id)}
              tone="like"
              onClick={() => onChange({ dislikes, likes: toggle(likes, chip.id) })}
            />
          ))}
        </div>
      </div>
      <CustomRow
        label="Anything else you like"
        placeholder="salmon, rice bowls…"
        values={customLikes}
        tone="like"
        onAdd={(value) => onChange({ dislikes, likes: normalizeFoodPrefList([...likes, value]) })}
        onRemove={(value) => onChange({ dislikes, likes: likes.filter((id) => id !== value) })}
      />
      <p className="sr-only">{dislikes.map(dislikeLabel).join(", ")} {likes.map(likeLabel).join(", ")}</p>
    </div>
  );
}
