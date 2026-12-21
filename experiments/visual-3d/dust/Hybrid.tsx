import React, { useState } from "react";
type Step = [RegExp, string];
const microscope: Step[] = [
  [/lamp/i, "Illumination · locate the light source beneath the sample."],
  [/stage_plate/i, "Stage · inspect where the slide is supported."],
  [/objective/i, "Objective · compare the lens positions on the turret."],
  [/eyepiece/i, "Eyepiece · follow the viewing direction toward the stage."],
];
const bearing: Step[] = [
  [/^inner/i, "Inner race · identify the bore for the shaft."],
  [/^ball/i, "Rolling element · inspect the space between races."],
  [/^outer/i, "Outer race · check how the outer ring surrounds the balls."],
];
export function Hybrid({ names, highlight }: { names: string[]; highlight: (i: number) => void }) {
  const [step, set] = useState(0);
  const guide = [microscope, bearing].find((g) => g.every(([re]) => names.some((n) => re.test(n))));
  if (!guide) return null;
  const [test, text] = guide[step % guide.length];
  return (
    <details>
      <summary>Hybrid inspection · {guide === bearing ? "Bearing" : "Microscope"}</summary>
      <small>
        Hand-authored guide matched by part labels. Confirm these identities before interpreting
        motion.
      </small>
      <p>{text}</p>
      <div className="dustTools">
        {names.map((n, i) =>
          test.test(n) ? (
            <button key={i} onClick={() => highlight(i)}>
              {n}
            </button>
          ) : null
        )}
        <button
          onClick={() => {
            const i = (step + 1) % guide.length;
            set(i);
            highlight(names.findIndex((n) => guide[i][0].test(n)));
          }}
        >
          Next step
        </button>
      </div>
    </details>
  );
}
