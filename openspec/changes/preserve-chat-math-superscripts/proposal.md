## Why
Saved chat formulas contain the correct LaTeX, but desktop CSP ignores KaTeX inline layout styles. Degrees can shift below the baseline and exponents can disappear.

## What Changes
- Render chat equations as native MathML, without inline layout styles.
- Keep the app's existing security policy, sanitization, and stored replies intact.
- Test the real Document Q&A view with the saved ramp equations and inline styles blocked.

## Impact
Shared Assistant and Document Q&A math rendering. No model prompt, data migration, or CSP change.
