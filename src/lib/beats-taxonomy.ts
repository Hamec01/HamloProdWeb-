export const BEAT_GENRES = ["boombap", "rap", "trap", "drill", "another"] as const;

export type BeatGenre = (typeof BEAT_GENRES)[number];

export const BEAT_SUBSTYLES: Record<BeatGenre, string[]> = {
  boombap: ["Classic", "Underground", "Jazzy", "Lo-Fi"],
  rap: ["Classic", "Storytelling", "Punchy", "Melodic"],
  trap: ["Dark", "Melodic", "Rage", "Experimental"],
  drill: ["UK Drill", "NY Drill", "Dark", "Melodic"],
  another: ["Phonk", "Cloud", "Ambient", "Hybrid"],
};

export const BEAT_MOODS = ["Sad", "Happy", "Angry", "Subtle", "Relaxed"] as const;

const MOOD_LABELS: Record<string, { ru: string; en: string }> = {
  Sad: { ru: "Грустный", en: "Sad" },
  Happy: { ru: "Весёлый", en: "Happy" },
  Angry: { ru: "Злой", en: "Angry" },
  Subtle: { ru: "Ненавязчивый", en: "Subtle" },
  Relaxed: { ru: "Расслабленный", en: "Relaxed" },
  // Previously saved categories retain their meaning when opened or displayed.
  Melancholic: { ru: "Меланхоличный", en: "Melancholic" },
  Nostalgic: { ru: "Ностальгический", en: "Nostalgic" },
  Calm: { ru: "Спокойный", en: "Calm" },
  Dreamy: { ru: "Мечтательный", en: "Dreamy" },
  Romantic: { ru: "Романтичный", en: "Romantic" },
  Energetic: { ru: "Энергичный", en: "Energetic" },
  Uplifting: { ru: "Воодушевляющий", en: "Uplifting" },
  Aggressive: { ru: "Агрессивный", en: "Aggressive" },
};

export function getMoodLabel(mood: string, locale: "ru" | "en") {
  const normalize = (value: string) => value.trim().toLocaleLowerCase("ru-RU").replaceAll("ё", "е");
  const value = normalize(mood);
  const labels = Object.values(MOOD_LABELS).find((entry) => normalize(entry.en) === value || normalize(entry.ru) === value);
  return labels?.[locale] ?? mood;
}

export type BeatMood = (typeof BEAT_MOODS)[number];

export function getGenreLabel(genre: BeatGenre, locale: "ru" | "en") {
  const labels: Record<BeatGenre, { ru: string; en: string }> = {
    boombap: { ru: "BoomBap", en: "BoomBap" },
    rap: { ru: "Rap", en: "Rap" },
    trap: { ru: "Trap", en: "Trap" },
    drill: { ru: "Drill", en: "Drill" },
    another: { ru: "Another", en: "Another" },
  };

  return labels[genre][locale];
}

export function inferGenreFromMoodText(mood: string): BeatGenre {
  const value = mood.toLowerCase();

  if (value.includes("boom bap") || value.includes("boombap") || value.includes("bap")) {
    return "boombap";
  }
  if (value.includes("drill")) {
    return "drill";
  }
  if (value.includes("trap")) {
    return "trap";
  }
  if (value.includes("rap")) {
    return "rap";
  }

  return "another";
}

export function getDefaultSubstyle(genre: BeatGenre): string {
  return BEAT_SUBSTYLES[genre][0] ?? "Hybrid";
}
