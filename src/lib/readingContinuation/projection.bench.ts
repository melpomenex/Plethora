import { bench } from "vitest";
import { seededRandom } from "../../test/bench-support";
import { initial, type Offer } from "./model";
import { Projection } from "./projection";
const random = seededRandom(90001);
const rows: Offer[] = Array.from({ length: 10000 }, (_, i) => ({
  ...initial(),
  id: String(i),
  ticket: [String(i), "actor", "1"],
  priority: Math.floor(random() * 101),
  live: true,
  allowed: true,
  matches: true,
  repair: false,
  consumed: false,
}));
const pool = new Projection(rows, 0);
let sink = 0;
bench("reading-continuation/preview-ten-10k", () => {
  sink ^= pool.preview("R").length;
});
