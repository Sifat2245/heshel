import { recipeCuisines } from "./recipe-cuisines";

export const feedPostTypes = [
  { value: "", label: "All posts" },
  { value: "RECIPE", label: "Recipes" },
  { value: "CASUAL", label: "Stories and photos" },
  { value: "POLL", label: "Polls" },
  { value: "REPOST", label: "Shared posts" },
];

export const feedSources = [
  { value: "", label: "All sources" },
  { value: "FOLLOWING", label: "Friends and following" },
  { value: "GROUPS", label: "Your groups" },
];

export const feedCookingTimes = [
  { value: "", label: "Any time" },
  { value: "15", label: "15 min or less" },
  { value: "30", label: "30 min or less" },
  { value: "60", label: "60 min or less" },
  { value: "120", label: "2 hours or less" },
];

export const emptyFeedFilters = {
  type: "",
  filter: "",
  cuisine: "",
  maxTime: "",
  tag: "",
};

export type FeedFilters = typeof emptyFeedFilters;

export const feedFilterKeys = Object.keys(emptyFeedFilters) as (keyof FeedFilters)[];

export function readFeedFilters(params: URLSearchParams): FeedFilters {
  const source = params.get("filter")?.toUpperCase();
  const savedType = params.get("type")?.toUpperCase();
  const time = params.get("maxTime") ?? "";
  const savedCuisine = params.get("cuisine")?.trim().slice(0, 80) ?? "";
  const cuisine = recipeCuisines.find(({ value }) => value.toLowerCase() === savedCuisine.toLowerCase())?.value ?? savedCuisine;
  const maxTime = feedCookingTimes.some(({ value }) => time === value) ? time : "";
  return {
    type: cuisine || maxTime || source === "RECIPES"
      ? "RECIPE"
      : feedPostTypes.find(({ value }) => value === savedType)?.value ?? "",
    filter: source === "FRIENDS"
      ? "FOLLOWING"
      : feedSources.find(({ value }) => value === source)?.value ?? "",
    cuisine,
    maxTime,
    tag: params.get("tag")?.trim().replace(/^#+/, "").trim().slice(0, 64) ?? "",
  };
}
