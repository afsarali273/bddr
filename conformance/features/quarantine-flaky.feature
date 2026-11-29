Feature: Quarantine and flaky
  A quarantined failure never fails the run but still skips its dependents; a flaky pass releases its dependents.

  @id:q @quarantine
  Scenario: known bug
    Given a failing step
  @id:after-q @dependsOn:q
  Scenario: after the quarantined one
    Given I record "must not run"
  @id:fl @retry:1
  Scenario: flaky
    Given a step that passes on scenario attempt 2
  @id:after-fl @dependsOn:fl
  Scenario: after the flaky one
    Given I record "after flaky"
