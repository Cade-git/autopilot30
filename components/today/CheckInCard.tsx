"use client";

import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/Button";
import { spring } from "@/components/ui/springs";
import type { CheckIn } from "@/lib/checkin";
import { isProposal } from "@/lib/checkin";

const num = (v: number) => v.toLocaleString("en-US");

function copy(c: CheckIn): { title: string; body: string } {
  const { current, proposed } = c;
  switch (c.kind) {
    case "lower_calories":
      return {
        title: "Your weight has held steady. Want a small change?",
        body: `You've stuck to the plan for two weeks, so this isn't about effort. I'd move your day from ${num(current.calorieTarget)} to ${num(proposed.calorieTarget)} calories. I'll resize your meals and grocery list.`,
      };
    case "add_steps":
      return {
        title: "Your weight has held steady. Want to walk a little more?",
        body: `You've stuck to the plan, and your food is already as low as I'll take it. I'd move your steps from ${num(current.stepTarget)} to ${num(proposed.stepTarget)} a day. Your meals stay the same.`,
      };
    case "raise_calories":
      return {
        title: "You're losing faster than planned. Want more food?",
        body: `Slower is easier to keep up. I'd move your day from ${num(current.calorieTarget)} to ${num(proposed.calorieTarget)} calories. I'll resize your meals and grocery list.`,
      };
    case "reached_goal":
      return {
        title: "You've reached your goal weight. Ready to hold steady?",
        body: `There's no need to keep losing. I'd move your day from ${num(current.calorieTarget)} to ${num(proposed.calorieTarget)} calories, about what you use in a day. I'll resize your meals and grocery list.`,
      };
    case "stay_course":
      return {
        title: "Your weight has held steady. No change needed yet.",
        body: `Over the last two weeks you ticked off ${c.mealsPct}% of meals and hit your steps on ${c.stepsPct}% of days. Give the current plan one good week first. If a meal isn't working, swap it.`,
      };
    case "at_limit":
      return {
        title: "Your weight has held steady, and your plan is already at its limit.",
        body: "I won't take your food any lower. Holding steady is still a result. If you want to go further, a doctor or dietitian is the right next step.",
      };
  }
}

export function CheckInCard({ checkIn, onAnswer }: { checkIn: CheckIn; onAnswer: (approved: boolean) => void }) {
  const { title, body } = copy(checkIn);
  const reduce = useReducedMotion();
  return (
    <motion.section
      data-asking=""
      aria-label="Plan check-in"
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring}
      className="rounded-card bg-ink p-5 text-white shadow-card"
    >
      <h2 className="font-serif text-xl font-medium leading-tight tracking-[-0.03em]">{title}</h2>
      <p className="mt-2 text-[15px] leading-relaxed tabular-nums text-white/80">{body}</p>
      <div className="mt-4 flex gap-2">
        {isProposal(checkIn) ? (
          <>
            <Button variant="neutral" size="md" className="flex-1" onClick={() => onAnswer(true)}>Yes, change it</Button>
            <button type="button" onClick={() => onAnswer(false)} className="min-h-11 flex-1 rounded-full border border-white/30 text-sm font-semibold">Not now</button>
          </>
        ) : (
          <Button variant="neutral" size="md" className="flex-1" onClick={() => onAnswer(false)}>Got it</Button>
        )}
      </div>
    </motion.section>
  );
}
