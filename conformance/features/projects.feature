Feature: Projects
  By default each project finishes before the next begins.

  @setup
  Scenario: seed
    Given I record "seed"

  @id:login @smoke
  Scenario: login
    Given I record the param "env"

  @dependsOn:login
  Scenario: checkout
    Given I record the param "env"

  @id:broken @group:fragile
  Scenario: broken
    Given a failing step

  @dependsOn:broken
  Scenario: after broken
    Given I record "must not run"
