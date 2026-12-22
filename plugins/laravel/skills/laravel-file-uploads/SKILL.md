---
name: laravel-file-uploads
description: Builds Laravel file uploads that are validated by content, stored privately under generated names, served through authorized or signed URLs, and streamed instead of loaded into memory, on local or S3 disks. Use when adding an upload form, avatars or documents, users can open other users' files, an upload fails with 413 or an empty request, a PHP file was uploaded, or large downloads exhaust memory.
license: MIT
---

# Laravel file uploads

The two dangerous mistakes are trusting the file's name and putting private files where the web server serves them directly. Size limits come third, because they fail far from Laravel and with confusing errors.

## 1. Decide where each kind of file lives

| File | Disk and visibility | Served by |
| --- | --- | --- |
| Public images (product photos, avatars shown to all) | `public` disk or a public S3 prefix | The web server or CDN directly |
| Private documents (invoices, ID scans, exports) | `local` disk (`storage/app/private` since Laravel 11) or a private S3 bucket | A controller that authorizes, or a short signed URL |
| Temporary uploads | A `tmp/` prefix with a cleanup schedule or bucket lifecycle rule | Never served |

Anything under `storage/app/public` is reachable by anyone with the URL once `storage:link` exists. Put nothing private there.

## 2. Validate by content, with limits

```php
public function rules(): array
{
    return [
        'document' => ['required', File::types(['pdf', 'jpg', 'png'])->max('10mb')],
        'avatar' => ['nullable', File::image()->max('2mb')->dimensions(Rule::dimensions()->maxWidth(4000)->maxHeight(4000))],
    ];
}
```

- `mimes` and `File::types` check the type detected from the content. `extensions` only checks the name the client sent. Use both when the stored extension matters.
- `image` and `File::image()` reject SVG since Laravel 12. Allow SVG only if you sanitize it; it can carry scripts.
- Laravel refuses PHP extensions in these rules unless you list them, but a polyglot file (a valid image with code appended) still passes. Never store uploads anywhere PHP is executed, and re-encode images you will show to others (Laravel 13 has an `Image` facade for that; otherwise use Intervention Image or similar).

## 3. Store under a generated name

```php
$path = $request->file('document')->store("teams/{$team->id}/documents", 'local');

$document = $team->documents()->create([
    'path' => $path,
    'original_name' => Str::limit($request->file('document')->getClientOriginalName(), 200),
    'mime' => $request->file('document')->getMimeType(),
    'size' => $request->file('document')->getSize(),
]);
```

`store()` uses a random name with the extension from the detected type. Do not build `storeAs()` names from user input: `../` and `shell.php` both cause trouble. Keep the original name in the database only, and escape it when printed.

## 4. Serve private files after authorizing

```php
public function show(Document $document)
{
    Gate::authorize('view', $document);

    return Storage::disk('local')->download($document->path, $document->original_name);
}
```

`download()` streams the file. Do not use `Storage::get()` for large files; it reads the whole file into memory. For files that browsers should display inline, use `->response()` and set `X-Content-Type-Options: nosniff`. For user-supplied HTML or SVG, force a download.

Signed links work for both disks:

```php
$url = Storage::disk('s3')->temporaryUrl($document->path, now()->addMinutes(5));
```

The `local` disk supports `temporaryUrl()` when its config has `'serve' => true` (the default in new apps). Anyone holding the link can open it until it expires, so keep the lifetime short and generate it only after authorizing.

## 5. Large files

The request can fail before Laravel sees it. Check each layer:

| Layer | Setting |
| --- | --- |
| Nginx | `client_max_body_size` (413 from the web server) |
| PHP | `upload_max_filesize` and `post_max_size` (Laravel throws `PostTooLargeException`; if only `upload_max_filesize` is too small, the file field is simply missing and `required` fails) |
| PHP | `max_execution_time`, `memory_limit` |
| Laravel | The `max` rule, in kilobytes, or with a unit as in `'10mb'` |

For files over about 50 MB, upload straight to S3 from the browser with `Storage::disk('s3')->temporaryUploadUrl($path, now()->addMinutes(10))`, then send the key to Laravel and check it exists, its size and type, and that the path is inside the user's own prefix.

## 6. Clean up

- Delete files after the database row is deleted and committed (`DB::afterCommit` or a queued job). Deleting first and then failing the transaction loses a file the database still points to.
- Schedule a cleanup of `tmp/` and of orphan files, or set an S3 lifecycle rule.
- Note that disks return `false` instead of throwing unless `'throw' => true`. Check the return value of `put()` and `store()`, or turn `throw` on.

## 7. Prove it

```php
public function test_user_cannot_download_another_teams_document(): void
{
    Storage::fake('local');
    $document = Document::factory()->create();

    $this->actingAs(User::factory()->create())
        ->get(route('documents.show', $document))
        ->assertNotFound();
}
```

Also test: a `.php` file renamed to `.jpg` is rejected or stored without execution risk, a file over the limit gets a validation error, the stored name is not the client name, and deleting the record deletes the file. Use `UploadedFile::fake()->create('a.pdf', 500, 'application/pdf')` for size tests.

## Report

List each upload field with its rules, disk, path pattern and how it is served, the server limits checked, and the tests. Ask before changing bucket policies, making files public, or deleting existing files.
