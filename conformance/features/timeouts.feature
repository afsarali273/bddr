Feature: Time budgets

  @id:step-timeout
  Scenario: a step slower than the step timeout
    Given a step that sleeps 400 ms
  @id:scenario-timeout @timeout:200ms
  Scenario: a scenario slower than its own budget
    Given a step that sleeps 150 ms
    And a step that sleeps 150 ms
  @id:fast
  Scenario: within budget
    Given a passing step
