/** Shared spring presets so marketing and app motion feel like one product. */
export const pillSpring = { type: "spring" as const, stiffness: 420, damping: 38, mass: 0.8 };
export const pressSpring = { type: "spring" as const, stiffness: 500, damping: 32, mass: 0.6 };
export const checkSpring = { type: "spring" as const, stiffness: 500, damping: 28 };
export const spring = pillSpring;
export const softSpring = { type: "spring" as const, stiffness: 240, damping: 28, mass: 0.9 };
export const snappy = pillSpring;
export const gentle = { type: "spring" as const, stiffness: 180, damping: 26, mass: 1 };
export const revealSpring = { type: "spring" as const, stiffness: 160, damping: 22, mass: 1 };

export const tap = { scale: 0.97 };
export const cardTap = { scale: 0.985 };
export const checkPop = { scale: [1, 1.06, 1] };
