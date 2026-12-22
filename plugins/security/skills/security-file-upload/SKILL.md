---
name: security-file-upload
description: Reviews and hardens file upload handling so an uploaded file can never run as code, overwrite another file or be read by the wrong person. Use when a form accepts images, CVs, documents, ZIP or SVG files, a PHP file appeared in an uploads folder, a scanner reports unrestricted file upload, or code trusts the file name or $_FILES type. For Laravel disks and streaming use laravel-file-uploads.
license: MIT
---

# Safe file uploads

Checking the type is the weakest layer, because a file can be a valid image and valid PHP at the same time. The strong layers are: a name you chose, a place where nothing executes, and a check on who may download.

## 1. Find every upload

```bash
git grep -nE '\$_FILES|move_uploaded_file|getClientOriginal(Name|Extension)|->store(As)?\(|wp_handle_upload|media_handle_upload' -- '*.php'
git grep -nE 'multer|busboy|formidable|formData\(\)|createPresignedPost|getSignedUrl' -- '*.js' '*.ts'
```

Include profile pictures, import screens, chat attachments, rich text editor endpoints, theme or plugin installers, and "fetch image from URL" features. Editor packages often ship a sample upload script that has no login check.

For each one, answer: who can call it, what name is written, where it is written, how it is served, and who can read it.

## 2. Five rules for every upload

1. **Require a login and a permission**, plus a limit on size, count and total storage per user.
2. **Choose the name yourself**: random bytes plus an extension from your own map. Keep the original name only as text in the database, and encode it when shown.
3. **Store outside the web root**, or in object storage. Serve through a route that checks permission, or a short signed URL.
4. **Allowlist types** by content and by extension. Both must match. `$_FILES['x']['type']` and `getClientMimeType()` come from the client and prove nothing.
5. **Serve safely**: fixed `Content-Type` from your own map, `X-Content-Type-Options: nosniff`, and `Content-Disposition: attachment` for everything except images you re-encoded.

In Laravel validation use `mimes` (content) and `extensions` (name) together. `mimes` alone lets through a file with a `.php` name whose content looks like an image.

## 3. Treat each type by its risk

| Type | Risk | Handling |
| --- | --- | --- |
| JPEG, PNG, WebP | Hidden code, GPS data, huge dimensions | Check pixel size, decode, write a new file |
| SVG | Can hold scripts | Do not accept, or show only through `<img>` and serve with `attachment` |
| PDF | Active content, phishing | Download only, separate domain if possible |
| Word, Excel | Macros | Download only. Accept `docx` and `xlsx`, not `docm` and `xlsm` |
| CSV | Cells beginning with `=`, `+`, `-`, `@` run as formulas when staff open it | Prefix such cells with an apostrophe when you export |
| ZIP | Paths with `../`, small file that expands to gigabytes | List entries first, cap count and total size, ignore stored paths |
| HTML, XML | Runs as a page on your domain | Refuse |

Re-encoding images:

```php
function storeImage(string $tmpPath, string $privateDir): string
{
    $encoders = [
        IMAGETYPE_JPEG => ['jpg', fn (GdImage $i, string $p) => imagejpeg($i, $p, 85)],
        IMAGETYPE_PNG => ['png', fn (GdImage $i, string $p) => imagepng($i, $p)],
        IMAGETYPE_WEBP => ['webp', fn (GdImage $i, string $p) => imagewebp($i, $p, 85)],
    ];

    $info = @getimagesize($tmpPath);
    if ($info === false || !isset($encoders[$info[2]])) {
        throw new InvalidArgumentException('Only JPEG, PNG and WebP images are accepted.');
    }
    if ($info[0] * $info[1] > 24_000_000) {
        throw new InvalidArgumentException('The image has too many pixels.');
    }

    $image = @imagecreatefromstring((string) file_get_contents($tmpPath));
    if ($image === false) {
        throw new InvalidArgumentException('The image could not be read.');
    }
    imagepalettetotruecolor($image);
    imagesavealpha($image, true);

    [$extension, $write] = $encoders[$info[2]];
    $name = bin2hex(random_bytes(16)) . '.' . $extension;
    if (!$write($image, $privateDir . '/' . $name)) {
        throw new RuntimeException('The image could not be saved.');
    }

    return $name;
}
```

Call it only after `$_FILES` reports `UPLOAD_ERR_OK`, the size is within the limit, and `is_uploaded_file()` is true. The pixel check comes before decoding because a small file can need gigabytes of memory. Re-encoding drops the EXIF rotation flag, so read it first if phone photos turn sideways; it also flattens animations. If the project uses ImageMagick, restrict its formats and resources in `policy.xml` and keep it updated.

## 4. Make sure the folder cannot execute

When files must live under the web root (WordPress, shared hosting), turn execution off there.

Nginx, placed so that it wins over the general PHP location:

```nginx
location ^~ /uploads/ {
    location ~* \.(php\d?|phtml|phar|pht|cgi|pl|py|sh|htaccess)$ { deny all; }
    add_header X-Content-Type-Options nosniff always;
    try_files $uri =404;
}
```

Apache or LiteSpeed, in the virtual host if you can, otherwise in `uploads/.htaccess`:

```apache
<FilesMatch "(?i)\.(php\d?|phtml|phar|pht|cgi|pl|py|sh)(\.|$)">
    Require all denied
</FilesMatch>
Options -Indexes -ExecCGI
```

If the rule is in `.htaccess`, an upload that can write a file named `.htaccess` can remove it. That is one more reason to choose the name yourself. The `(\.|$)` part covers names such as `photo.php.jpg`, which some Apache setups still execute.

For object storage, block public access on the bucket. In presigned uploads, fix the key, the content type and a size range on the server; do not let the browser choose the key.

## 5. Prove it

Automated tests on the endpoint:

- A real image is accepted, and the stored name does not contain the original name.
- A text file renamed to `photo.jpg` is refused.
- A real image named `photo.php` is refused or stored as `.jpg`.
- A name such as `../../index.jpg` does not change the target path.
- A file over the limit gets a clear message. Note that PHP empties `$_POST` and `$_FILES` when the body is over `post_max_size`.
- User B gets a 404 for user A's file, and so does a guest.

On the server, have the owner place a file by hand in the uploads folder that contains only `<?php echo 6 * 7;`, request it in a browser, and then delete it. The result must be 403 or 404. Seeing `42` means the folder still runs code. Seeing the source text is also wrong: the server does not execute it, but files are readable as they are.

Look for old problems too:

```bash
find public/uploads storage/app/public wp-content/uploads -type f \
  \( -iname '*.ph*' -o -iname '*.cgi' -o -iname '.htaccess' \) 2>/dev/null
```

Some plugins place an empty `index.php` or their own `.htaccess` there. Read a hit before judging it. An unknown PHP file with code means a compromise: keep it, do not delete it, and follow `security-incident-response`.

## Report

For each upload: who can use it, where files go, how they are served, what changed, and the test results. List existing suspicious files with their dates. Ask before moving existing files, because public links may break, and before changing web server configuration.
