# Dashboard Instructions

Files in the dashboard are React frontend of the Cynomi project.
Before stating to work on files in this dir - read [README.md](./README.md) and all the files it references to get complete guidlines.

Preferred approaches from most preferred to less preferred:

- Reuse existing functionality/components/helpers
- If existing functionality is enoughly close to what is needed - extend it
- Create new functionality/components/helpers following the guidelines in the referenced docs

# Type definitions
- Always defines types as a type, not an interface
- Prefer defining types as a named type to inline definitions
- If type is defined inline and is used in more than one place - extract it to a named type
- Types should be defined in the same file where they are used, unless they are used in more than one file, then they should be defined in a separate file in the `types` directory

Styled Components is legacy and deprecated approach, prefer using material UI components and theming mostly by adding inline styles to the Box component or other material UI components.

React query is current preferred way to fetch data from the backend, any other ways is legacy and deprecated and should not be used in new code.

Reusable components should be added to the lives and should be added `services/dashboard/src/components` dir.
Pages lives and should be added to the `services/dashboard/src/pages` dir.

Table and bulk actions:

- For table bulk actions table component has 2 properties: `activeActions?: ActiveAction[];` and `dataActions?: DataActionGroup;`.
- activeActions is intended to be used for the confirmation only options, like "Delete selected", which shows simple confirmation dialog, and on confirm calls the provided callback with the selected rows ids.
- dataActions is intended to be used for options that require additional data from the user. Example of dataActions is `./services/dashboard/src/pages/tasks/TasksPage.jsx` where status, priority owner, plan and due date can be set using dropdown selectors for selected tasks.
- dataActions should be implemented as in provided example, they should NOT be implemented as a separate modal with a form
- any new bulk actions should follow existing patterns in the codebase. Any new patterns should be discussed and approved before implementation.

# Code relations and analysis

You can use `CodeGraphContext` MCP to analyse the code
