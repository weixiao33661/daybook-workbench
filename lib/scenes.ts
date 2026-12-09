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

export function resolveSceneById(id: string | null, todayKey: string): NordicScene {
  if (id === "auto" && todayKey) {
    let hash = 0;
    for (let i = 0; i < todayKey.length; i++) {
      hash = (hash * 31 + todayKey.charCodeAt(i)) | 0;
    }
    return NORDIC_SCENES[Math.abs(hash) % NORDIC_SCENES.length];
  }
  return NORDIC_SCENES.find((s) => s.id === id) || NORDIC_SCENES[0];
}
