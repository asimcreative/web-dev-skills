---
name: php-image-processing
description: Resizes, crops, rotates and converts uploaded images in PHP with GD or Imagick without running out of memory, losing orientation or leaking location data. Use when phone photos appear sideways, thumbnails are blurry or stretched, a resize dies with "Allowed memory size exhausted", PNG transparency turns black, WebP or AVIF output fails, GPS data stays in published photos, or the user asks to build an image upload or thumbnail pipeline.
license: MIT
---

# PHP image processing

Image code is usually written for one test photo. Real uploads are 48-megapixel phone pictures with a rotation flag, PNGs with transparency, HEIC files with a JPG name, and the occasional file built to crash the decoder.

## 1. Check what the server can do

```bash
php -r 'print_r(array_filter(gd_info()));'
php -r 'echo extension_loaded("imagick") ? implode(",", Imagick::queryFormats("*")) : "no imagick", PHP_EOL;'
php -r 'echo ini_get("memory_limit"), " ", ini_get("upload_max_filesize"), " ", ini_get("post_max_size"), PHP_EOL;'
```

GD is almost everywhere; WebP and AVIF support depend on how it was built. Imagick handles more formats and uses less PHP memory, but its policy file and delegates differ per server. Check on the production server, not only locally.

## 2. Validate before decoding

```php
$info = @getimagesize($tmpPath);
if ($info === false || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) {
    throw new InvalidArgumentException('Unsupported image.');
}
[$width, $height] = $info;
if ($width * $height > 40_000_000) {
    throw new InvalidArgumentException('Image is too large.');
}
```

- `getimagesize()` reads only the header, so it is cheap. It tells the real type; the file name and the browser's `Content-Type` do not.
- Limit pixels, not bytes. A 50 KB PNG can declare 30,000 by 30,000 pixels and needs gigabytes once decoded.
- GD needs roughly 5 bytes per pixel for a true-color image, more during a resize because source and target exist at once. A 4000 by 3000 photo takes about 50 MB before resizing. Raise `memory_limit` for the worker that resizes, not for the whole site.
- SVG is not an image to process: it is XML that can carry script. Reject it, or sanitize it with a dedicated library and serve it from another domain.
- Phones send HEIC. GD cannot read it. Use Imagick with HEIC support, or ask the browser to send JPEG.

## 3. Fix the orientation

Phones store pixels sideways and add an EXIF flag. Browsers obey the flag; GD ignores it. After a GD resize the flag is gone and the photo is sideways for good.

```php
function orientJpeg(GdImage $image, string $path): GdImage
{
    $exif = @exif_read_data($path);
    $rotated = match ((int) ($exif['Orientation'] ?? 1)) {
        3 => imagerotate($image, 180, 0),
        6 => imagerotate($image, -90, 0),
        8 => imagerotate($image, 90, 0),
        default => $image,
    };
    if ($rotated === false) {
        throw new RuntimeException('Rotation failed.');
    }

    return $rotated;
}
```

Values 2, 4, 5 and 7 are mirrored and rare; add `imageflip()` if the source produces them. Needs the `exif` extension.

## 4. Resize and crop

```php
function thumbnail(GdImage $src, int $boxW, int $boxH): GdImage
{
    $srcW = imagesx($src);
    $srcH = imagesy($src);
    $scale = max($boxW / $srcW, $boxH / $srcH);
    $cropW = (int) round($boxW / $scale);
    $cropH = (int) round($boxH / $scale);
    $x = intdiv($srcW - $cropW, 2);
    $y = intdiv($srcH - $cropH, 2);

    $dst = imagecreatetruecolor($boxW, $boxH);
    imagealphablending($dst, false);
    imagesavealpha($dst, true);
    imagefill($dst, 0, 0, imagecolorallocatealpha($dst, 0, 0, 0, 127));
    imagecopyresampled($dst, $src, 0, 0, $x, $y, $boxW, $boxH, $cropW, $cropH);

    return $dst;
}
```

- This fills the box and crops the middle ("cover"). For "fit inside" use `min()` instead of `max()` and no crop.
- `imagecopyresampled()` gives smooth results; `imagecopyresized()` gives jagged edges.
- Without the alpha lines, transparent PNG and WebP areas turn black. When saving as JPEG, fill with white first, because JPEG has no transparency.
- Never enlarge a small image to fill a big box. Keep the original size or show it smaller.
- From PHP 8.5 `imagedestroy()` is deprecated; images are freed when the variable goes out of scope. In a loop, `unset()` the old image before making the next.

## 5. Save

```php
imagewebp($thumb, $target, 80);
imagejpeg($photo, $targetJpg, 82);
imagepng($graphic, $targetPng, 6);
```

- JPEG and WebP quality 75 to 85 is a good range. PNG's number is compression effort, not quality.
- Re-encoding with GD drops all metadata, including GPS position. Imagick and libraries keep it unless told otherwise: call `stripImage()` in Imagick. Intervention Image 4 rotates by EXIF on load by default but keeps metadata unless `strip` is enabled in its config.
- Keep the original upload outside the web root, and generate sizes from it. Then a new thumbnail size later is a batch job, not a request to users.
- Name output files yourself (`$id-400x400.webp`). Write to a temporary name and rename, so no one gets half a file.

## 6. Where to run it

Resizing a large photo takes about a second of CPU and lots of memory. Doing several sizes inside the upload request makes the request slow and lets a few users exhaust the PHP-FPM pool. Store the original, answer the request, and resize in a queue or cron job. If it must happen at once, make one size and the rest later.

Generating thumbnails on first view through a URL like `/thumb.php?w=...&h=...` lets anyone request thousands of sizes. Allow only a fixed list of sizes.

## 7. Check the result

Test with: a portrait phone JPEG with orientation 6, a transparent PNG, a 1 by 5000 pixel strip, a 40 MB photo, a file that is text renamed to `.jpg`, an animated GIF (GD keeps only the first frame), and a CMYK JPEG from a print shop (colors shift in GD). Measure peak memory with `memory_get_peak_usage(true)` on the largest one.

## Report

Give the library and formats available on production, the limits set (pixels, bytes, memory), the sizes generated and where, whether metadata is stripped, and results for the test files. Reprocessing existing images in bulk needs the user's approval, and keep the originals.
