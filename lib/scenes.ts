export type NordicScene = {
  id: string;
  name: string;
  location: string;
  file: string;
  photographer: string;
  pexelsUrl: string;
  objectPosition: string;
  mood: "dusk" | "daylight" | "mist";
};

export type SceneRotateInterval = "30s" | "2m" | "10m" | "30m" | "daily";

export type SceneRotateOption = {
  value: SceneRotateInterval;
  label: string;
  shortLabel: string;
  ms: number | null;
};

export const SCENE_ROTATE_OPTIONS: SceneRotateOption[] = [
  { value: "30s", label: "每 30 秒", shortLabel: "30 秒", ms: 30_000 },
  { value: "2m", label: "每 2 分钟", shortLabel: "2 分钟", ms: 120_000 },
  { value: "10m", label: "每 10 分钟", shortLabel: "10 分钟", ms: 600_000 },
  { value: "30m", label: "每 30 分钟", shortLabel: "30 分钟", ms: 1_800_000 },
  { value: "daily", label: "每天切换", shortLabel: "每天", ms: null },
];

export const DEFAULT_SCENE_ID = "nordland-dusk";
export const DEFAULT_ROTATE_INTERVAL: SceneRotateInterval = "2m";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const NORDIC_SCENES: NordicScene[] = [
  {
    id: "nordland-dusk",
    name: "峡湾暮港",
    location: "挪威 · 诺尔兰",
    file: "nordland-dusk.jpg",
    photographer: "Saif OMAR SHAH",
    pexelsUrl: "https://www.pexels.com/photo/37989190/",
    objectPosition: "center 56%",
    mood: "dusk",
  },
  {
    id: "fjord-pier",
    name: "峡湾木桥",
    location: "挪威 · 海岸栈桥",
    file: "fjord-pier.jpg",
    photographer: "Raul Ling",
    pexelsUrl: "https://www.pexels.com/photo/29659088/",
    objectPosition: "center 58%",
    mood: "daylight",
  },
  {
    id: "misty-valley",
    name: "云雾木屋",
    location: "挪威 · 山谷草坪",
    file: "misty-valley.jpg",
    photographer: "Jedrzej Koralewski",
    pexelsUrl: "https://www.pexels.com/photo/27582249/",
    objectPosition: "center 48%",
    mood: "mist",
  },
  {
    id: "arctic-peaks",
    name: "雪峰冰湖",
    location: "北极圈 · 镜面峡湾",
    file: "arctic-peaks.jpg",
    photographer: "Raul Ling",
    pexelsUrl: "https://www.pexels.com/photo/29607048/",
    objectPosition: "center 45%",
    mood: "daylight",
  },
  {
    id: "nordic-forest",
    name: "松林秋湖",
    location: "北欧 · 针叶林湖畔",
    file: "nordic-forest.jpg",
    photographer: "TRAVEL BLOG",
    pexelsUrl: "https://www.pexels.com/photo/7030132/",
    objectPosition: "center 50%",
    mood: "mist",
  },
  {
    id: "svalbard-houses",
    name: "极地彩屋",
    location: "斯瓦尔巴 · 朗伊尔城",
    file: "svalbard-houses.jpg",
    photographer: "Francesco Ungaro",
    pexelsUrl: "https://www.pexels.com/photo/19968774/",
    objectPosition: "center 62%",
    mood: "dusk",
  },
];

export function sceneImageUrl(scene: NordicScene): string {
  return `${BASE_PATH}/scenes/${scene.file}`;
}

export function isValidRotateInterval(value: string | null): value is SceneRotateInterval {
  return SCENE_ROTATE_OPTIONS.some((opt) => opt.value === value);
}

export function getRotateOption(interval: SceneRotateInterval): SceneRotateOption {
  return SCENE_ROTATE_OPTIONS.find((opt) => opt.value === interval) || SCENE_ROTATE_OPTIONS[1];
}

export function sceneForDay(todayKey: string): NordicScene {
  if (!todayKey) return NORDIC_SCENES[0];
  let hash = 0;
  for (let i = 0; i < todayKey.length; i++) {
    hash = (hash * 31 + todayKey.charCodeAt(i)) | 0;
  }
  return NORDIC_SCENES[Math.abs(hash) % NORDIC_SCENES.length];
}

export function nextSceneAfter(currentId: string): NordicScene {
  const idx = NORDIC_SCENES.findIndex((s) => s.id === currentId);
  if (idx < 0) return NORDIC_SCENES[1 % NORDIC_SCENES.length];
  return NORDIC_SCENES[(idx + 1) % NORDIC_SCENES.length];
}

export function resolveSceneById(id: string | null, todayKey: string): NordicScene {
  if (id === "auto") return sceneForDay(todayKey);
  return NORDIC_SCENES.find((s) => s.id === id) || NORDIC_SCENES[0];
}
