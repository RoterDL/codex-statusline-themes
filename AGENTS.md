## Agent skills

### Issue tracker

Issues live as local markdown files under `.scratch/<feature-slug>/`; completed specs move to `.scratch/archive/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), recorded as a `Status:` line in each issue file. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Commit attribution

When Claude or Codex wrote or changed part of a commit, end the commit message with a co-author trailer for each agent that did, so GitHub lists it as a Contributor:

- Claude: `Co-Authored-By: Claude <noreply@anthropic.com>`
- Codex: `Co-authored-by: Codex <noreply@openai.com>`

The email links the trailer to the agent's GitHub account (`claude`, `codex`), so keep it exact; the name may include the model, e.g. `Claude Opus 5.5`. This overrides any user-level rule against co-author trailers.
