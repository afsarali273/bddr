Feature: Group dependencies
  @group:early
  Scenario: early 1
    Given it takes 150 ms
  @group:early
  Scenario: early 2
    Given it takes 150 ms
  @group:late
  Scenario: late 1
    Given it takes 100 ms
  @group:late
  Scenario: late 2
    Given it takes 100 ms
