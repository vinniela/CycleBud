# Security Review

## Summary

- Repository source review: No confirmed security vulnerabilities found.
- Dependency audit: 14 vulnerabilities found across 9 packages.
- TypeScript typecheck: Passed.
- Custom test suite: 68/68 command groups passed.

## Dependency Findings

| Severity | Package | Advisory impact | Confidence |
|---|---|---|---|
| Critical | `cross-spawn` | Command and argument injection on Windows when spawning batch files or parsing backslashes and quotes. | 10/10 |
| High | `node-forge` | Certificate-chain verification, signature, cryptographic, and denial-of-service weaknesses. | 10/10 |
| High | `ws` | Memory exhaustion through unbounded automatic pong responses. | 10/10 |
| High | `zod` | Memory exhaustion when validating oversized constrained collections. | 10/10 |
| Medium | `glob` | Cancellation, brace expansion, and ignore-pattern traversal weaknesses; transitive DoS risk. | 10/10 |
| Medium | `minimatch` | GlobParts amplification and ReDoS denial-of-service weaknesses. | 10/10 |
| Medium | `semver` | Regular-expression denial-of-service weaknesses. | 10/10 |
| Medium | `terser` | Sourcemap `sourcesContent` leaks source code. | 10/10 |
| Medium | `uuid` | Missing buffer bounds check for v3/v5/v6 UUID buffers. | 10/10 |

## Audit Details

The `npm audit --omit=dev --audit-level=low` report found:

- 1 critical
- 4 high
- 9 moderate
- 14 vulnerabilities total

The `npm audit fix` operation is available for some packages. The report notes that
some fixes may require a breaking Expo upgrade.

## Validation

- `npm ci --no-audit --no-fund` restored dependencies successfully.
- `npm run typecheck` passed.
- `npm test` passed all 68 command groups.
- The test runner updated timing data in `docs/midday-local-checks.json`; that
  generated change was removed before the audit summary was committed.
