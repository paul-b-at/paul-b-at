// Rewrites the stats block in README.md, between the stats markers.
// Public data only: private repos are filtered out here explicitly, so a
// token that can see private repos still produces public numbers.
//
//   GITHUB_TOKEN=... node tools/stats.mjs [--dry-run]

import { readFileSync, writeFileSync } from "node:fs";

const LOGIN = "paul-b-at";
const PROFILE_REPO = LOGIN; // this repo: left out of "last push" so the Action can't loop
const TOPIC = "portfolio"; // repos shown on paulbreburda.at
const README = new URL("../README.md", import.meta.url);
const START = "<!-- stats:start -->";
const END = "<!-- stats:end -->";

const ABOUT = [
  ["studying", "BSc AI, JKU Linz"],
  ["teaching", "Teaching assistant"],
  ["based in", "Vienna"],
  ["before", "Backend and automation"],
];

async function graphql(query, variables) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("GITHUB_TOKEN is not set");
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (!res.ok || body.errors) throw new Error(JSON.stringify(body.errors ?? body));
  return body.data;
}

const to = new Date();
const from = new Date(to);
from.setFullYear(from.getFullYear() - 1);

const data = await graphql(
  `query ($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      repositories(first: 100, privacy: PUBLIC, isFork: false, ownerAffiliations: OWNER) {
        nodes { name isPrivate pushedAt repositoryTopics(first: 20) { nodes { topic { name } } } }
      }
      contributionsCollection(from: $from, to: $to) {
        commitContributionsByRepository(maxRepositories: 100) {
          repository { isPrivate }
          contributions { totalCount }
        }
      }
    }
  }`,
  { login: LOGIN, from: from.toISOString(), to: to.toISOString() },
);

const repos = data.user.repositories.nodes.filter((r) => !r.isPrivate);
const projects = repos.filter((r) => r.repositoryTopics.nodes.some((t) => t.topic.name === TOPIC)).length;
const commits = data.user.contributionsCollection.commitContributionsByRepository
  .filter((c) => !c.repository.isPrivate)
  .reduce((sum, c) => sum + c.contributions.totalCount, 0);
const lastPush = repos
  .filter((r) => r.name !== PROFILE_REPO)
  .map((r) => r.pushedAt)
  .sort()
  .at(-1)
  ?.slice(0, 10);

const rows = [
  ...ABOUT,
  ["projects", `${projects} public`],
  ["commits", `${commits} in 12 months`],
  ["last push", lastPush ?? "-"],
];
const block = ["```text", ...rows.map(([k, v]) => `${k.padEnd(10)} ${v}`), "```"].join("\n");

const readme = readFileSync(README, "utf8");
const at = readme.indexOf(START);
const end = readme.indexOf(END);
if (at < 0 || end < at) throw new Error("stats markers not found in README.md");
const next = `${readme.slice(0, at + START.length)}\n${block}\n${readme.slice(end)}`;

if (process.argv.includes("--dry-run")) console.log(block);
else if (next !== readme) {
  writeFileSync(README, next);
  console.log("README.md updated");
} else console.log("No change");
