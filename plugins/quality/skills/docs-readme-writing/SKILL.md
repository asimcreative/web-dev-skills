---
name: docs-readme-writing
description: Writes or rewrites a README that lets a new person understand, install and use a project in minutes, with commands tested on a clean machine, real example output and honest requirements. Use when a repository has no README, the README is outdated or full of placeholders, people keep asking the same setup questions, before publishing an open-source package, or when handing a project over. Covers libraries, apps, CLI tools and WordPress plugins.
license: MIT
---

# Write a README that helps people start

A README fails when the first command does not work, or when the reader cannot tell within ten seconds what the project is for. Write it for one specific reader, and run every command in it.

## 1. Know the reader and the project

Decide who reads it first:

- **A library or package:** a developer deciding whether to use it. They need what it does, one example, and install steps.
- **An application:** a developer joining the team. They need to run it locally, test it and understand how it deploys.
- **A CLI tool:** a user. They need install, the most common commands and real output.
- **A WordPress plugin for the directory:** `readme.txt` has its own required format. Follow the directory's guidelines and keep the GitHub README short.

Read the code, manifests and CI to collect facts: versions, extensions, environment variables, commands, ports. Facts come from the project, not from memory or from the old README.

## 2. Structure

Use only the sections the reader needs, in this order:

1. **Name and one sentence** saying what it does and for whom. No slogans.
2. **Short example or screenshot** showing the result.
3. **Requirements** with versions: PHP, Node, database, extensions, operating system limits.
4. **Install** as copyable commands.
5. **Usage** with the two or three most common tasks and their real output.
6. **Configuration:** every environment variable or option, its default, and whether it is required. A table works well.
7. **Development:** run tests, linters, build. For apps: seed data, test accounts, queues and schedulers.
8. **Deployment** for apps, or a link to the deploy document.
9. **Troubleshooting:** the real errors people hit, with the fix.
10. **Contributing, license, contact.**

For an application, a section "How it works" with the main parts and data flow in a few lines helps more than a long folder listing.

## 3. Writing rules

- Every command in a code block with the right language, and nothing in the block that is not typed (no `$` prompts if people copy the block).
- Show output in a separate `text` block, copied from a real run, shortened if needed.
- Put placeholders in capitals and explain them: `YOUR_API_KEY`. Never real keys, internal hostnames or customer names.
- State limits honestly: "Not tested on Windows", "MySQL only".
- Link to deeper documents instead of putting everything in the README.
- Keep badges to the few that carry information: CI status, version, license.
- Use short sentences. Many readers do not have English as a first language.

## 4. Test it on a clean machine

This is the step that makes the README worth having.

```bash
docker run --rm -it -v "$PWD":/src:ro php:8.4-cli bash
```

Inside a fresh container or a new user account, copy the project, then follow the README literally, command by command. Do not use knowledge that is not written down. Every place where you had to guess, install something extra or fix an error is a missing line. Repeat until it works from start to finish.

For apps, also check that the test command and the build command in the README match the ones CI runs.

## 5. Keep it true

- Add a CI step that runs the documented install and test commands, or extract them from the README, so drift becomes a red build.
- Update the README in the same pull request as the change that makes it wrong: new env variable, new version requirement, renamed command.
- Put the date or version that the README was last checked against near the requirements only if the project changes fast.

## 6. Common problems to fix in an existing README

- Template text from a generator (Laravel's default README, "Getting Started with Create React App").
- Setup steps that worked once on the author's laptop: global tools assumed, a database dump nobody has.
- Version numbers that no longer match `composer.json` or `package.json`.
- Missing environment variables that the app needs to boot.
- Instructions to disable security features "to make it work".

## Report

Give the README, the list of commands you ran on a clean environment and their result, the gaps you found and filled, and the facts you could not verify (for example deployment steps you had no access to). Publishing the repository or changing its visibility needs the user's approval.
