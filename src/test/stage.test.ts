import { describe, expect, it } from "vitest";
import { moveBetween } from "@/components/stage";

describe("moveBetween", () => {
  it("follows the bar from left to right", () => {
    expect(moveBetween("home", "you")).toBe("tab-on");
    expect(moveBetween("you", "home")).toBe("tab-back");
    expect(moveBetween("home", "mine")).toBe("tab-on");
    expect(moveBetween("mine", "progress")).toBe("tab-on");
    expect(moveBetween("you", "progress")).toBe("tab-back");
  });

  it("brings practice and adding up from the bottom, and takes them back down", () => {
    expect(moveBetween("home", "practice")).toBe("up");
    expect(moveBetween("practice", "mine")).toBe("down");
    expect(moveBetween("you", "add")).toBe("up");
    expect(moveBetween("add", "home")).toBe("down");
  });

  it("goes deeper to the left and back to the right", () => {
    expect(moveBetween("add", "bundle")).toBe("on");
    expect(moveBetween("bundle", "add")).toBe("back");
    expect(moveBetween("you", "backup")).toBe("on");
    expect(moveBetween("backup", "you")).toBe("back");
    expect(moveBetween("you", "impact")).toBe("on");
    expect(moveBetween("impact", "you")).toBe("back");
  });

  it("only moves the words between two goes", () => {
    expect(moveBetween("practice", "practice")).toBe("next");
    expect(moveBetween("home", "home")).toBe("front");
  });
});
