import {
  checkAnswers, err, fieldsFor, ok,
  type Answers, type Audience, type EventConfig, type Issue, type Result,
} from "@cue/config";

export type Entry = {
  kind: "solo" | "team";
  members: { audience: Audience; answers: Record<string, unknown> }[];
  teamAnswers: Record<string, unknown>;
};

export type CheckedEntry = {
  kind: "solo" | "team";
  audience: Audience;
  members: { identityKey: string; answers: Answers }[];
  teamAnswers: Answers;
};

const IDENTITY_FIELD = { srm: "ra", external: "email" } as const;

export function checkEntry(config: EventConfig, entry: Entry): Result<CheckedEntry, Issue[]> {
  const issues: Issue[] = [];
  const add = (path: string, code: string, message: string) => {
    issues.push({ path, code, message });
  };
  const { participation } = config;

  if (participation.type !== "both" && participation.type !== entry.kind) {
    add("kind", "kind_not_allowed", `This event does not take ${entry.kind} entries`);
  } else if (entry.kind === "solo") {
    if (entry.members.length !== 1) add("members", "team_size", "A solo entry has exactly one member");
  } else if (participation.type !== "solo") {
    const { min, max } = participation;
    if (entry.members.length < min || entry.members.length > max) {
      add("members", "team_size", `A team has ${min} to ${max} members`);
    }
  }

  const audience = entry.members[0]?.audience;
  if (audience === undefined) return err(issues);
  if (entry.members.some((member) => member.audience !== audience)) {
    add("members", "mixed_team", "A team is all SRM or all external");
  }

  const members: CheckedEntry["members"] = [];
  const seen = new Set<string>();
  entry.members.forEach((member, index) => {
    const path = `members[${index}]`;
    if (!config.audience.includes(member.audience)) {
      add(`${path}.audience`, "audience_not_allowed", `This event is not open to ${member.audience} members`);
      return;
    }
    const checked = checkAnswers(fieldsFor(config, "member", member.audience), member.answers, `${path}.answers`);
    if (!checked.ok) {
      issues.push(...checked.error);
      return;
    }
    const field = IDENTITY_FIELD[member.audience];
    const identityKey = String(checked.value[field]);
    if (seen.has(identityKey)) add(`${path}.answers.${field}`, "duplicate_member", "This person is already in the team");
    seen.add(identityKey);
    members.push({ identityKey, answers: checked.value });
  });

  const teamFields = entry.kind === "team" ? fieldsFor(config, "team", audience) : [];
  const team = checkAnswers(teamFields, entry.teamAnswers, "teamAnswers");
  if (!team.ok) issues.push(...team.error);
  if (issues.length > 0 || !team.ok) return err(issues);
  return ok({ kind: entry.kind, audience, members, teamAnswers: team.value });
}
