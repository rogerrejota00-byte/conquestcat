# Engineering Standards

## 1. Analyze before coding
- Inspect the existing project structure before making changes.
- Understand the current architecture and dependencies.
- Identify the root cause before fixing bugs.
- Avoid assumptions about existing functionality.

## 2. Architecture
- Follow established architectural patterns.
- Keep components, business logic and data access separated.
- Prefer small, reusable and maintainable modules.
- Avoid unnecessary abstractions and overengineering.
- Do not duplicate existing functionality.

## 3. Code quality
- Write clean, readable and strongly typed code.
- Avoid `any` unless strictly justified.
- Handle errors explicitly.
- Avoid unnecessary dependencies.
- Preserve existing functionality unless changes are requested.

## 4. Performance
- Consider CPU, memory, rendering and network costs.
- Avoid unnecessary React re-renders.
- Optimize algorithms before applying micro-optimizations.
- Measure performance when possible.
- Prioritize mobile performance and responsiveness.

## 5. Testing
- Run relevant tests after every meaningful change.
- Add regression tests for fixed bugs.
- Validate edge cases and failure scenarios.
- Use Playwright for browser-level testing when appropriate.
- Never claim tests passed without executing them.

## 6. Changes
- Make the smallest effective change.
- Do not rewrite entire files unnecessarily.
- Never remove existing functionality without authorization.
- Do not modify unrelated files.
- Explain important architectural decisions.

## 7. Completion criteria
Before considering a task complete:
- Review all modified files.
- Run relevant tests.
- Run lint and type checking when available.
- Verify that no regressions were introduced.
- Report what changed, what was tested and any remaining limitations.

## 8. Skill usage
- Use available Skills when relevant to the task.
- Avoid loading unrelated Skills.
- Prefer project-specific conventions over generic recommendations.