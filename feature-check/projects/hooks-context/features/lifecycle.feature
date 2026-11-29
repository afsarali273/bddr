@group:shop
Feature: Lifecycle
  Hooks at every level, every store, params, exports and fixtures.

  Scenario: Fixtures and class steps
    Given the counter service is injected
    Then the scenario fixture is fresh and the feature fixture is shared

  Scenario: Fixtures again
    Then the scenario fixture is fresh and the feature fixture is shared

  Scenario: Logs and attachments
    Then I log at every level and attach a file and an image

  Scenario: A step with its own retry and timeout options
    Then a step that passes on its 3rd call

  Rule: Orders
    @id:make-order
    Scenario: Make an order
      Given the run, group and feature stores are visible
      When I export the order id "A-1"
      Then the scenario store starts empty
      And the params are env "config" and region "sg"

    @dependsOn:make-order
    Scenario: Read the order
      Then "make-order" exported the order id "A-1"
      And the scenario store starts empty
