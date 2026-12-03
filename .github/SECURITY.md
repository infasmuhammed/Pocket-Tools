# Security policy

Pocket Tools runs entirely in the browser and has no backend that stores user data, but security bugs still matter: for example, a way to run script through a tool's input, a weakness in PDF password protection, or a service worker that serves stale or wrong files.

## Reporting a vulnerability

Please **don't open a public issue** for security problems.

Report it privately through GitHub: go to the [Security tab](https://github.com/infasmuhammed/Pocket-Tools/security) and choose **Report a vulnerability**.

Please include:

- the tool and browser affected
- steps to reproduce, with a made-up example input (never real private files)
- what an attacker could do with it

You'll get a reply within a few days. Fixes ship to pockettools.in as soon as they're merged.

## Supported versions

Only the live site, [pockettools.in](https://pockettools.in), and the `main` branch are supported. Installed apps update themselves on their next reload.
