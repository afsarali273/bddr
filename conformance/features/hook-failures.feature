Feature: Hook outcomes
  A failing After hook fails a scenario whose steps passed. A Before hook can skip the scenario: its steps are skipped.

  @fail-after
  Scenario: after hook fails
    Given I record "body ran"
  @skip-before
  Scenario: skipped by a before hook
    Given I record "must not run"
