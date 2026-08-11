# Security Policy

## Privacy model

Useful Stuff is a static, client-side app. Tools run in the browser. Files and text you paste or upload are not sent to an application server by design.

Some tools make intentional third-party requests (for example, the speed test talks to Cloudflare’s edge). Those cases are limited to what the tool needs to function.

## Supported versions

Security fixes land on the default branch. There are no long-term versioned releases.

## Reporting a vulnerability

Please **do not** open a public issue for security problems.

Report privately via [GitHub Security Advisories](https://github.com/gautham-fyi/usefulstuff/security/advisories/new) on this repository (or the repo URL once published).

Include:

- A short description of the issue
- Steps to reproduce
- Impact (data exposure, XSS, dependency risk, etc.)
- Any suggested fix, if you have one

You should hear back within a few days. Please give us a reasonable window to fix and disclose before sharing publicly.
