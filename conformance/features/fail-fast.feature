Feature: Fail fast
  After the first failure, scenarios that have not started are skipped.

  Scenario: first fails
    Given a failing step
  Scenario: never starts
    Given I record "must not run"
