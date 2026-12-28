import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { toIssues } from "./issues";

function issuesOf(schema: z.ZodType, input: unknown, base?: string) {
  const parsed = schema.safeParse(input);
  if (parsed.success) throw new Error("Expected the input to be refused");
  return toIssues(parsed.error, base);
}

const pathsOf = (...args: Parameters<typeof issuesOf>) => issuesOf(...args).map((issue) => issue.path);

describe("paths", () => {
  const form = z.object({ fields: z.array(z.object({ key: z.string() })) });
  const badKey = { fields: [{ key: "a" }, { key: "b" }, { key: 3 }] };

  test("a problem at the top level has an empty path", () => {
    expect(pathsOf(z.string(), 5)).toEqual([""]);
  });

  test("a problem inside an object", () => {
    expect(pathsOf(z.object({ event: z.object({ start: z.string() }) }), { event: {} })).toEqual(["event.start"]);
  });

  test("a problem inside a list", () => {
    expect(pathsOf(form, badKey)).toEqual(["fields[2].key"]);
  });

  test("the base goes in front", () => {
    expect(pathsOf(z.string(), 5, "members[0].answers")).toEqual(["members[0].answers"]);
    expect(pathsOf(z.object({ ra: z.string() }), {}, "members[0].answers")).toEqual(["members[0].answers.ra"]);
    expect(pathsOf(z.array(z.string()), [5], "members")).toEqual(["members[0]"]);
  });
});

describe("codes", () => {
  const refuse = (params?: Record<string, unknown>) =>
    z.string().superRefine((_, ctx) => {
      ctx.addIssue({ code: "custom", message: "No", params });
    });

  test("Zod's own code is kept", () => {
    expect(issuesOf(z.string(), 5)[0]?.code).toBe("invalid_type");
  });

  test("a custom rule can name its code", () => {
    expect(issuesOf(refuse({ code: "date_order" }), "x")).toEqual([{ path: "", code: "date_order", message: "No" }]);
  });

  test("a custom rule without a name is custom", () => {
    expect(issuesOf(refuse(), "x")).toEqual([{ path: "", code: "custom", message: "No" }]);
  });
});
