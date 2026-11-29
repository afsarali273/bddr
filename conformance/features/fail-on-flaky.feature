Feature: failOnFlaky
  A scenario that passes only after a retry fails the run when failOnFlaky is on; its own status stays passed.

  @retry:1
  Scenario: flaky
    Given a step that passes on scenario attempt 2
