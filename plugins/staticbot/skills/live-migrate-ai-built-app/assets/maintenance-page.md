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

