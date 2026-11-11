import {
  GameMapType,
  listedMaps,
  maps,
} from "@openfront/engine-api/game/GameTypes";
import { describe, expect, test } from "vitest";

describe("listedMaps", () => {
  test("leaves out the hidden tutorial map", () => {
    expect(maps.find((m) => m.type === GameMapType.Tutorial)?.hidden).toBe(
      true,
    );
    expect(listedMaps.some((m) => m.type === GameMapType.Tutorial)).toBe(false);
  });

  test("lists only the bundled maps", () => {
    const bundledTypes = new Set([
      GameMapType.Europe,
      GameMapType.NorthAmerica,
      GameMapType.World4000,
    ]);
    expect(listedMaps).toEqual(
      maps.filter((map) => !map.hidden && bundledTypes.has(map.type)),
    );
  });
});
