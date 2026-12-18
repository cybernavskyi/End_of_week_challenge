# State of the run

Kept current at every unit boundary, so that a session picking the run up knows where it is.

- Run started 2026-12-18 04:27 Pacific; weekly meter 74%; reset 08:00 Pacific.
- The main session is on Claude Fable 5.2 by the operator's choice ("Stay"); it wrote the design.
- Done and committed, all local: the design; T00 core; T01 core tests; T02 view; T03 sheet; T04 page
  and smoke test; T06 gallery; T07 keyboard and hint; T08 sounds; T09 cutting edge by edge; the
  fixes from two code reviews and two visitor passes. The first version passed the repository's
  gate at 05:44 (with the clean-tree member skipped).
- Check (450 tests), build and smoke (52 checks) pass; the smoke test also passes in Firefox and
  WebKit.
- Left for the release (T05, about 06:30 to 07:30): a last regression pass by a subagent; the
  README's build cost; the release commit; `node tools/gate.mjs` strict, its tuple amended into
  that commit; the tag `unfold-v1.0.0`; `git push --follow-tags`; the Pages run; the live check.
- Nothing is pushed until then.
