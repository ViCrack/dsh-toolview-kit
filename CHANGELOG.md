# Changelog

## 0.3.10 - 2026-12-30

- `ops_bash` results whose output was spilled no longer lose their exit code: `parseExit` now reads `meta.opsShell.exitCode` before falling back to the trailing `[exit code: N]` marker, so non-zero spilled runs show as Failed instead of green Done.

## 0.3.9 - 2026-12-30

- Failures that dsh-ops settles as normal results (`isError: false`, outcome in `meta.opsOutcome`) are no longer shown as green Done: `statusOf` now marks `opsOutcome.error`, failing statuses, non-zero `failed` counters, and `meta.stopped: true` as Failed.

## 0.3.8 - 2026-12-04

- `ops_bash` calls that pass `script_path` instead of `command` no longer render as a bare `Tool call`: the collapsed row shows the script path and the body has a `Script` block.
- Added `scriptKeys` to the map schema so a shell-family card can name its script argument.

## 0.3.7 - 2026-12-03

- Mapped the last five JumpServer tools, so `list_jobs`, `list_assets`, `get_status`, `upload_file` and `download_file` stop falling back to raw JSON; both the plain and the `-prod` servers are covered.
- Added the `mcp-data` card family: top-level scalars become labelled fields, arrays become one row per item (`ip  hostname  …`), and the collapsed row summarises the count instead of printing the object.
- `upload_file` and `download_file` reuse `mcp-receipt`: the local path and target assets sit in the collapsed row, per-asset results in the body.
- 32 tool names in total.

## 0.3.6 - 2026-12-03

- Registered a card for `mcp__jumpserver__get_command_result` and `mcp__jumpserver-prod__get_command_result`; they used to fall back to raw JSON because the keyed toolview slot has no wildcard and the map did not list them.
- Added the `mcp-receipt` card family: it unwraps the polled receipt, shows the `job_id` in the collapsed row while the poll is running, and keeps the per-asset sections.
- Added `jobKeys` to the map schema so a receipt tool can name its job-id argument.

## 0.3.5 - 2026-12-01

- Dropped a note under the screenshots that explained the images had their paths blanked.

## 0.3.4 - 2026-12-01

- Removed an FAQ entry about patching the DSH client bundle; the README now covers installation and usage only.

## 0.3.3 - 2026-12-01

- Put the npm install command first in the README and dropped the note that said the package was not published yet.
- Restored the npm version badge.

## 0.3.2 - 2026-12-01

- Added `assets/` screenshots of the shell card and the `ops_edit_file` Diff card, plus a `screenshots.json` manifest that plugin storefronts read.
- Declared optional `dsh.catalog` metadata (category, bilingual summary, capability tags) so catalogs can list the plugin without scraping.
- Fixed a doubled `github.com` prefix in the README clone URL.

## 0.3.1 - 2026-12-01

- Refined the public README with direct installation steps, clearer coverage, configuration, limits, and troubleshooting.

## 0.3.0 - 2026-11-30

- Renamed the package and repository to `dsh-toolview-kit` for shell, file, and MCP cards.
- Added a readable themed Diff card for `ops_edit_file` and other `file-write` tools.
- Added `expectedRevision` metadata and documented the Windows `mtime` limitation of `ops_edit_file`.

## 0.2.0 - 2026-11-30

- Rendered JumpServer MCP receipts as readable host output instead of raw JSON.
- Added per-host output, job/state metadata, and exit-code extraction for remote command results.
- Switched card surfaces, borders, text, status colors, and code font to DSH `--dsw-*` theme tokens so dark skins apply automatically.
- Added regression coverage for single-host and multi-host JumpServer receipts and host theme token usage.

## 0.1.1 - 2026-11-30

- Added `npm run verify` for profile dependency, bundle, junction, and payload checks.
- Documented local installation verification and clarified that the verifier is read-only.

## 0.1.0 - 2026-11-30

- Initial data-driven DSH toolview plugin.
- Added readable shell cards for `ops_bash` and JumpServer command tools.
- Added file-read and file-write cards for the complete dsh-ops file-tool set.
- Added local build, loader, mapping, and registration tests.
