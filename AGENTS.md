# Working on Horsemen

Read the top of [PROGRESS.md](PROGRESS.md) first. [VISION.md](VISION.md),
[USAGE.md](USAGE.md), and [ANATOMY.md](ANATOMY.md) hold direction, features,
and the system map. Keep them current with the [Horsemen skill](horsemen/SKILL.md).

- This repository is public. Use fictional data in examples, fixtures, and
  tests. Never copy private records, account details, or private histories.
- Add a failing test before a fix. Run the verification command in
  [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request.
- Keep `horsemen/SKILL.md` under 2,500 bytes. The skill folder holds
  instructions and `check.sh` only; code belongs in `horsemen_core/`.
- Do not deploy the Worker, publish a release, or install the skill globally
  unless the owner asks. A passing build is not a release.
