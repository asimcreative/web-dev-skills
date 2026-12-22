---
name: php-attributes-reflection
description: Builds small framework features in PHP with attributes and the Reflection API, such as routes, validation rules, event listeners or column mapping, and converts doc-comment annotations to native attributes. Use when the user wants Route or Validate style attributes without a framework, an attribute seems to be ignored, "Attempting to use non-attribute class as attribute" or "must not be repeated" appears, reflection makes requests slow, or code uses setAccessible or old annotation libraries.
license: MIT
---

# PHP attributes and reflection

Attributes are only data until code reads them. PHP checks almost nothing on its own: a misspelled attribute class compiles fine and is silently ignored. Most work in this area is making those mistakes loud and keeping reflection out of the hot path.

## 1. Decide if an attribute is the right tool

Good uses: declaring routes, rules or mapping next to the code they describe, when a scanner reads them once and caches the result. Poor uses: behavior that changes per request, configuration operators must edit without a deploy, or a single place where a plain array would be clearer. If only one class uses it, a method call is simpler.

## 2. Define the attribute

```php
#[Attribute(Attribute::TARGET_METHOD | Attribute::IS_REPEATABLE)]
final readonly class Route
{
    public function __construct(
        public string $method,
        public string $path,
    ) {
        if (!in_array($method, ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], true)) {
            throw new InvalidArgumentException("Unknown HTTP method $method in route $path");
        }
    }
}
```

- Without `#[Attribute]` on the class, `newInstance()` fails with "Attempting to use non-attribute class as attribute".
- The target flags restrict where it may appear. A wrong target, or a repeat without `IS_REPEATABLE`, is reported only when `newInstance()` runs, not at compile time.
- Arguments must be constant expressions: literals, constants, enum cases, `new` of other classes, and from PHP 8.5 closures and first-class callables. Not variables.
- Put checks in the constructor, so a bad attribute fails at the scan, not on a visitor's request.

## 3. Read it with a scanner that fails loudly

```php
/** @return list<array{Route, class-string, string}> */
function collectRoutes(array $controllerClasses): array
{
    $routes = [];
    foreach ($controllerClasses as $class) {
        $reflection = new ReflectionClass($class);
        foreach ($reflection->getMethods(ReflectionMethod::IS_PUBLIC) as $method) {
            foreach ($method->getAttributes(Route::class, ReflectionAttribute::IS_INSTANCEOF) as $attribute) {
                $routes[] = [$attribute->newInstance(), $class, $method->getName()];
            }
        }
    }

    return $routes;
}
```

- `getAttributes()` matches by the resolved class name. A missing `use` statement makes `#[Route]` mean `App\Controller\Route`, which matches nothing, and the route quietly disappears. Count what the scanner found and compare with a fixed list in a test.
- Call `newInstance()` during the scan, so target, repeat and constructor errors appear at build time.
- `IS_INSTANCEOF` also returns subclasses, which lets users extend your attribute.
- Decide how to find the classes: a list in config, Composer's class map (`vendor/composer/autoload_classmap.php` after `dump-autoload --optimize`), or a folder scan. Loading every class in `src/` to reflect on it can run code with side effects.

## 4. Cache the result

Reflection is cheap for one class and slow for hundreds on every request. Build the table once, at deploy or on first use, and save it as a PHP file that OPcache keeps in memory:

```php
<?php

function cachedRoutes(string $cacheFile, callable $build): array
{
    if (is_file($cacheFile)) {
        return require $cacheFile;
    }
    $routes = array_map(
        static fn (array $r): array => [$r[0]->method, $r[0]->path, $r[1], $r[2]],
        $build(),
    );
    $tmp = $cacheFile . '.' . bin2hex(random_bytes(4));
    file_put_contents($tmp, '<?php return ' . var_export($routes, true) . ';');
    rename($tmp, $cacheFile);

    return $routes;
}
```

Store plain arrays, not objects, so `var_export()` produces loadable code. Delete the cache file on deploy, and skip the cache in development.

## 5. Reflection on properties and methods

- `setAccessible()` has had no effect since PHP 8.1 and is deprecated from 8.5. Remove the calls; private members are readable through reflection anyway.
- Calling `ReflectionProperty::setValue()` with an object of an unrelated class is deprecated in PHP 8.6, and so is passing an object to `invoke()` for a static method (pass `null`).
- Writing a readonly property through reflection fails after it is set. For hydration, create the object with `newInstanceWithoutConstructor()` and set each property once, or call the constructor with named arguments built from the parameters (`getParameters()`).
- `getType()` can return a union or intersection type, or null. Handle `ReflectionNamedType` and the others explicitly.
- `ReflectionClass::getConstant()` for a missing name is deprecated from 8.5; check `hasConstant()` first.
- PHP 8.4 lazy objects (`newLazyGhost()`, `newLazyProxy()`) replace hand-written proxies for deferred loading. Use them in container or ORM code, not in application code.

## 6. Built-in attributes worth using

| Attribute | Effect |
| --- | --- |
| `#[\Override]` (8.3) | Compile error if the method does not override anything; on properties from 8.5, class constants from 8.6 |
| `#[\SensitiveParameter]` (8.2) | Hides the value in stack traces |
| `#[\Deprecated]` (8.4) | Emits a deprecation when the function, method or constant is used |
| `#[\NoDiscard]` (8.5) | Warns when the return value is ignored; `(void)` marks an intended discard |
| `#[\AllowDynamicProperties]` (8.2) | Opt a legacy class out of the dynamic property deprecation |

On older PHP versions unknown attributes are ignored, so adding them early is harmless.

## 7. From doc-comment annotations

Old libraries read `@Route` from doc comments and break when `opcache.save_comments=0`. Native attributes do not depend on comments. Rector has rule sets that convert common annotations to attributes; run them, then check that the scanner count is unchanged.

## Report

List the attributes defined with their targets, where they are scanned and cached, the test that counts what the scanner finds, deprecated reflection calls removed, and the cost of a scan on the real code base.
