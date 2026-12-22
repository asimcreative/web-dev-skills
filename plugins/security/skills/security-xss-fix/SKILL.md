---
name: security-xss-fix
description: Fixes cross-site scripting by encoding output for the place it lands in, and by sanitizing rich text correctly. Use when user text renders as HTML, a scanner reports stored, reflected or DOM XSS, code uses {!! !!}, innerHTML, dangerouslySetInnerHTML, v-html or wp_kses, or a rich text editor, markdown field or SVG must be shown safely. For the browser-side safety net, use security-headers-csp.
license: MIT
---

# XSS fix

The usual mistake is one escape function for every place. HTML escaping is right between tags and does nothing for a link address or a script block. Decide by where the value lands.

## 1. Find the sinks

```bash
git grep -nE '\{!!|@json|(echo|print|<\?=)\s*\$' -- '*.php'
git grep -nE 'innerHTML|outerHTML|insertAdjacentHTML|document\.write|\.html\(|dangerouslySetInnerHTML' -- '*.js' '*.ts' '*.jsx' '*.tsx' '*.php'
git grep -nE 'v-html|x-html|bypassSecurityTrust' -- '*.vue' '*.php' '*.html' '*.ts'
git grep -nE '(href|src|action)=["'"'"']?(\{\{|<\?|\{)'
```

Then list what people forget to treat as user input: file names, imported CSV cells, order notes, supplier feeds, referrer and user agent shown in an admin log, validation errors that repeat the input, and email templates. Stored text shown in the admin area matters most, because it runs with an administrator's session.

## 2. Encode for the context

| Where the value lands | Do this |
| --- | --- |
| HTML text or a quoted attribute | `htmlspecialchars($v, ENT_QUOTES \| ENT_SUBSTITUTE, 'UTF-8')`, Blade `{{ }}`, `esc_html()`, `esc_attr()` |
| Unquoted attribute | Add the quotes, then as above |
| `href`, `src`, `action` | Allow only `http`, `https`, `mailto` or a relative path, then attribute-encode |
| Data for a script | JSON with HTML characters escaped, or a `data-` attribute |
| Inside a JavaScript string, event handler or inline CSS | Do not put user data there; use a `data-` attribute and read it from a script file |
| URL query part | `rawurlencode()`, `encodeURIComponent()` |
| The DOM, from JavaScript | `textContent`, or `setAttribute` on a safe attribute |
| HTML that must stay HTML | Sanitize with a library (step 3) |

Link and script helpers for plain PHP:

```php
function safeUrl(string $url): string
{
    $url = trim($url);
    $allowed = preg_match('~^(https?://|mailto:|/(?![/\\\\])|#)~i', $url) === 1;
    if (!$allowed || preg_match('/[\x00-\x20]/', $url) === 1) {
        return '#';
    }

    return htmlspecialchars($url, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function jsonForScript(mixed $data): string
{
    return json_encode($data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR);
}
```

Plain `JSON.stringify` inside `<script>` is not enough: the text `</script>` in the data closes the block. In React or Next, replace `<` with `<` in the string before output. In Blade, use `Js::from($data)`.

## 3. Rich text

1. Convert first (markdown to HTML), sanitize last. Anything that edits the HTML after sanitizing can undo it.
2. Use a maintained allowlist sanitizer: `symfony/html-sanitizer` or HTML Purifier in PHP, `wp_kses_post()` in WordPress, DOMPurify in JavaScript. Never use regular expressions, or `strip_tags()` with allowed tags, which keeps every attribute.
3. Sanitize on the server and keep the rules in one place. Old rows were saved under old rules, so re-run the sanitizer over existing data, or sanitize when rendering and cache the result.
4. Allow only what the editor's toolbar can produce.

```php
use Symfony\Component\HtmlSanitizer\HtmlSanitizer;
use Symfony\Component\HtmlSanitizer\HtmlSanitizerConfig;

$config = (new HtmlSanitizerConfig())
    ->allowElement('a', ['href'])
    ->allowLinkSchemes(['https', 'http', 'mailto'])
    ->forceAttribute('a', 'rel', 'nofollow noopener')
    ->withMaxInputLength(200_000);

foreach (['p', 'br', 'strong', 'em', 'ul', 'ol', 'li'] as $tag) {
    $config = $config->allowElement($tag);
}

$clean = (new HtmlSanitizer($config))->sanitize($dirtyHtml);
```

The config object is immutable, so keep the returned value. The default input limit is 20,000 bytes and longer text is cut, so set it on purpose for articles.

The browser's own `element.setHTML()` sanitizes too, but in late 2026 Safari does not support it. Keep DOMPurify until the browser support table says otherwise.

## 4. Traps that survive escaping

- **Vue or Alpine on top of server HTML.** If user text is printed inside an element the framework compiles, `{{ }}` typed by a user is evaluated as an expression, although Blade escaped it. Add `v-pre`, or pass the text as data and bind it with `v-text` or `x-text`.
- **Undoing it later.** `html_entity_decode()` after escaping reverses it. Reading `textContent` or a `data-` attribute gives the original text back, so writing that with `innerHTML` opens the hole again.
- **`esc_attr()` on an `href`.** It does not check the scheme. Use `esc_url()`.
- **`_e()` and `__()`** do not escape translations. Use `esc_html_e()` and `esc_html__()`.
- **SVG** is a document that can hold scripts. Show user SVG only through `<img>`, or serve it as a download.
- **JSON sent as `text/html`** is rendered as a page when opened directly. Send `application/json` and `X-Content-Type-Options: nosniff`.

## 5. Test

Use a harmless marker and assert on the encoded form:

```php
public function test_comment_text_is_encoded(): void
{
    $marker = '<b id="xss-check">"quoted"</b>';
    $post = Post::factory()->hasComments(1, ['body' => $marker])->create();

    $html = $this->get(route('posts.show', $post))->assertOk()->getContent();

    $this->assertStringNotContainsString('<b id="xss-check">', $html);
    $this->assertStringContainsString('&lt;b id=&quot;xss-check&quot;&gt;', $html);
}
```

Repeat for every page that shows the field: public page, admin list, email, PDF and search results. For links, assert that an address starting with `javascript:` is rejected on save and rendered as `#`. For the sanitizer, keep a test with allowed tags, so a rule change that breaks real content is noticed too.

## Report

List each sink with its context, the fix and the test. Say which were reachable by the public and which only by staff. Say whether stored content needs a re-sanitize pass; get approval and take a backup before running it on production data. Recommend a Content Security Policy as a second layer, not as the fix.
