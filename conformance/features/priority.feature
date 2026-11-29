Feature: Priority
  Lower @priority runs first among ready scenarios; scenarios without one count as 0 and keep file order.

  @id:p5 @priority:5
  Scenario: five
    Given I record "p5"
  @id:d1
  Scenario: default one
    Given I record "d1"
  @id:m1 @priority:-1
  Scenario: minus one
    Given I record "m1"
  @id:d2
  Scenario: default two
    Given I record "d2"
  @id:p1 @priority:1
  Scenario: one
    Given I record "p1"
