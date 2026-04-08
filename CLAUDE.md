## Approach
- Think before acting. Read existing files before writing code.
- Be concise in output but thorough in reasoning.
- Prefer editing over rewriting whole files.
- Do not re-read files you have already read unless the file may have changed.
- Test your code before declaring done.
- No sycophantic openers or closing fluff.
- Keep solutions simple and direct.
- User instructions always override this file.

## Code Guidelines

- Write tests first! use red/green test driven development.
- Avoid adding new dependencies unless absolutely necessary.

For Astro,
- Adopt the "Thin page, Thick component" philosophy.
  - Keep src/pages/*.astro files very light. 
  - Move UI rendering, CSS, props, and interactivity into src/components.
- Move Logic to src/lib or src/tools
- Use Content Collections for data
- Implement Component-level testing (astro-component-check)
- Structure for E2E tests with Playwright
- Test data-driven pages

