Feature: Plan errors stop the run
  A cycle and an unknown dependency are plan errors; nothing runs.

  @id:a @dependsOn:b
  Scenario: a
    Given a passing step
  @id:b @dependsOn:a
  Scenario: b
    Given a passing step
  @dependsOn:nobody
  Scenario: unknown target
    Given a passing step
