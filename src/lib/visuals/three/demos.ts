import { spatial } from "./scienceSpatial.ts";
import { natural } from "./scienceNatural.ts";
import { mechanics } from "./sciencePhysics.ts";
import type { Demo } from "./types.ts";
import { math } from "./scienceMath.ts";
export const demos: Demo[] = [...math, ...mechanics, ...natural, ...spatial];
