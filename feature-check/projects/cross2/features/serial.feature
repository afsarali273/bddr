@serial
Feature: Serial chain
  @id:ser-1
  Scenario: first
    Given it takes 60 ms
  @id:ser-2
  Scenario: fails in the middle
    Then this always fails
  @id:ser-3 @retry:1
  Scenario: after a failure
    Given it takes 60 ms
  Rule: inner
    @id:ser-4
    Scenario: in a rule
      Given it takes 60 ms
