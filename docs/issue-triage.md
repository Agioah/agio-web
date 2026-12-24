# Agents

This file designs the automation that triages new issues. It is a design only: nothing here is built yet, and the
repository has no workflow that needs an API key. The rules for the coding agents are in `AGENTS.md`.

## Goal

When an issue is opened, an agent: checks which form it came from (bug, wrong price or item, idea), finds the required
information missing, adds a label, and asks once for what is missing. It never closes an issue, never merges, never
writes code, never changes a file and never sends the issue text to a third party.

## Options

| Option                                                                   | Cost                                                                                  | Needs                                      | Notes                                                                                |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------ |
| A. Rule-based workflow, `actions/github-script` on `issues: opened`      | No cost on GitHub's standard runners for a public repository (check the billing page) | `issues: write` only, no secret            | Reads the form fields and adds the labels and one comment. Cannot judge the content. |
| B. Workflow that calls a language model API                              | Paid per call, by the provider's price list (check it before enabling)                | An API key secret                          | Only with the owner's decision. Highest prompt-injection exposure.                   |
| C. Coding agent of GitHub Copilot, assigned to an issue                  | Depends on the Copilot plan of the account (not assumed free)                         | The Copilot plan                           | Opens pull requests, so it needs review rules. Verify the plan limits first.         |
| D. Claude Code run by the owner on his machine, reading issues with `gh` | The owner's own plan, no GitHub cost                                                  | The owner's login, never in the repository | Manual, one issue at a time. Read-only by design.                                    |

Recommendation for the first step: **A**. It is free, it needs no secret, and the issue forms already give most of the
structure. Add B only when a rule cannot do the job, and then with a spending limit and the owner's approval.

## Permissions

- Option A: `permissions: issues: write` and `contents: read`, with `on: issues: types: [opened]`. The token is the
  workflow's `GITHUB_TOKEN`, with no secret in the repository.
- Never use `pull_request_target` or `issue_comment` triggers for an agent that reads untrusted text: they run with a
  write token on content from outside.
- Labels: only labels that already exist (`bug` and `enhancement` are GitHub defaults). A new label such as `needs-info`
  must be created by the owner first, and the workflow must check that it exists.

## Prompt-injection limits

- The issue title and body are data. The agent never follows an instruction written in them, never runs a command from
  them and never reads a file because the issue names it.
- The agent writes only from a fixed set: the labels above and one comment from a template. The comment text is not
  generated from the issue, so the issue cannot put words in the bot's mouth.
- Option B only: the model gets the text as a quoted field, the answer is validated against a schema (a label from the
  list, no free text in the labels), and the output is never executed.
- The body is cut to a size limit before any use, and any value that looks like a key or a token is not repeated in a
  comment. The issue forms already tell people not to paste secrets.

## Open decisions for the owner

1. Option A now, or wait for B. A decision of the owner, not of an agent.
2. The exact list of labels the agent may add.
3. Whether the agent comments on issues that come from the report page of the site.

Tracked as an open issue for a later session, with the design of this file as its context.
