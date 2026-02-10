---
applyTo: "dashboard/*"
---

# Dashboard Instructions

Files in the dashboard are React frontend of the Cynomi project.
Before stating to work on files in this dir - read [README.md](../../dashboard/README.md) and all the files it references to get complete guidlines.

Preferred approaches from most preferred to less preferred:
- Reuse existing functionality/components/helpers
- If existing functionality is enoughly close to what is needed - extend it
- Create new functionality/components/helpers following the guidelines in the referenced docs

Styled Components is legacy and deprecated approach, prefer using material UI components and theming mostly by adding inline styles to the Box component or other material UI components.

React query is current preferred way to fetch data from the backend, any other ways is legacy and deprecated and should not be used in new code.

Reusable components should be added to the lives and should be added `dashboard/src/components` dir.
Pages lives and should be added to the `dashboard/src/pages` dir.

Table and bulk actions:

