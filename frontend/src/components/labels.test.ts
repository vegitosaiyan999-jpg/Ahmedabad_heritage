import {
  categoryLabel,
  difficultyLabel,
  formatBytes,
  formatDuration,
  formatTime,
  pick,
  statusLabel,
} from "./labels";

// A translation function that returns the key itself, so we can assert the
// enum→string mapping without depending on the real string tables.
const t = (key: string) => key;

describe("formatBytes", () => {
  it("formats zero", () => expect(formatBytes(0)).toBe("0 B"));
  it("formats sub-kilobyte", () => expect(formatBytes(512)).toBe("512 B"));
  it("formats kilobytes", () => expect(formatBytes(1024)).toBe("1 KB"));
  it("formats megabytes", () => expect(formatBytes(1048576)).toBe("1.0 MB"));
  it("formats fractional megabytes", () => expect(formatBytes(1572864)).toBe("1.5 MB"));
});

describe("formatDuration", () => {
  it("returns empty string for null", () => expect(formatDuration(null, "min")).toBe(""));
  it("formats minutes under an hour", () => expect(formatDuration(45, "min")).toBe("45 min"));
  it("formats exactly one hour", () => expect(formatDuration(60, "min")).toBe("1 h"));
  it("formats hours and minutes", () => expect(formatDuration(90, "min")).toBe("1 h 30 min"));
  it("formats whole hours", () => expect(formatDuration(120, "min")).toBe("2 h"));
});

describe("formatTime", () => {
  it("formats zero", () => expect(formatTime(0)).toBe("0:00"));
  it("pads seconds", () => expect(formatTime(65)).toBe("1:05"));
  it("pads single-digit seconds", () => expect(formatTime(5)).toBe("0:05"));
  it("treats negative as zero", () => expect(formatTime(-5)).toBe("0:00"));
  it("treats NaN as zero", () => expect(formatTime(NaN)).toBe("0:00"));
  it("handles long durations", () => expect(formatTime(3661)).toBe("61:01"));
});

describe("pick", () => {
  it("picks the Gujarati value for gu", () => expect(pick("gu", "en", "gu")).toBe("gu"));
  it("picks the English value for en", () => expect(pick("en", "en", "gu")).toBe("en"));
});

describe("categoryLabel", () => {
  it("maps every known category", () => {
    expect(categoryLabel(t, "architecture")).toBe("categoryArchitecture");
    expect(categoryLabel(t, "religious")).toBe("categoryReligious");
    expect(categoryLabel(t, "freedom-movement")).toBe("categoryFreedomMovement");
    expect(categoryLabel(t, "urban-heritage")).toBe("categoryUrbanHeritage");
    expect(categoryLabel(t, "mixed")).toBe("categoryMixed");
  });
  it("falls back to the raw value for unknown categories", () =>
    expect(categoryLabel(t, "weird")).toBe("weird"));
});

describe("difficultyLabel", () => {
  it("maps moderate", () => expect(difficultyLabel(t, "moderate")).toBe("difficultyModerate"));
  it("maps easy", () => expect(difficultyLabel(t, "easy")).toBe("difficultyEasy"));
  it("defaults unknown values to easy", () =>
    expect(difficultyLabel(t, "x")).toBe("difficultyEasy"));
});

describe("statusLabel", () => {
  it("maps every publication status", () => {
    expect(statusLabel(t, "draft")).toBe("adminStatusDraft");
    expect(statusLabel(t, "needs_content_review")).toBe("adminStatusContentReview");
    expect(statusLabel(t, "needs_gujarati_review")).toBe("adminStatusGujaratiReview");
    expect(statusLabel(t, "needs_audio_recording")).toBe("adminStatusAudioRecording");
    expect(statusLabel(t, "needs_route_verification")).toBe("adminStatusRouteVerification");
    expect(statusLabel(t, "published")).toBe("adminStatusPublished");
  });
  it("falls back to the raw value for unknown statuses", () =>
    expect(statusLabel(t, "odd")).toBe("odd"));
});