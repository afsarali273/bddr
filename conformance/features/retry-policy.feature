Feature: Run-level retry policy
  A default scenario retry applies to every scenario. The noRetry tag opts out. Only errors matching "on" are retried.

  Scenario: retried by the default
    Given a step that passes on scenario attempt 2
  @noRetry
  Scenario: opted out
    Given a step that passes on scenario attempt 2
  Scenario: error that does not match
    Given a step that fails with "assertion failed"
