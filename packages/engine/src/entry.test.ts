import { describe, expect, test } from "bun:test";
import { PRESETS, type EventConfig, type FormField } from "@cue/config";
import { sampleEvent } from "@cue/config/testing";
import { checkEntry, type Entry } from "./entry";

const idea: FormField = { key: "idea", label: "Project idea", type: "textarea", scope: "team" };
const both = sampleEvent({
  participation: { type: "both", min: 2, max: 3 },
  audience: ["srm", "external"],
  fields: [PRESETS.name, PRESETS.ra, PRESETS.email, idea],
});
const soloOnly: EventConfig = { ...both, participation: { type: "solo" } };
const teamOnly: EventConfig = { ...both, participation: { type: "team", min: 2, max: 3 } };
const srmOnly: EventConfig = { ...both, audience: ["srm"] };

type Member = Entry["members"][number];
const srm = (n: number): Member => ({
  audience: "srm",
  answers: { name: "Asha", ra: `RA251100301000${n}`, email: `asha${n}@example.com` },
});
const external = (n: number): Member => ({
  audience: "external",
  answers: { name: "Ravi", email: `Ravi${n}@Example.com` },
});
const solo = (member: Member, teamAnswers = {}): Entry => ({ kind: "solo", members: [member], teamAnswers });
const team = (...members: Member[]): Entry => ({ kind: "team", members, teamAnswers: { idea: "An app" } });

/** Every problem with an entry, as "path:code". */
function problems(config: EventConfig, entry: Entry): string[] {
  const checked = checkEntry(config, entry);
  return checked.ok ? [] : checked.error.map((issue) => `${issue.path}:${issue.code}`);
}

describe("valid entries", () => {
  test("a solo entry", () => {
    expect(checkEntry(both, solo(srm(1)))).toEqual({
      ok: true,
      value: {
        kind: "solo",
        audience: "srm",
        members: [{ identityKey: "RA2511003010001", answers: srm(1).answers as Record<string, string> }],
        teamAnswers: {},
      },
    });
  });

  test("an SRM team, identified by RA number", () => {
    const checked = checkEntry(both, team(srm(1), srm(2)));
    expect(checked).toMatchObject({
      ok: true,
      value: {
        audience: "srm",
        members: [{ identityKey: "RA2511003010001" }, { identityKey: "RA2511003010002" }],
        teamAnswers: { idea: "An app" },
      },
    });
  });

  test("an external team, identified by cleaned email", () => {
    expect(checkEntry(both, team(external(1), external(2)))).toMatchObject({
      ok: true,
      value: {
        audience: "external",
        members: [{ identityKey: "ravi1@example.com" }, { identityKey: "ravi2@example.com" }],
      },
    });
  });
});

describe("size and kind", () => {
  test("a team has the event's minimum to maximum members", () => {
    expect(problems(both, team(srm(1)))).toEqual(["members:team_size"]);
    expect(problems(both, team(srm(1), srm(2)))).toEqual([]);
    expect(problems(both, team(srm(1), srm(2), srm(3)))).toEqual([]);
    expect(problems(both, team(srm(1), srm(2), srm(3), srm(4)))).toEqual(["members:team_size"]);
  });

  test("a solo entry has exactly one member", () => {
    expect(problems(both, { kind: "solo", members: [srm(1), srm(2)], teamAnswers: {} })).toEqual(["members:team_size"]);
  });

  test("an empty member list is a problem, not a crash", () => {
    expect(problems(both, team())).toEqual(["members:team_size"]);
    expect(problems(both, { kind: "solo", members: [], teamAnswers: {} })).toEqual(["members:team_size"]);
  });

  test("the event decides between solo and team entries", () => {
    expect(problems(soloOnly, solo(srm(1)))).toEqual([]);
    expect(problems(soloOnly, team(srm(1), srm(2)))).toEqual(["kind:kind_not_allowed"]);
    expect(problems(teamOnly, team(srm(1), srm(2)))).toEqual([]);
    expect(problems(teamOnly, solo(srm(1)))).toEqual(["kind:kind_not_allowed"]);
  });
});

describe("who is in it", () => {
  test("a team never mixes SRM and external members", () => {
    expect(problems(both, team(srm(1), external(1)))).toEqual(["members:mixed_team"]);
  });

  test("the event must be open to every member", () => {
    expect(problems(srmOnly, team(external(1), external(2)))).toEqual([
      "members[0].audience:audience_not_allowed",
      "members[1].audience:audience_not_allowed",
    ]);
  });

  test("the same person cannot be in a team twice", () => {
    const again: Member = { ...srm(2), answers: { ...srm(2).answers, ra: "ra2511003010001" } };
    expect(problems(both, team(srm(1), again))).toEqual(["members[1].answers.ra:duplicate_member"]);
    expect(problems(both, team(external(1), external(1)))).toEqual(["members[1].answers.email:duplicate_member"]);
  });
});

describe("answers", () => {
  test("a problem says whose answer is wrong", () => {
    const bad: Member = { ...srm(2), answers: { ...srm(2).answers, ra: "RA1" } };
    expect(problems(both, team(srm(1), bad))).toEqual(["members[1].answers.ra:custom"]);
  });

  test("a team must answer the team questions", () => {
    expect(problems(both, { ...team(srm(1), srm(2)), teamAnswers: {} })).toEqual(["teamAnswers.idea:invalid_type"]);
  });

  test("a solo entrant is not asked team questions", () => {
    expect(problems(both, solo(srm(1), { idea: "An app" }))).toEqual(["teamAnswers:unrecognized_keys"]);
  });
});
