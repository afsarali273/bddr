Feature: Group dependencies
  A group starts after the groups it depends on. When one of them failed, the dependent group is skipped
  unless it says onDependencyFailure: run.

  @id:ok1 @group:first
  Scenario: first group
    Given a step that sleeps 100 ms
  @id:ok2 @group:second
  Scenario: second group waits for the first
    Given I record "second"
  @id:bad @group:broken
  Scenario: broken group
    Given a failing step
  @id:skipped @group:after-broken
  Scenario: skipped because broken failed
    Given I record "must not run"
  @id:tolerant @group:tolerates-broken
  Scenario: runs although broken failed
    Given I record "tolerant"
