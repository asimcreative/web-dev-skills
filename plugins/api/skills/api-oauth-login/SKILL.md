---
name: api-oauth-login
description: Adds or fixes "Sign in with Google, Microsoft, Apple or GitHub" using OAuth 2.0 and OpenID Connect with state, nonce and PKCE, and links the login to local accounts safely. Use for redirect_uri_mismatch, invalid_grant, invalid state, a login that works on desktop but loses its session on the callback, duplicate accounts after social login, a missing email, or a review of a hand-written OAuth callback.
license: MIT
---

# OAuth and OpenID login

Getting the button to work takes an hour. The serious bugs are in the callback: a missing state check, and joining the login to an existing account because the email looks the same.

## 1. Before coding

- Use the framework's maintained package if there is one, then review it against this list. Write the flow by hand only when there is none.
- Prefer OpenID Connect (scope `openid`, an ID token comes back). GitHub's classic OAuth apps are plain OAuth: you call its user API with the access token instead.
- Read the endpoints and signing keys from the provider's discovery document (`/.well-known/openid-configuration`) and cache them. Do not copy URLs from blog posts.
- Register the exact callback URL for each environment. Scheme, host, port, path and trailing slash must all match. Do not ask the user to use a wildcard.
- Ask for `openid email profile` and nothing more. Extra scopes can trigger a provider review and make users leave.

## 2. Start the login

```php
function startLogin(array $provider, string $returnTo): never
{
    $state = bin2hex(random_bytes(32));
    $verifier = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    $nonce = bin2hex(random_bytes(16));

    $_SESSION['oauth'][$state] = [
        'provider' => $provider['id'],
        'verifier' => $verifier,
        'nonce' => $nonce,
        'return_to' => preg_match('#^/(?![/\\\\])[^\x00-\x1f]*$#D', $returnTo) ? $returnTo : '/',
        'expires' => time() + 600,
    ];

    header('Location: '.$provider['authorization_endpoint'].'?'.http_build_query([
        'response_type' => 'code',
        'client_id' => $provider['client_id'],
        'redirect_uri' => $provider['redirect_uri'],
        'scope' => 'openid email profile',
        'state' => $state,
        'nonce' => $nonce,
        'code_challenge' => rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '='),
        'code_challenge_method' => 'S256',
    ]));
    exit;
}
```

- **State** ties the callback to this browser and stops an attacker from logging the victim into the attacker's account. **PKCE** makes a stolen code useless. **Nonce** ties the ID token to this attempt. Use all three, also on a server with a client secret.
- Keeping attempts in a list by state lets two open tabs both work. Remove old entries.
- `return_to` accepts only a local path. Otherwise the login page becomes an open redirect.

## 3. The callback, in this order

1. Look up `state` in the session, then delete it, so it works once. Missing or expired: stop, and offer to start again.
2. If `error` is present (the user pressed cancel), show a friendly message. This is not an exception.
3. With more than one provider, check that the `iss` parameter, when sent, is the provider this attempt started with (RFC 9207), and use a separate callback URL for each provider.
4. Exchange the code from the server, with the `code_verifier`, the same `redirect_uri`, and a timeout. Codes work once and live for minutes. Never retry this call blindly.
5. Verify the ID token: signature against the provider's keys, `iss`, `aud` equal to your client ID, `exp`, and `nonce` equal to the stored one. Decoding is not verifying.
6. Find or create the local user (next section).
7. Regenerate the session ID, log the user in, and redirect to the stored `return_to`.

Do not log the code, the tokens or the full callback URL.

## 4. Link accounts safely

Store logins in their own table with `UNIQUE (provider, subject)`. The key is the provider plus its stable user ID:

| Provider | Stable ID | Email |
| --- | --- | --- |
| Google | `sub` | Check `email_verified` |
| Microsoft Entra | `sub`, or `tid` with `oid` | Can be changed and is not guaranteed to be right. Do not use it to identify or authorize |
| Apple | `sub` | May be a relay address. The name comes only at the first login, so save it then |
| GitHub | numeric `id` | May be hidden. Read the emails endpoint and take one that is primary **and** verified |

When there is no login row but the email matches an existing local account:

- **Never link only because the emails match.** If the provider did not verify the address, anyone can register it there and take over the local account. The reverse works too: an attacker creates a local account with the victim's address first, and waits for the victim to join it.
- Safe way: ask the user to log in with the existing method once, then link. A confirmation link to that address also works if the local address was never confirmed, but then remove the old password and end old sessions.
- Handle a login without an email. Ask for one and verify it.
- Before a user unlinks their last login method, make them set another.

## 5. Common failures

| Symptom | Usual cause |
| --- | --- |
| `redirect_uri_mismatch` | `http` instead of `https` behind a proxy, `www` or not, trailing slash. Log the exact value you send |
| State missing, only on some browsers or providers | The provider returns with a `POST` (`response_mode=form_post`, required by Apple when you ask for name or email). A `SameSite=Lax` cookie is not sent then. Use a separate short-lived `SameSite=None; Secure` cookie for the attempt |
| State missing at random | Login started on one host and returned on another, or a session store that is not shared between servers |
| `invalid_grant` on the code | Code used twice (double request, browser reload), expired, wrong verifier, different `redirect_uri` |
| `invalid_grant` on refresh after a week | Google project still in "Testing": refresh tokens then expire in 7 days when scopes go beyond basic profile |
| Works for months, then `invalid_client` | Expired secret. Apple's client secret is a signed token valid for at most six months. Create it in code and set a reminder |
| Token "used too early" | Server clock. Fix time sync, and allow up to a minute of difference |
| Microsoft issuer does not match | With the `common` endpoint the issuer contains the user's tenant ID. Build the expected value from `tid`, and allow only the tenants you accept |

## 6. After login

- If you only need login, throw the provider tokens away. Fewer secrets to lose.
- If you call the provider's API later, encrypt the refresh token, replace it whenever a new one arrives, and handle revocation as a normal event.
- Your own session decides who is logged in. Logging out of your app does not log out of the provider; say so if users share computers.

## 7. Prove it

Test: a normal login, cancel at the provider, a changed `state`, the callback URL opened twice, the callback opened in another browser, `return_to=//evil.example`, a second provider with the same email, and a user without an email. Each must end in a clear page, and only the first may create a session.

## Report

List the providers, scopes and callback URLs for each environment, how accounts are linked, the test results, and what the user must do in the provider's console (create the client, publish the app, set the secret and its expiry date). The user enters client secrets in the server's configuration themselves; do not ask for them in chat.
