Feature: Selection by tags
  Only selected scenarios run, plus whatever they depend on (pulled in). Unselected scenarios do not appear.

  @id:base
  Scenario: base
    Given I record "base"
  @smoke @dependsOn:base
  Scenario: smoke
    Given I record "smoke"
  Scenario: not selected
    Given I record "must not run"
  @smoke @wip
  Scenario: excluded by the expression
    Given I record "must not run"
