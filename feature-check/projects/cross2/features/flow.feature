Feature: Flow group
  @id:flow-a @group:flow
  Scenario: stable member
    Given it takes 20 ms
  @id:flow-b @group:flow
  Scenario: member that fails once
    Then this member fails on the first group attempt
