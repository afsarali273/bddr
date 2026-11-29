Feature: Selection without pulling in dependencies
  With withDeps off (--no-deps) only the selection runs; edges to unselected scenarios are dropped.

  @id:base
  Scenario: base
    Given I record "base must not run"
  @smoke @dependsOn:base
  Scenario: smoke
    Given I record "smoke"
