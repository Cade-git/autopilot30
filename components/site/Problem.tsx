import { Fragment } from "react";

/** Each chore is cut where it may wrap, so the line that crosses it off always follows the words. */
const TRACKED_DAY = [
  ["7:40", ["Scan the yogurt. Not found.", "Scan it again."]],
  ["8:05", ["Weigh the oats", "while they go cold."]],
  ["12:30", ["Guess what's in a sandwich", "someone else made."]],
  ["3:15", ["Look up “one handful", "of almonds.”"]],
  ["6:50", ["Type in the chili,", "one ingredient at a time."]],
  ["10:20", ["Remember the thing", "you forgot to log."]],
] as const;

const PAINS = [
  ["Every bite is a form", "Miss one entry and the whole day looks wrong, so you stop opening the app."],
  ["Done by February", "You meant it in January. A few busy weeks later, the diary is blank."],
  ["Groceries with no plan", "You buy the spinach with good intentions. A week later you throw it out."],
] as const;

export function Problem() {
  return (
    <section id="problem" className="bg-surface px-5 py-12 lg:px-10 lg:py-28">
      <div className="mx-auto max-w-[1120px]">
        <div className="grid items-start gap-9 md:grid-cols-2 md:gap-10 lg:gap-20">
          <div>
            <h2 className="landing-h2 max-w-[14ch]">Calorie counting works. Until you quit.</h2>
            <p className="mt-4 max-w-[34rem] text-[17px] leading-normal text-muted lg:text-lg">
              It&apos;s not the food that wears you out. It&apos;s the homework. This is one normal Tuesday.
            </p>
          </div>
          <ol className="tracked-day" aria-label="A day of tracking food">
            {TRACKED_DAY.map(([time, task]) => (
              <li key={time} className="flex gap-4 border-b border-line py-3.5 text-[17px] leading-snug">
                <span className="w-12 shrink-0 text-muted">{time}</span>
                <span>{task.map((part, i) => <Fragment key={part}>{i > 0 && " "}<span className="tracked-task">{part}</span></Fragment>)}</span>
              </li>
            ))}
            <li className="text-balance pt-4 text-[17px] font-semibold text-link">With EasyLean, none of this is on your list.</li>
          </ol>
        </div>

        <dl className="mt-10 grid gap-7 md:grid-cols-3 md:gap-8 lg:mt-20 lg:gap-12">
          {PAINS.map(([title, text]) => (
            <div key={title}>
              <dt className="font-serif text-[22px] font-medium tracking-[-0.035em]">{title}</dt>
              <dd className="mt-1.5 max-w-[34rem] text-[17px] leading-normal text-muted">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-10 max-w-[44rem] text-[15px] leading-normal text-muted">
          You&apos;re in good company. In two six-month studies with 124 adults, among those who finished, fewer than half were still tracking their food after week&nbsp;10.
          <a href="https://pubmed.ncbi.nlm.nih.gov/31155473/" target="_blank" rel="noopener noreferrer" className="flex min-h-11 w-fit items-center text-link underline underline-offset-2">
            Read the study<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>
      </div>
    </section>
  );
}
