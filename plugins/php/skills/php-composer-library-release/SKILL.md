---
name: php-composer-library-release
description: Prepares a PHP library for Packagist and releases versions under semantic versioning. Use when the user wants to publish a Composer package, write composer.json for a library, decide if a change is major, minor or patch, tag a release, shrink the download with export-ignore, set up a test matrix for lowest and highest dependencies, or fix a package that does not update on Packagist. For managing dependencies inside an app use php-composer-packages.
license: MIT
---

# PHP Composer library release

A published version is a promise to strangers who cannot ask you questions. The two usual failures are a breaking change in a minor release, and constraints so narrow that nobody can install the package beside their own.

## 1. Get composer.json right

```json
{
    "name": "acme/postcode",
    "description": "Parse and validate postcodes.",
    "type": "library",
    "license": "MIT",
    "keywords": ["postcode", "validation"],
    "require": {
        "php": "^8.3",
        "ext-mbstring": "*",
        "psr/log": "^2.0 || ^3.0"
    },
    "require-dev": {
        "phpunit/phpunit": "^12.5"
    },
    "autoload": {
        "psr-4": { "Acme\\Postcode\\": "src/" }
    },
    "autoload-dev": {
        "psr-4": { "Acme\\Postcode\\Tests\\": "tests/" }
    }
}
```

- Leave out `version`. The Git tag gives it, and a wrong field makes Packagist skip the tag.
- Allow every version you test against, and only those. `>=8.3` promises that PHP 9 works, which you cannot know.
- Put a package in `require` only if `src/` uses it. Each one can clash with the user's app.
- Depend on a PSR interface instead of a concrete logger, cache or HTTP client when you can.
- Global functions through `autoload.files` load on every request of every user. Avoid them, or guard with `function_exists()`.
- The package name cannot be changed later, and a vendor name that exists on Packagist belongs to its maintainers. Check both before submitting.

## 2. Decide what is public

Semver only works if users know what it covers. Say in the README that classes marked `@internal` are not covered. Make classes `final` unless extending them is a feature: every `protected` member of an open class is also public API.

## 3. Choose the version number

| Change | Release |
| --- | --- |
| Bug fix, same signatures | Patch |
| New class, method or optional parameter on a final class | Minor |
| New deprecation notice, old code still works | Minor |
| Remove or rename anything public | Major |
| New required parameter, or a narrower accepted type | Major |
| New method on an interface users implement | Major |
| New optional parameter on a method users can override | Major, their signature no longer matches |
| Rename a parameter | Major, because of named arguments |
| New enum case returned to users | Treat as major; their `match` without a default throws |
| Throwing a different exception type | Major |
| Drop a PHP version | Minor is accepted by many projects, since Composer keeps old users on the old release. Say it in the changelog |

Below 1.0, `^0.4` does not include 0.5, so treat each 0.x as major. Go to 1.0 when people use it in production.

A tool can compare the public API with the last tag:

```bash
composer require --dev roave/backward-compatibility-check
vendor/bin/roave-backward-compatibility-check --from=v1.4.0
```

It needs a recent PHP version, so run it in one CI job and not in the full matrix. It cannot see behavior changes.

## 4. Ship only what users need

Add to `.gitattributes`, so the archive leaves out development files:

```text
/tests              export-ignore
/.github            export-ignore
/docs               export-ignore
/.gitattributes     export-ignore
/.gitignore         export-ignore
/phpunit.xml.dist   export-ignore
/phpstan.neon       export-ignore
```

A library's own `composer.lock` affects only your development. Users resolve from your `composer.json`, so a green build with a lock file proves less than step 5.

Check the real archive, including that nothing needed is missing:

```bash
git archive --format=tar HEAD | tar -t
```

## 5. Test the range you promise

Run the matrix over each supported PHP version, with both ends of the dependencies:

```bash
composer update --prefer-lowest --prefer-stable
vendor/bin/phpunit
composer update
vendor/bin/phpunit
```

`--prefer-lowest` is where wrong lower bounds appear: the code calls a method that came in 2.4 while the constraint says `^2.0`. Raise the constraint; do not skip the job.

Then test like a stranger: in an empty folder, add a `path` or `vcs` repository, `composer require` the package without its dev tools, and run the README example word for word.

## 6. Release

1. `composer validate --strict` passes, and CI is green on the exact commit.
2. Changelog: what changed, who is affected, and for a major release how to migrate, with before and after code.
3. Tag with an annotated or signed tag, `v1.5.0`. Push the tag.
4. First time only: submit the public repository URL on Packagist, sign in through GitHub so the update hook is created, and turn on two-factor login.
5. Wait for the version on Packagist and install it once from there.

If a new tag does not appear, check for an invalid `composer.json` at that tag, a tag name that is not a version, or a missing webhook. Without a hook Packagist looks only about once a week.

## 7. After release

- Never move or reuse a published tag. Lock files store the commit, so two projects with "the same version" run different code. Release a new patch version instead.
- A bad release: publish a fixed version quickly and mark the bad one in the changelog.
- Security fix: patch each supported major version, publish an advisory on the repository, and state the affected range so `composer audit` can warn users.
- Ending support: mark the package as abandoned on Packagist and name a replacement. Do not delete it, because builds depend on it.
- Deprecate one minor release before removal, with `@deprecated since 1.5, use X` and, on PHP 8.4 or later, the `#[\Deprecated]` attribute. A runtime notice reaches more people than a comment.

## Report

Give the proposed version with the change that decided it, breaking changes with migration notes, the archive contents, matrix results, and the README example result. Pushing a tag and submitting to Packagist are public and hard to undo, so ask the user before either.
