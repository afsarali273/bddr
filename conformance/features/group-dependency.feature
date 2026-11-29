Feature: Depending on a group
  Depending on group:name waits for every member of the group; a failed member skips the dependent, a soft one still runs.

  @group:seed
  Scenario: seed one
    Given a step that sleeps 100 ms
  @group:seed
  Scenario: seed two
    Given a step that sleeps 100 ms
  @id:after-seed @dependsOn:group:seed
  Scenario: after the seed group
    Given I record "after seed"
  @group:broken
  Scenario: broken member
    Given a failing step
  @id:hard @dependsOn:group:broken
  Scenario: hard on broken group
    Given I record "must not run"
  @id:soft @dependsOn:group:broken:soft
  Scenario: soft on broken group
    Given I record "soft ran"
