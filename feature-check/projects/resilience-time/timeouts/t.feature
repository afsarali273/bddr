Feature: Time budgets
  Scenario: Step slower than the step timeout
    Given a step that takes 400 ms
  @timeout:200ms
  Scenario: Scenario slower than its @timeout
    Given a step that takes 150 ms
    And a step that takes 150 ms
