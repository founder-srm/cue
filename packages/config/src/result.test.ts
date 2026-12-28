import { expect, test } from "bun:test";
import { err, ok } from "./result";

test("ok wraps a value", () => {
  expect(ok(5)).toEqual({ ok: true, value: 5 });
});

test("err wraps an error", () => {
  expect(err("bad")).toEqual({ ok: false, error: "bad" });
});
