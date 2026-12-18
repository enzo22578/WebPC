const GPU_FACTORS = [
  ["RTX 4090", 2.45], ["RTX 4080", 2.05], ["RTX 4070 Ti", 1.8], ["RTX 4070", 1.65],
  ["RTX 4060 Ti", 1.32], ["RTX 4060", 1.12], ["RTX 3090", 1.9], ["RTX 3080 Ti", 1.8],
  ["RTX 3080", 1.7], ["RTX 3070 Ti", 1.42], ["RTX 3070", 1.3], ["RTX 3060 Ti", 1.2],
  ["RTX 3060", 1], ["RTX 3050", 0.72], ["RTX 2060 Super", 0.85], ["RTX 2060", 0.74],
  ["GTX 1660 Super", 0.68], ["GTX 1660 Ti", 0.72], ["GTX 1660", 0.64], ["GTX 1650", 0.43],
  ["RX 7900 XTX", 2.35], ["RX 7900 XT", 2.05], ["RX 7800 XT", 1.7], ["RX 7700 XT", 1.48],
  ["RX 7600 XT", 1.15], ["RX 7600", 1.08], ["RX 6950 XT", 1.9], ["RX 6900 XT", 1.78],
  ["RX 6800 XT", 1.62], ["RX 6800", 1.45], ["RX 6750 XT", 1.3], ["RX 6700 XT", 1.24],
  ["RX 6700", 1.12], ["RX 6650 XT", 1.08], ["RX 6600 XT", 1], ["RX 6600", 0.88],
  ["RX 5700 XT", 0.98], ["RX 5600 XT", 0.78], ["RX 580", 0.56], ["Arc A770", 1.02],
  ["Arc A750", 0.92], ["Arc B580", 1.2]
];

const CPU_FACTORS = [
  ["RYZEN 7 5800X3D", 1.2], ["RYZEN 7 5700X", 1.02], ["RYZEN 5 5600X", 1.05],
  ["RYZEN 5 5600", 1], ["RYZEN 5 5500", 0.88], ["RYZEN 5 3600", 0.84],
  ["RYZEN 5 2600", 0.7], ["RYZEN 5 1600", 0.62], ["RYZEN 5 7600", 1.25],
  ["RYZEN 5 7500F", 1.22], ["CORE I5-14600", 1.35], ["CORE I5-13600", 1.28],
  ["CORE I5-12400F", 1.08], ["CORE I5-12400", 1.08], ["CORE I5-11400F", 0.94],
  ["CORE I5-11400", 0.94], ["CORE I5-10400F", 0.84], ["CORE I5-10400", 0.84],
  ["CORE I7-12700", 1.2], ["CORE I7-10700", 1.02], ["CORE I3-12100", 0.94]
];

const GAME_BASELINES = [
  { label: "Fortnite", min: 95, max: 145, cpuLimit: 205 },
  { label: "CS2", min: 160, max: 235, cpuLimit: 300 },
  { label: "GTA V", min: 115, max: 170, cpuLimit: 190 },
  { label: "Warzone", min: 68, max: 105, cpuLimit: 145 }
];

function findFactor(hardware, factors) {
  const normalized = String(hardware || "").toLocaleUpperCase("en").replace(/\s+/g, " ").trim();
  const match = factors.find(([model]) => {
    const escaped = model.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^A-Z0-9])${escaped}(?=$|[^A-Z0-9])`).test(normalized);
  });
  return match?.[1] ?? null;
}

function readSpec(specs, key) {
  const entry = String(specs || "").split(";").map((part) => {
    const separator = part.indexOf(":");
    return separator < 0
      ? ["", ""]
      : [part.slice(0, separator).trim().toLocaleUpperCase("fr"), part.slice(separator + 1).trim()];
  }).find(([label]) => label === key);
  return entry?.[1] || "";
}

function blendBottlenecks(gpuFps, cpuFps) {
  return (gpuFps ** -6 + cpuFps ** -6) ** (-1 / 6);
}

export function estimateFps(specs) {
  const gpuFactor = findFactor(readSpec(specs, "GPU"), GPU_FACTORS);
  if (gpuFactor === null) return [];

  const cpuFactor = findFactor(readSpec(specs, "CPU"), CPU_FACTORS) ?? 0.82;
  return GAME_BASELINES.map((game) => {
    const lower = blendBottlenecks(game.min * gpuFactor, game.cpuLimit * cpuFactor) * 0.82;
    const upper = blendBottlenecks(game.max * gpuFactor, game.cpuLimit * cpuFactor) * 1.18;
    const lowFps = Math.max(1, Math.floor(lower / 5) * 5);
    const highFps = Math.max(lowFps + 5, Math.ceil(upper / 5) * 5);
    return { label: game.label, value: `${lowFps}–${highFps} FPS` };
  });
}
