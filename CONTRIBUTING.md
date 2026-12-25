# Contributing

Report a bug with the smallest synthetic input that reproduces it, the cutoff, expected result and actual result. Do not attach real exports, credentials, registration numbers or screenshots of personal information.

For a code change, work in a fork or branch. Add a failing case under `test/` for the business rule. Edit the source under `src/`, then run `node build.mjs` and `node --test`. Include the regenerated dashboard with the change. Verify a phone-size viewport and a desktop view, an invalid import and a CSV download. Explain changes to counting rules in DATA.md.

Useful improvements include a cancellation history for sales, historical job statuses and translated interface labels. Discuss schema changes before implementation so existing imports remain usable.

Contributions should be meaningful, reviewable and compatible with the MIT licence. Disclose any AI assistance and check the resulting behaviour yourself.
