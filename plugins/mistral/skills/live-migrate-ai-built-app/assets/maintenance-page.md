# Maintenance page

The page the maintenance commit serves for every path during the cutover window. Build it as one
self-contained HTML document with its styles inline: no scripts, no external assets and no calls to
the backend. Fill in every bracketed placeholder.

- **Head:** language `en`, UTF-8, a mobile viewport, a robots meta tag set to `noindex`, and the
  title "[APP NAME] — scheduled maintenance".
- **Layout:** one centered column about 34rem wide with comfortable padding, the system font at
  16px, and a light and a dark color scheme (slate background and text, teal links) that follow the
  visitor's preference.
- **Text, in this order:**
  - Heading: "[APP NAME] is down for scheduled maintenance"
  - "We're moving [APP NAME] to new infrastructure. It will be back by **[END TIME, TIMEZONE]**.
    Your data is safe, and the address stays the same."
  - "Next update: [TIME, TIMEZONE] at [STATUS URL]." with the status address as a link.
  - "Need help? Email [SUPPORT EMAIL]."

<!-- claude-plugin: omit -->
The same page as markup, ready to copy:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>[APP NAME] — scheduled maintenance</title>
  <style>
    :root { color-scheme: light dark; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f8fafc; color: #0f172a;
      font: 16px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; }
    main { max-width: 34rem; padding: 2rem 1.25rem; }
    h1 { font-size: 1.75rem; line-height: 1.25; margin: 0 0 1rem; }
    p { color: #475569; margin: 0 0 1rem; }
    a { color: #0f766e; }
    @media (prefers-color-scheme: dark) {
      body { background: #0f172a; color: #f1f5f9; }
      p { color: #94a3b8; }
      a { color: #2dd4bf; }
    }
  </style>
</head>
<body>
  <main>
    <h1>[APP NAME] is down for scheduled maintenance</h1>
    <p>We're moving [APP NAME] to new infrastructure. It will be back by <strong>[END TIME, TIMEZONE]</strong>. Your data is safe, and the address stays the same.</p>
    <p>Next update: [TIME, TIMEZONE] at <a href="[STATUS URL]">[STATUS URL]</a>.</p>
    <p>Need help? Email [SUPPORT EMAIL].</p>
  </main>
</body>
</html>
```
<!-- claude-plugin: end -->
