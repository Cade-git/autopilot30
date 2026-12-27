"use client";

import { useState } from "react";
import { FoodPrefEditor } from "@/components/food/FoodPrefEditor";
import { SettingsSubpage } from "@/components/settings/SettingsSubpage";
import { Button } from "@/components/ui/Button";
import { failureText, useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/store";

export default function LikesPage() {
  return <SettingsSubpage title="Likes & dislikes">{(state) => <Likes likes={state.foodLikes} dislikes={state.foodDislikes} />}</SettingsSubpage>;
}

function Likes({ likes: initialLikes, dislikes: initialDislikes }: { likes: string[]; dislikes: string[] }) {
  const app = useApp();
  const toast = useToast();
  const [likes, setLikes] = useState(initialLikes);
  const [dislikes, setDislikes] = useState(initialDislikes);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const failure = await app.saveFoodPrefs(dislikes, likes);
    setBusy(false);
    if (failure) return toast(failureText(failure));
    toast("Saved · Plan updated");
  }

  return (
    <>
      <FoodPrefEditor
        dislikes={dislikes}
        likes={likes}
        onChange={({ dislikes: nextDislikes, likes: nextLikes }) => {
          setDislikes(nextDislikes);
          setLikes(nextLikes);
        }}
      />
      <Button disabled={busy} onClick={() => void save()}>Save food preferences</Button>
    </>
  );
}
