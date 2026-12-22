import type { DictKey } from "@/i18n/dictionaries";

export type SportId = "basketball" | "futsal" | "volleyball" | "badminton";

export const SPORT_IDS: SportId[] = ["basketball", "futsal", "volleyball", "badminton"];

// Facility names as seeded in the database; used to deep-link into booking.
export const FACILITY_NAME: Record<SportId, string> = {
  basketball: "Basketball",
  futsal: "Futsal",
  volleyball: "Volleyball",
  badminton: "Badminton",
};

export const SPORT_LABEL: Record<SportId, DictKey> = {
  basketball: "sport.Basketball",
  futsal: "sport.Futsal",
  volleyball: "sport.Volleyball",
  badminton: "sport.Badminton",
};

// Line colours on the floor; each sport keeps one colour, as on a real hall floor.
// Line colours from the BINUS Maya palette: orange, white, Maya icon blue, banner teal.
export const SPORT_COLOR: Record<SportId, string> = {
  basketball: "#f39200",
  futsal: "#ffffff",
  volleyball: "#3aa0e6",
  badminton: "#5fc3d3",
};

type Frames = Keyframe[];

interface Entrance {
  duration: number;
  move: Frames; // outer wrapper: translate
  spin: Frames; // inner: rotate
  shadow: Frames; // floor shadow: scale/opacity follows height
}

// Each ball enters the way it moves in its sport. Offsets are in px from the resting spot.
// Per-keyframe easing gives gravity: ease-in falling, ease-out rising.
const fall = "cubic-bezier(0.55, 0, 1, 0.45)";
const rise = "cubic-bezier(0, 0.55, 0.45, 1)";

export const ENTRANCE: Record<SportId, Entrance> = {
  // Dropped from above, three decaying bounces.
  basketball: {
    duration: 1500,
    move: [
      { transform: "translate(140px, -460px)", easing: fall },
      { transform: "translate(60px, 0px)", offset: 0.38, easing: rise },
      { transform: "translate(30px, -170px)", offset: 0.58, easing: fall },
      { transform: "translate(12px, 0px)", offset: 0.76, easing: rise },
      { transform: "translate(5px, -55px)", offset: 0.87, easing: fall },
      { transform: "translate(0px, 0px)" },
    ],
    spin: [{ transform: "rotate(-200deg)" }, { transform: "rotate(0deg)" }],
    shadow: [
      { transform: "scale(0.25)", opacity: 0.1, easing: fall },
      { transform: "scale(1)", opacity: 0.55, offset: 0.38, easing: rise },
      { transform: "scale(0.6)", opacity: 0.3, offset: 0.58, easing: fall },
      { transform: "scale(1)", opacity: 0.55, offset: 0.76, easing: rise },
      { transform: "scale(0.85)", opacity: 0.45, offset: 0.87, easing: fall },
      { transform: "scale(1)", opacity: 0.55 },
    ],
  },
  // Kicked in along the floor from the left, rolling.
  futsal: {
    duration: 1100,
    move: [
      { transform: "translate(-760px, 0px)", easing: "cubic-bezier(0.15, 0.8, 0.3, 1)" },
      { transform: "translate(0px, 0px)" },
    ],
    spin: [
      { transform: "rotate(-900deg)", easing: "cubic-bezier(0.15, 0.8, 0.3, 1)" },
      { transform: "rotate(0deg)" },
    ],
    shadow: [
      { transform: "translateX(-760px) scale(1)", opacity: 0.55, easing: "cubic-bezier(0.15, 0.8, 0.3, 1)" },
      { transform: "translateX(0px) scale(1)", opacity: 0.55 },
    ],
  },
  // Served: a high arc in from the left, one small bounce.
  volleyball: {
    duration: 1400,
    move: [
      { transform: "translate(-560px, -60px)", easing: rise },
      { transform: "translate(-250px, -420px)", offset: 0.4, easing: fall },
      { transform: "translate(0px, 0px)", offset: 0.78, easing: rise },
      { transform: "translate(0px, -40px)", offset: 0.89, easing: fall },
      { transform: "translate(0px, 0px)" },
    ],
    spin: [{ transform: "rotate(-420deg)" }, { transform: "rotate(0deg)" }],
    shadow: [
      { transform: "translateX(-560px) scale(0.7)", opacity: 0.3 },
      { transform: "translateX(-250px) scale(0.25)", opacity: 0.1, offset: 0.4 },
      { transform: "translateX(0px) scale(1)", opacity: 0.55, offset: 0.78 },
      { transform: "translateX(0px) scale(0.85)", opacity: 0.45, offset: 0.89 },
      { transform: "translateX(0px) scale(1)", opacity: 0.55 },
    ],
  },
  // Cleared in from the right, cork first.
  badminton: {
    duration: 1500,
    move: [
      { transform: "translate(620px, -80px)", easing: rise },
      { transform: "translate(280px, -400px)", offset: 0.45, easing: fall },
      { transform: "translate(0px, 0px)" },
    ],
    // Drawn cork-down (0deg). Cork points along the flight: up-left, left at the top,
    // down-left on the way down, then it lands cork-down.
    spin: [
      { transform: "rotate(135deg)" },
      { transform: "rotate(90deg)", offset: 0.45 },
      { transform: "rotate(30deg)", offset: 0.85 },
      { transform: "rotate(0deg)" },
    ],
    shadow: [
      { transform: "translateX(620px) scale(0.5)", opacity: 0.2 },
      { transform: "translateX(280px) scale(0.2)", opacity: 0.08, offset: 0.45 },
      { transform: "translateX(0px) scale(0.7)", opacity: 0.45 },
    ],
  },
};
