Feature: Group options
  Groups set a scenario retry, a time budget, a priority, shared locks, and membership by tag expression.

  @id:r1 @group:retrying
  Scenario: retried by its group
    Given a step that passes on scenario attempt 2
  @id:t1 @group:budget
  Scenario: inside a group time budget
    Given a step that sleeps 400 ms
  @id:late
  Scenario: ungrouped runs after the urgent group
    Given I record "late"
  @id:u1 @urgent
  Scenario: joins urgent by tag expression
    Given I record "urgent"
  @id:k1 @group:lockedA
  Scenario: group lock one
    Given a step that sleeps 120 ms
  @id:k2 @group:lockedB
  Scenario: group lock two
    Given a step that sleeps 120 ms
