Feature: Free scenarios
  @id:f1 @priority:9
  Scenario: late
    Given it takes 120 ms
  @id:f2
  Scenario: normal
    Given it takes 120 ms
  @id:f3
  Scenario: normal too
    Given it takes 120 ms
  @id:f4 @priority:1
  Scenario: early
    Given it takes 120 ms
