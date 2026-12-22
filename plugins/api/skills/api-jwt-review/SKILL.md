---
name: api-jwt-review
description: Reviews how an application creates, checks, stores and revokes JSON Web Tokens, and fixes the mistakes that let a forged or stale token through. Use when code calls jwt.decode, verifies tokens by hand, shares an HS256 secret, skips aud, iss or exp, keeps tokens in localStorage, cannot log a user out, or shows errors such as "invalid signature", "jwt malformed" or "Signature verification failed". Covers your own application only.
license: MIT
---

# JWT review

Most JWT problems are not broken cryptography. The token is decoded but not verified, or it is verified but nobody asked whether it was meant for this application.

## 1. Find every place that touches a token

```bash
grep -rnE "jwt|JWT|jsonwebtoken|jose|firebase/php-jwt|lcobucci|PyJWT" --include='*.php' --include='*.js' --include='*.ts' --include='*.py' --include='composer.json' --include='package.json' --exclude-dir=node_modules --exclude-dir=vendor .
grep -rnE "decode\(|parseUnverified|verify_signature|base64_decode\(.*explode|atob\(" --include='*.php' --include='*.js' --include='*.ts' --include='*.py' --exclude-dir=node_modules --exclude-dir=vendor .
```

Draw a small map: who issues each kind of token, which key signs it, who accepts it, where it is stored, how long it lives. Review every entry point, including WebSocket, file download, admin and background routes. One unprotected route is enough.

## 2. Check the verification

| Check | What goes wrong without it |
| --- | --- |
| Signature is verified before any claim is read | In several libraries `decode` only reads. The user can write any claim they like |
| Allowed algorithms are fixed in code | Taking `alg` from the token allows `none`, or an HMAC made with the public RSA key |
| Each key is bound to one algorithm | The same confusion through a key set |
| `exp` must be present | Many libraries check `exp` only when it exists. A token without it lives forever |
| `iss` matches exactly, and the key belongs to that issuer | A token from another tenant or environment is accepted |
| `aud` contains this API | A valid token made for another app of the same issuer works here |
| The kind of token is checked (`typ`, or separate `aud`) | An ID token, refresh token or email-confirmation token works as an access token |
| `kid` is only a lookup in a known list | Used in a file path or SQL query, it is an injection point |
| `jku` and `x5u` headers are ignored | The attacker names their own key, and your server fetches their URL |
| Clock tolerance is a minute at most | Expired tokens live longer |

Correct verification with common libraries:

```php
use Firebase\JWT\JWT;
use Firebase\JWT\Key;

function verifyAccessToken(string $jwt, string $publicKey): stdClass
{
    JWT::$leeway = 30;
    $headers = new stdClass();
    $claims = JWT::decode($jwt, new Key($publicKey, 'RS256'), $headers);

    $audience = (array) ($claims->aud ?? []);
    if (($headers->typ ?? '') !== 'at+jwt'
        || ($claims->iss ?? null) !== 'https://auth.example.com'
        || !in_array('https://api.example.com', $audience, true)
        || !isset($claims->exp, $claims->sub)) {
        throw new UnexpectedValueException('Token is not valid for this API.');
    }

    return $claims;
}
```

```js
import { createRemoteJWKSet, jwtVerify } from 'jose';

const keys = createRemoteJWKSet(new URL('https://auth.example.com/.well-known/jwks.json'));

export async function verifyAccessToken(token) {
  const { payload } = await jwtVerify(token, keys, {
    issuer: 'https://auth.example.com',
    audience: 'https://api.example.com',
    algorithms: ['RS256'],
    typ: 'at+jwt',
    requiredClaims: ['exp', 'sub'],
    clockTolerance: 30,
  });
  return payload;
}
```

`firebase/php-jwt` checks the signature and times, but not `iss`, `aud` or a missing `exp`. That is why the checks are written out. `at+jwt` is the type for access tokens in RFC 9068; if the issuer does not send it, ask how its token kinds can be told apart.

## 3. Check the keys

- **HS256 means everyone who can verify can also create.** Fine inside one application. With several services or partners, use RS256, ES256 or Ed25519 and share only the public key.
- An HMAC secret must be at least 32 random bytes. Look for words, the app name, or the example value from a tutorial. Compare local, staging and production: they must differ.
- Search the repository history for the secret, not only the current files. If it was ever committed, rotate it.
- Rotation: publish the new key, sign with it once verifiers have it, and remove the old key after the longest token lifetime. If nobody can explain how to rotate, report that as a finding.
- Cache the issuer's key set. On an unknown `kid`, refresh it once, with a limit, so random `kid` values cannot make your server flood the issuer.

## 4. Check lifetime, storage and logout

- Access tokens: minutes, not days. Refresh tokens: stored hashed on the server, replaced on every use. If an old one is used again, end the whole family of tokens.
- "Log out" that only deletes the token in the browser is not logout. Decide what must work at once (password change, account blocked, stolen phone), and support it with a `token_version` on the user or a blocklist by `jti`. Both need a lookup. If a lookup happens on every request anyway, a plain session is simpler. Say so.
- Permissions inside the token are a copy from the moment of login. For sensitive actions, read them again.
- In the browser, prefer an `HttpOnly; Secure; SameSite` cookie, with CSRF protection. Any script on the page can read `localStorage`.
- The payload is readable by anyone who has the token. No passwords, ID card numbers or internal notes.
- Tokens must not appear in URLs, access logs or error reports.

## 5. Attack your own test environment

Create the bad tokens yourself with the test key, and send each to a protected route. All must give 401:

1. One character of the payload changed.
2. Signature part removed.
3. Header `alg` set to `none`, empty signature.
4. Expired by two minutes, and one with no `exp`.
5. Wrong `aud`, wrong `iss`.
6. Signed with a different key but the same `kid`.
7. If the API uses RS256: a token signed with HS256, using the public key text as the secret.
8. A refresh token or ID token used as an access token.
9. A valid token after logout, after a password change and after the user is blocked. These depend on the design; record what happens.

Keep them as automated tests, and add one valid token so the tests cannot pass by refusing everything.

## 6. Read the error messages correctly

- "Invalid signature" after a deploy: a new secret, a different secret on one server, a key with changed line breaks in the environment variable, or a base64 secret that one side decodes and the other does not.
- "Malformed": `Bearer ` still in the string, quotes around the token, or an opaque token that was never a JWT.
- Expired at once: clocks differ, or milliseconds were written to `exp`. It must be seconds.

Do not paste production tokens into an online decoder. Decode them locally.

## Report

List findings by impact, each with the file and line, what an attacker could do, and the fix. Put "token accepted without verification" and "secret known or weak" at the top. Changing a key or the token format logs users out: agree the time with the user first.
