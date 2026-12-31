import { describe, expect, it } from "vitest";
import { soundsInDanger, topicFor } from "../lib/picks";

describe("The app’s own verses for a feeling", () => {
  it("shows a real person to call when someone may be in danger", () => {
    for (const words of [
      "I don't want to be here",
      "I’m thinking about ending my life",
      "ending it all",
      "I want to take my own life",
      "i wish i was dead",
      "I wish I had never been born",
      "I don’t want to exist anymore",
      "i just want to die",
      "I'd rather be dead",
      "thinking of killing myself",
      "I keep cutting myself",
      "life isn't worth living",
      "everyone is better off without me",
      "I can't go on",
      "im tired of living",
      "suicidal",
    ]) {
      expect(soundsInDanger(words), words).toBe(true);
      expect(topicFor(words), words).toBeUndefined();
    }
  });
  it("finds verses for ordinary worries", () => {
    for (const words of [
      "starting a new job",
      "my grandma died",
      "I lost my dad",
      "I feel alone",
      "I keep losing my temper",
      "ending a relationship",
      "I am worried about my exam",
      "waiting for an answer",
    ]) {
      expect(soundsInDanger(words), words).toBe(false);
      expect(topicFor(words), words).toBeDefined();
    }
  });
});
