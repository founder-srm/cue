import { expect, test } from "bun:test";
import { CONFIG_SCHEMA_VERSION } from "@cue/config";
import { ENGINE_CONFIG_SCHEMA_VERSION } from "./index";

test("engine reads the schema version from @cue/config", () => {
  expect(ENGINE_CONFIG_SCHEMA_VERSION).toBe(CONFIG_SCHEMA_VERSION);
});
