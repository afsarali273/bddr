Feature: Quarantine
  @quarantine
  Scenario: Known bug BUG-1
    Then this always fails with "known bug"
  Scenario: Healthy
    Then all is well
