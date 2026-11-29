@serial
Feature: Serial feature
  Scenarios run one after another in file order. A failure does not stop the next one (it orders, it does not depend),
  and a scenario retry happens before the next scenario starts.

  @id:one
  Scenario: one
    Given a step that sleeps 60 ms
  @id:two
  Scenario: fails in the middle
    Given a failing step
  @id:three @retry:1
  Scenario: retried before the next starts
    Given a step that passes on scenario attempt 2
  @id:hard @dependsOn:two
  Scenario: hard dependency still wins
    Given I record "must not run"

  Rule: inner rule
    @id:four
    Scenario: in a rule
      Given a step that sleeps 60 ms
