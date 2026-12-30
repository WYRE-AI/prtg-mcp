# Changelog

All notable changes to this project will be documented in this file. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/).

Per-version release notes for tagged releases are published on the [GitHub Releases page](https://github.com/WYRE-AI/prtg-mcp/releases) - `semantic-release` generates them from commit history at release time.

## [Unreleased]

### Security

- Node HTTP startup now rejects missing or placeholder `CONDUIT_S2S_SECRET` values and unknown `AUTH_MODE` values. Local development can omit the secret with `MCP_ALLOW_INSECURE_DEV=1` on `127.0.0.1` only.

- Pinned both Dockerfile stages to `node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33`, replacing floating `node:26-alpine`, to fix CVE-2026-143945.
- Published GHCR container images are now signed keyless with Sigstore Cosign by digest on release (reusable release workflow `4c8ca03`); see README for `cosign verify` instructions.
- Bump vite to 7.3.8 (via vitest ^3.2.4) to fix CVE-2026-140097 / GHSA-p4f5-76q4-ffq7 in the dev server (WYREAI-2194).

### Changed

- **Node.js 22 is now the minimum supported version, and the Docker image runs on Node.js 26.** `engines.node` moves from `>=20.0.0` to `>=22.0.0`, both Dockerfile stages move from `node:20-alpine` to `node:26-alpine`, and CI now tests on Node 22.x and 26.x instead of 20.x and 22.x. Node 20 is no longer supported.

### Fixed

- **The HTTP transport no longer exits on a malformed request (WYREAI-741).** The request
  target was parsed against the client-supplied `Host` header, and a value that does not parse
  (or a target such as `//`) threw inside the request listener before authentication. The
  target is now parsed against a fixed base, so `Host` is no longer consulted, and a target
  that still cannot be parsed gets a `400` JSON response while the server keeps running.

### Added

- Initial v1 release: 15 read-only tools covering device/sensor status, monitoring data (channel measurement history), and alerts (sensors in an alarm state) against Paessler PRTG's REST API v2 - devices, groups, probes, sensors, sensor-status summaries, channels, and a version/connectivity check. Bearer API key + per-instance base URL authentication (PRTG has no shared hosted endpoint; every instance is self-hosted). See README's Scope section for the full list of deliberately excluded write/pause/resume/scan/acknowledge/discovery/administration endpoints.
